import { PrismaClient } from '@prisma/client'
import * as fs from 'fs'
import * as path from 'path'
import { SEU_DEPARTMENTS, SEU_PROGRAMS } from '../lib/constants'

const prisma = new PrismaClient()

// Map program names from courses.json to department codes
const PROGRAM_TO_DEPT: Record<string, string> = {
  "B.Sc. in Computer Science & Engineering": "CSE",
  "B.Sc in Electrical & Electronic Engineering": "EEE",
  "Bachelor of Architecture": "ARC",
  "BSS (Hons.) in Economics": "ECO",
  "BA (Hons) in English": "ENG",
  // Future additions:
  "Bachelor of Business Administration": "BBA",
  "BBA": "BBA",
  "LLB (Hons.)": "LAW",
  "BA (Hons.) in Bangla": "BAN",
  "B.Sc in Textile Engineering": "TEX",
  "B. Pharm": "PHR",
  "Bachelor of Pharmacy": "PHR",
  "B.Sc in Information & Communication Technology": "ICT",
  "MBA": "BBA",
  "EMBA": "BBA",
  "Master of Business Administration": "BBA",
  "Executive MBA": "BBA",
  "LLM": "LAW",
  "LLM (Final)": "LAW",
  "MA in English": "ENG",
  "MA in Bangla": "BAN",
  "MDS": "ECO",
  "Master of Development Studies": "ECO",
}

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

  // 2. Seed Programs
  for (const prog of SEU_PROGRAMS) {
    const dept = await prisma.department.findUnique({
      where: { code: prog.departmentCode }
    })
    
    if (dept) {
      await prisma.program.upsert({
        where: { code: prog.id },
        update: {
          name: prog.name,
          totalCredits: prog.totalCredits,
          departmentId: dept.id
        },
        create: {
          code: prog.id,
          name: prog.name,
          totalCredits: prog.totalCredits,
          departmentId: dept.id
        }
      })
    }
  }
  console.log('Programs seeded.')

  // Load all departments for mapping
  const allDepts = await prisma.department.findMany()
  const deptByCode = Object.fromEntries(allDepts.map(d => [d.code, d]))

  // 3. Seed Courses (with department mapping)
  const coursesPath = path.join(__dirname, '../records/courses.json')
  if (fs.existsSync(coursesPath)) {
    const coursesRaw = fs.readFileSync(coursesPath, 'utf8')
    const courses = JSON.parse(coursesRaw)
    
    interface CourseSeedItem {
      code: string;
      title: string;
      credits: number;
      program: string;
    }

    const courseData = courses.map((course: CourseSeedItem) => {
      const deptCode = PROGRAM_TO_DEPT[course.program]
      const dept = deptCode ? deptByCode[deptCode] : undefined
      return {
        code: course.code,
        title: course.title,
        credits: course.credits,
        departmentId: dept?.id || null,
      }
    })
    
    // Use createMany to insert new courses without overwriting existing rows
    const inserted = await prisma.course.createMany({
      data: courseData,
      skipDuplicates: true
    })
    
    console.log(`Seeded ${inserted.count} new courses (${courses.length} in dataset).`)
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
