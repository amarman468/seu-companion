import * as fs from 'fs'
import * as path from 'path'

const file1Path = path.join(__dirname, '../records/faculty.json')
const file2Path = path.join(__dirname, '../records/faculty1.json')
const outPath = path.join(__dirname, '../missing_faculty.md')

const fac1Raw = fs.readFileSync(file1Path, 'utf8')
let fac2Raw = fs.readFileSync(file2Path, 'utf8')

fac2Raw = fac2Raw.replace(/\]\s*\[/g, ',')

const fac1 = JSON.parse(fac1Raw)
const fac2 = JSON.parse(fac2Raw)

const fac1Names = fac1.map((f: any) => f.name.trim())
const fac2Names = fac2.map((f: any) => f.name.trim())

const missingInFac1 = fac2.filter((f: any) => !fac1Names.includes(f.name.trim()))

let mdContent = `# Missing Faculty Members (220 total)\n\nThe following faculty members are present in \`faculty1.json\` but missing from \`faculty.json\`:\n\n`
mdContent += `| Name | Designation | Department |\n`
mdContent += `| --- | --- | --- |\n`

missingInFac1.forEach((f: any) => {
  mdContent += `| ${f.name} | ${f.designation || 'N/A'} | ${f.department || 'N/A'} |\n`
})

fs.writeFileSync(outPath, mdContent)
console.log(`Generated list of missing faculty at ${outPath}`)
