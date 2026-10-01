import * as fs from 'fs'
import * as path from 'path'

const oldFacPath = path.join(__dirname, '../records/faculty.json')
const newFacPath = path.join(__dirname, '../records/faculty1.json')
const outPath = path.join(__dirname, '../records/faculty_merged.json')

// 1. Build lookup map from old faculty.json to preserve photos and emails
const oldFacRaw = fs.readFileSync(oldFacPath, 'utf8')
const oldFac = JSON.parse(oldFacRaw)
const oldMap = new Map()
oldFac.forEach((f: any) => {
  // Try exact match first
  oldMap.set(f.name.trim().toLowerCase(), f.photoUrl)
})

// Special mapping for the VC since his name changed slightly
oldMap.set("prof. yusuf mahbubul islam phd", oldMap.get("prof. yusuf mahbubul islam"))

// 2. Read new faculty1.json
const newFacRaw = fs.readFileSync(newFacPath, 'utf8')

// Split by "//"
const parts = newFacRaw.split('//')

const deptMap: Record<string, string> = {
  'cse': 'CSE',
  'eee': 'EEE',
  'textile': 'TEX',
  'architecture': 'ARC',
  'economics': 'ECO',
  'english': 'ENG',
  'bangla': 'BAN',
  'bba': 'BBA',
  'law': 'LAW',
  'pharmacy': 'PHR',
  'ict': 'ICT'
}

let mergedFaculty: any[] = []
let failedBlocks = 0

parts.forEach(part => {
  if (!part.trim()) return

  // The first line of the part should be the department comment
  const newlineIdx = part.indexOf('\n')
  if (newlineIdx === -1) return

  const commentLine = part.substring(0, newlineIdx).trim().toLowerCase()
  const jsonStr = part.substring(newlineIdx + 1).trim()

  if (!jsonStr) return

  // Figure out department
  let dept = 'Unknown'
  for (const [key, val] of Object.entries(deptMap)) {
    if (commentLine.includes(key)) {
      dept = val
      break
    }
  }

  try {
    const arr = JSON.parse(jsonStr)
    arr.forEach((f: any) => {
      const name = f.name.trim()
      const lowerName = name.toLowerCase()
      
      // Look up old photoUrl
      const photoUrl = oldMap.get(lowerName) || null
      
      // Format email cleanly
      let email = f.email || ""
      
      const existing = mergedFaculty.find(x => x.name.toLowerCase() === lowerName)
      if (existing) {
        if (!existing.departments.includes(dept)) {
          existing.departments.push(dept)
        }
      } else {
        mergedFaculty.push({
          name: name,
          designation: f.designation || "",
          email: email,
          photoUrl: photoUrl,
          room: f.room || null,
          departments: [dept]
        })
      }
    })
  } catch (err) {
    console.error(`Failed to parse JSON for department block: ${commentLine}`)
    failedBlocks++
  }
})

if (failedBlocks === 0) {
  fs.writeFileSync(outPath, JSON.stringify(mergedFaculty, null, 2))
  console.log(`Successfully parsed ${mergedFaculty.length} faculty members. Wrote to faculty_merged.json`)
} else {
  console.error("Failed to parse all blocks. Aborting.")
}
