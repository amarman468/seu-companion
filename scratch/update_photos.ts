import { PrismaClient } from '@prisma/client'
import * as fs from 'fs'
import * as path from 'path'

const prisma = new PrismaClient()

async function main() {
  const mappingPath = path.join(__dirname, 'extracted_mapping.json')
  const mapping = JSON.parse(fs.readFileSync(mappingPath, 'utf8'))
  
  const allFaculties = await prisma.faculty.findMany()
  let updated = 0
  
  for (const img of mapping) {
    const extractedName = img.name.trim().toLowerCase()
    
    // Find matching faculty
    const matched = allFaculties.find(f => {
      const dbName = f.name.trim().toLowerCase()
      return dbName === extractedName || dbName.includes(extractedName) || extractedName.includes(dbName)
    })
    
    if (matched) {
      await prisma.faculty.update({
        where: { id: matched.id },
        data: { photoUrl: `/faculty_extracted/${img.file}` }
      })
      updated++
    } else {
      console.log(`Could not match image for: ${img.name}`)
    }
  }
  
  console.log(`Updated photos for ${updated} faculty members!`)
}

main().finally(() => prisma.$disconnect())
