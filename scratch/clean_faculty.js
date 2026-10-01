const fs = require('fs');
const path = require('path');

const rawData = JSON.parse(fs.readFileSync('records/faculty.json', 'utf8'));

// Based on index ranges and PDF review:
// 0-18: BBA
// 19-44: CSE
// 45-62: EEE
// 63-67: Architecture
// 68-74: Economics
// 75-94: English
// 95-106: Law
// 107: Duplicate
// 108: Let's put in Bangla

const cleanedData = [];
const seenNames = new Set();

rawData.forEach((f, i) => {
  // Fix the CSE typo at 19
  if (i === 19 && f.name === 'cse') {
    f.name = 'Prof. Yusuf Mahbubul Islam PhD';
    f.designation = 'Vice Chancellor';
  }

  // Assign department
  let dept = 'General';
  if (i >= 0 && i <= 18) dept = 'BBA';
  else if (i >= 19 && i <= 44) dept = 'CSE';
  else if (i >= 45 && i <= 62) dept = 'EEE';
  else if (i >= 63 && i <= 67) dept = 'Architecture';
  else if (i >= 68 && i <= 74) dept = 'Economics';
  else if (i >= 75 && i <= 94) dept = 'English';
  else if (i >= 95 && i <= 106) dept = 'Law';
  else if (i === 108) dept = 'Bangla';

  f.department = dept;

  // Make sure we skip the duplicate at 107 (Dr. Md. Maruf Hassan)
  // or any other exact name duplicates
  if (!seenNames.has(f.name) || f.name === 'Md. Alamin' /* sometimes there are 2 */) {
    // wait, I'll only skip if it's the known duplicate "Dr. Md. Maruf Hassan" at 107
    if (i === 107 && f.name === 'Dr. Md. Maruf Hassan') {
      return; // skip duplicate
    }
    seenNames.add(f.name);
    cleanedData.push(f);
  }
});

fs.writeFileSync('records/faculty.json', JSON.stringify(cleanedData, null, 2));
console.log(`Cleaned data! Total entries: ${cleanedData.length}`);
