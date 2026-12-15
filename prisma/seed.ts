import { PrismaClient } from '@prisma/client'
import * as fs from 'fs'
import * as path from 'path'
import { SEU_DEPARTMENTS } from '../lib/constants'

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

  // 3. Seed Courses from official all-department curricula dataset (1,000+ courses)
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

    const gradDeptMap: Record<string, string> = {
      MBA: 'BBA',
      'MBA-F': 'BBA',
      EMBA: 'BBA',
      'MBA-1Y': 'BBA',
      MDS: 'ECO',
      'MA-BAN': 'BAN',
      'MA-ENG': 'ENG',
      LLM: 'LAW',
    }

    const uniqueCourses = new Map<
      string,
      { code: string; title: string; credits: number; departmentId: string | null }
    >()

    for (const prog of curricula.programs) {
      const strippedCode = prog.code.replace(/\s*\(.*\)$/, '').trim().toUpperCase()
      const deptCode = gradDeptMap[strippedCode] || strippedCode
      const dept = deptByCode[deptCode]

      const allCourses = [
        ...prog.semesters.flatMap((s) => s.courses),
        ...prog.electiveTracks.flatMap((t) => t.courses),
      ]

      for (const c of allCourses) {
        const cleanCode = String(c.code || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase()
        if (
          !cleanCode ||
          /X{2,}|\*{2,}/i.test(c.code) ||
          /^(ELECTIVE|MAJORCOURSE|OPTIONAL)/i.test(cleanCode) ||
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

    console.log(`Seeded ${inserted.count} new courses (${courseData.length} total in official SEU curricula).`)
  }

  // 4. Seed Faculty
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
          const existingByEmail = await prisma.faculty.findFirst({
            where: { email: { equals: email, mode: 'insensitive' } },
          })

          if (existingByEmail) {
            await prisma.faculty.update({
              where: { id: existingByEmail.id },
              data: {
                name: fac.name || existingByEmail.name,
                designation: fac.designation ?? existingByEmail.designation,
                initials: fac.initials ?? existingByEmail.initials,
                photoUrl: fac.photoUrl ?? existingByEmail.photoUrl,
                room: fac.room ?? existingByEmail.room,
                ...(departmentConnect ? { departments: departmentConnect } : {}),
              },
            })
          } else {
            await prisma.faculty.create({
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
          }
        } else {
          const existing = await prisma.faculty.findFirst({
            where: {
              email: null,
              name: { equals: fac.name, mode: 'insensitive' },
            },
          })
          if (existing) {
            await prisma.faculty.update({
              where: { id: existing.id },
              data: {
                designation: fac.designation ?? existing.designation,
                initials: fac.initials ?? existing.initials,
                photoUrl: fac.photoUrl ?? existing.photoUrl,
                room: fac.room ?? existing.room,
                ...(departmentConnect ? { departments: departmentConnect } : {}),
              },
            })
          } else {
            await prisma.faculty.create({
              data: {
                name: fac.name,
                designation: fac.designation,
                initials: fac.initials,
                photoUrl: fac.photoUrl,
                room: fac.room || null,
                ...(departmentConnect ? { departments: departmentConnect } : {}),
              },
            })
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
