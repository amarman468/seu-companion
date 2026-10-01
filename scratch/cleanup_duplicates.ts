import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  const facs = await prisma.faculty.findMany()
  console.log(`Total faculties in DB: ${facs.length}`)
  
  // Find duplicates in Faculty by name only
  const nameMap = new Map<string, string[]>()
  for (const f of facs) {
    const key = f.name.trim().toLowerCase() // Normalize name
    if (!nameMap.has(key)) nameMap.set(key, [])
    nameMap.get(key)!.push(f.id)
  }
  
  let dupCount = 0
  for (const [key, ids] of nameMap.entries()) {
    if (ids.length > 1) {
      console.log(`Duplicate found in Faculty: ${key} (${ids.length} entries)`)
      const [keep, ...deleteIds] = ids
      await prisma.faculty.deleteMany({
        where: { id: { in: deleteIds } }
      })
      dupCount += deleteIds.length
    }
  }
  
  console.log(`Deleted ${dupCount} duplicate faculty records.\n`)

  const courses = await prisma.course.findMany()
  console.log(`Total courses in DB: ${courses.length}`)
  
  const courseMap = new Map<string, string[]>()
  for (const c of courses) {
    const key = `${c.code}`
    if (!courseMap.has(key)) courseMap.set(key, [])
    courseMap.get(key)!.push(c.id)
  }

  let courseDupCount = 0
  for (const [key, ids] of courseMap.entries()) {
    if (ids.length > 1) {
      console.log(`Duplicate found in Course: ${key} (${ids.length} entries)`)
      const [keep, ...deleteIds] = ids
      await prisma.course.deleteMany({
        where: { id: { in: deleteIds } }
      })
      courseDupCount += deleteIds.length
    }
  }
  console.log(`Deleted ${courseDupCount} duplicate course records.`)
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect())
