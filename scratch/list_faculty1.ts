import * as fs from 'fs'
import * as path from 'path'

const file1Path = path.join(__dirname, '../records/faculty1.json')
const outPath = path.join(__dirname, '../all_faculty1.md')

let fac1Raw = fs.readFileSync(file1Path, 'utf8')
fac1Raw = fac1Raw.replace(/\]\s*\[/g, ',')
const fac1 = JSON.parse(fac1Raw)

let mdContent = `# All Faculty in faculty1.json (${fac1.length} total)\n\n`
mdContent += `| Name | Designation | Email |\n`
mdContent += `| --- | --- | --- |\n`

fac1.forEach((f: any) => {
  const email = f.email ? f.email.replace(/,/g, '<br>') : 'N/A'
  mdContent += `| ${f.name} | ${f.designation || 'N/A'} | ${email} |\n`
})

fs.writeFileSync(outPath, mdContent)
console.log(`Generated list of all faculty at ${outPath}`)
