import { PrismaClient } from '@prisma/client'
import * as fs from 'fs'
import * as path from 'path'
import { SEU_DEPARTMENTS } from '../lib/constants'
import {
  isPlaceholderCourse,
  normalizeCourseCodeKey,
  resolveProgramDepartmentCode,
} from '../lib/course-faculty-utils'

const prisma = new PrismaClient()

async function main() {
  console.log('Seeding database...')

  // 1. Seed Departments
  for (const dept of SEU_DEPARTMENTS) {
    await prisma.department.upsert({
      where: { code: dept.code },
      update: {
        name: dept.name,
        school: dept.school
      },
      create: {
        code: dept.code,
        name: dept.name,
        school: dept.school
      }
    })
  }
  console.log('Departments seeded.')

  // Load all departments for mapping
  const allDepts = await prisma.department.findMany()
  const deptByCode = Object.fromEntries(allDepts.map(d => [d.code, d]))

  // 2. Seed Courses from official all-department curricula dataset (1,000+ courses)
  const curriculaPath = path.join(__dirname, '../records/seu-programs-curriculum.json')
  if (fs.existsSync(curriculaPath)) {
    const curriculaRaw = fs.readFileSync(curriculaPath, 'utf8')
    const curricula = JSON.parse(curriculaRaw) as {
      programs: Array<{
        code: string;
        semesters: Array<{ courses: Array<{ code: string; title: string; credits: number }> }>;
        electiveTracks: Array<{ courses: Array<{ code: string; title: string; credits: number }> }>;
      }>;
    }

    const uniqueCourses = new Map<
      string,
      { code: string; title: string; credits: number; departmentId: string | null }
    >()

    for (const prog of curricula.programs) {
      const deptCode = resolveProgramDepartmentCode(prog.code)
      const dept = deptByCode[deptCode]

      const allCourses = [
        ...prog.semesters.flatMap((s) => s.courses),
        ...prog.electiveTracks.flatMap((t) => t.courses),
      ]

      for (const c of allCourses) {
        const cleanCode = normalizeCourseCodeKey(c.code)
        if (
          !cleanCode ||
          isPlaceholderCourse(c.code, c.title) ||
          uniqueCourses.has(cleanCode)
        ) {
          continue
        }
        const parsedCredits = Number(c.credits)
        uniqueCourses.set(cleanCode, {
          code: cleanCode,
          title: String(c.title || '').trim(),
          credits: Number.isFinite(parsedCredits) && parsedCredits >= 0 ? parsedCredits : 3,
          departmentId: dept?.id || null,
        })
      }
    }

    const courseData = [...uniqueCourses.values()]
    const inserted = await prisma.course.createMany({
      data: courseData,
      skipDuplicates: true,
    })

    // Sync any updated course titles, credit values, or department assignments on re-seed
    const existingCourses = await prisma.course.findMany({
      select: { id: true, code: true, title: true, credits: true, departmentId: true },
    })
    const existingCourseMap = new Map(existingCourses.map((c) => [c.code, c]))
    let updatedCourses = 0
    for (const c of courseData) {
      const existing = existingCourseMap.get(c.code)
      if (!existing) continue
      if (
        existing.title !== c.title ||
        existing.credits !== c.credits ||
        (c.departmentId && existing.departmentId !== c.departmentId)
      ) {
        await prisma.course.update({
          where: { id: existing.id },
          data: {
            title: c.title,
            credits: c.credits,
            ...(c.departmentId ? { departmentId: c.departmentId } : {}),
          },
        })
        updatedCourses++
      }
    }

    console.log(
      `Seeded ${inserted.count} new courses, updated ${updatedCourses} existing (${courseData.length} total in official SEU curricula).`
    )
  } else {
    console.warn(`Warning: ${curriculaPath} not found; skipping course seeding.`)
  }

  // 3. Seed Faculty (preserves live synced UMS initials, designations, and rooms on re-seed)
  const facultyPath = path.join(__dirname, '../records/faculty.json')
  if (fs.existsSync(facultyPath)) {
    const facultyRaw = fs.readFileSync(facultyPath, 'utf8')
    const facultyList = JSON.parse(facultyRaw)

    interface FacultySeedItem {
      name: string;
      designation?: string;
      email?: string;
      initials?: string;
      room?: string;
      photoUrl?: string;
      departments?: string[];
    }

    const deptByName = new Map(
      allDepts.flatMap(d => [
        [d.code.toLowerCase(), d] as const,
        [d.name.toLowerCase(), d] as const,
      ])
    )

    if (facultyList.length > 0) {
      let seeded = 0
      const seenEmails = new Set<string>()
      const duplicateEmails: string[] = []

      // Preload existing faculty in one query instead of N+1 findFirst roundtrips
      const existingFaculty = await prisma.faculty.findMany({
        select: {
          id: true,
          name: true,
          designation: true,
          email: true,
          initials: true,
          photoUrl: true,
          room: true,
        },
      })
      const existingByEmailMap = new Map<string, (typeof existingFaculty)[number]>()
      const existingByNameMap = new Map<string, (typeof existingFaculty)[number]>()
      for (const ef of existingFaculty) {
        if (ef.email) existingByEmailMap.set(ef.email.trim().toLowerCase(), ef)
        if (ef.name) existingByNameMap.set(ef.name.trim().toLowerCase(), ef)
      }

      for (const fac of facultyList as FacultySeedItem[]) {
        const email = fac.email?.trim().toLowerCase() || null
        if (email) {
          if (seenEmails.has(email)) {
            duplicateEmails.push(email)
            continue
          }
          seenEmails.add(email)
        }

        const deptIds: string[] = []
        for (const dName of fac.departments ?? []) {
          const matched = deptByName.get(dName.toLowerCase())
          if (matched) deptIds.push(matched.id)
        }

        const departmentConnect =
          deptIds.length > 0
            ? { connect: deptIds.map(id => ({ id })) }
            : undefined

        if (email) {
          const existingByEmail = existingByEmailMap.get(email)

          if (existingByEmail) {
            await prisma.faculty.update({
              where: { id: existingByEmail.id },
              data: {
                name: existingByEmail.name || fac.name,
                designation: existingByEmail.designation ?? fac.designation,
                initials: existingByEmail.initials ?? fac.initials,
                photoUrl: existingByEmail.photoUrl ?? fac.photoUrl,
                room: existingByEmail.room ?? fac.room,
                ...(departmentConnect ? { departments: departmentConnect } : {}),
              },
            })
          } else {
            const created = await prisma.faculty.create({
              data: {
                name: fac.name,
                designation: fac.designation,
                email,
                initials: fac.initials,
                photoUrl: fac.photoUrl,
                room: fac.room || null,
                ...(departmentConnect ? { departments: departmentConnect } : {}),
              },
            })
            existingByEmailMap.set(email, created)
            existingByNameMap.set(fac.name.trim().toLowerCase(), created)
          }
        } else {
          const existing = existingByNameMap.get(fac.name.trim().toLowerCase())
          if (existing) {
            await prisma.faculty.update({
              where: { id: existing.id },
              data: {
                designation: existing.designation ?? fac.designation,
                initials: existing.initials ?? fac.initials,
                photoUrl: existing.photoUrl ?? fac.photoUrl,
                room: existing.room ?? fac.room,
                ...(departmentConnect ? { departments: departmentConnect } : {}),
              },
            })
          } else {
            const created = await prisma.faculty.create({
              data: {
                name: fac.name,
                designation: fac.designation,
                initials: fac.initials,
                photoUrl: fac.photoUrl,
                room: fac.room || null,
                ...(departmentConnect ? { departments: departmentConnect } : {}),
              },
            })
            existingByNameMap.set(fac.name.trim().toLowerCase(), created)
          }
        }

        seeded++
        if (seeded % 50 === 0) {
          console.log(`Seeded ${seeded} / ${facultyList.length} faculty...`)
        }
      }

      if (duplicateEmails.length > 0) {
        console.warn(`Skipped ${duplicateEmails.length} duplicate faculty email(s):`, duplicateEmails)
      }
      console.log(`Seeded ${seeded} faculty members.`)
    }
  }

  console.log('Seeding finished.')
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
