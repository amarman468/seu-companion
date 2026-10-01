import * as fs from 'fs'
import * as path from 'path'
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

async function main() {
  const filePath = path.join(__dirname, '../records/faculty1.json')
  let raw = fs.readFileSync(filePath, 'utf8')

  // Remove single line comments like "//departmant CSE"
  raw = raw.replace(/\/\/.*$/gm, '')
  // Replace concatenated arrays ][
  raw = raw.replace(/\]\s*\[/g, ',')

  const jsonList: any[] = JSON.parse(raw)
  console.log(`Loaded ${jsonList.length} records from faculty1.json`)

  // Build a map of normalized name -> initial
  const initialByName = new Map<string, string>()
  for (const item of jsonList) {
    const rawName = item.name ? String(item.name).trim() : ''
    const initial = item.facultyInitial ? String(item.facultyInitial).trim() : ''
    if (rawName && initial) {
      const norm = normalizeName(rawName)
      if (!initialByName.has(norm)) {
        initialByName.set(norm, initial)
      }
    }
  }

  console.log(`Unique normalized names with initials: ${initialByName.size}`)

  // Fetch all faculty from DB
  const dbFaculties = await prisma.faculty.findMany()
  console.log(`Total faculty in database: ${dbFaculties.length}`)

  const toUpdate: { id: string; initials: string; name: string }[] = []
  let alreadySet = 0
  let noInitialFound = 0

  for (const f of dbFaculties) {
    const norm = normalizeName(f.name)
    const initial = initialByName.get(norm)

    if (initial) {
      if (f.initials !== initial) {
        toUpdate.push({ id: f.id, initials: initial, name: f.name })
      } else {
        alreadySet++
      }
    } else {
      noInitialFound++
    }
  }

  console.log(`Records needing update: ${toUpdate.length}, already set: ${alreadySet}, no initial found: ${noInitialFound}`)

  // Batch updates in chunks of 20
  const CHUNK_SIZE = 20
  for (let i = 0; i < toUpdate.length; i += CHUNK_SIZE) {
    const chunk = toUpdate.slice(i, i + CHUNK_SIZE)
    await Promise.all(
      chunk.map(item =>
        prisma.faculty.update({
          where: { id: item.id },
          data: { initials: item.initials }
        })
      )
    )
    console.log(`Updated batch ${Math.min(i + CHUNK_SIZE, toUpdate.length)}/${toUpdate.length}`)
  }

  console.log(`\nAll updates completed!`)

  const totalWithInitials = await prisma.faculty.count({
    where: { initials: { not: null } }
  })
  console.log(`Total faculty with initials in DB now: ${totalWithInitials}`)

  // Show a few examples
  const samples = await prisma.faculty.findMany({
    where: { initials: { not: null } },
    take: 5,
    select: { name: true, initials: true, designation: true }
  })
  console.log('Sample updated records:', samples)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
