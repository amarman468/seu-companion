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
  const defaultDept = allDepts[0]

  // 3. Seed Courses (with department mapping)
  const coursesPath = path.join(__dirname, '../records/courses.json')
  if (fs.existsSync(coursesPath)) {
    const coursesRaw = fs.readFileSync(coursesPath, 'utf8')
    const courses = JSON.parse(coursesRaw)
    
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const courseData = courses.map((course: any) => {
      const deptCode = PROGRAM_TO_DEPT[course.program]
      const dept = deptCode ? deptByCode[deptCode] : undefined
      return {
        code: course.code,
        title: course.title,
        credits: course.credits,
        departmentId: dept?.id || null,
      }
    })
    
    // Use createMany to insert all courses in a single query
    await prisma.course.createMany({
      data: courseData,
      skipDuplicates: true
    })
    
    console.log(`Seeded ${courses.length} courses.`)
  }

  // 4. Seed Faculty
  const facultyPath = path.join(__dirname, '../records/faculty.json')
  if (fs.existsSync(facultyPath)) {
    const facultyRaw = fs.readFileSync(facultyPath, 'utf8')
    const facultyList = JSON.parse(facultyRaw)
    
    if (facultyList.length > 0) {
      const allDepts = await prisma.department.findMany()
      let seeded = 0
      
      const chunk = 5
      for (let i = 0; i < facultyList.length; i += chunk) {
        const slice = facultyList.slice(i, i + chunk)
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await Promise.all(slice.map(async (fac: any) => {
          const deptIds: string[] = []
          
          if (fac.departments && Array.isArray(fac.departments)) {
            for (const dName of fac.departments) {
              const matched = allDepts.find(d => 
                d.code.toLowerCase() === dName.toLowerCase() ||
                d.name.toLowerCase() === dName.toLowerCase()
              )
              if (matched) deptIds.push(matched.id)
            }
          }
          
          if (deptIds.length === 0) {
            deptIds.push(defaultDept.id)
          }
          
          await prisma.faculty.create({
            data: {
              name: fac.name,
              designation: fac.designation,
              email: fac.email || null,
              photoUrl: fac.photoUrl,
              room: fac.room || null,
              departments: {
                connect: deptIds.map(id => ({ id }))
              }
            }
          })
          seeded++
        }))
        console.log(`Seeded ${seeded} / ${facultyList.length} faculty...`)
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
