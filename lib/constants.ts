// SEU-specific constants

export const SEU_DEPARTMENTS = [
  // School of Engineering (SE)
  { code: "CSE", name: "Computer Science & Engineering", school: "School of Engineering (SE)" },
  { code: "EEE", name: "Electrical and Electronic Engineering", school: "School of Engineering (SE)" },
  { code: "TEX", name: "Textile Engineering", school: "School of Engineering (SE)" },
  { code: "ARC", name: "Architecture", school: "School of Engineering (SE)" },
  // School of Arts & Social Sciences (SASS)
  { code: "ECO", name: "Economics", school: "School of Arts & Social Sciences (SASS)" },
  { code: "ENG", name: "English", school: "School of Arts & Social Sciences (SASS)" },
  { code: "BAN", name: "Bangla", school: "School of Arts & Social Sciences (SASS)" },
  // School of Business Studies (SBS)
  { code: "BBA", name: "Business Administration", school: "School of Business Studies (SBS)" },
  // School of Law (SL)
  { code: "LAW", name: "Law", school: "School of Law (SL)" },
  // School of Science (SS)
  { code: "PHR", name: "Pharmacy", school: "School of Science (SS)" },
  // School of Information Technology (SIT)
  { code: "ICT", name: "Information & Communication Technology", school: "School of Information Technology (SIT)" },
] as const;


export const SEU_PROGRAMS = [
  // School of Engineering
  { id: "B.Sc in CSE", name: "B.Sc in Computer Science & Engineering", departmentCode: "CSE", totalCredits: 141 },
  { id: "B.Sc in EEE", name: "B.Sc in Electrical & Electronic Engineering", departmentCode: "EEE", totalCredits: 140 },
  { id: "B.Sc in Textile Eng.", name: "B.Sc in Textile Engineering", departmentCode: "TEX", totalCredits: 149 },
  { id: "B. Architecture", name: "Bachelor of Architecture", departmentCode: "ARC", totalCredits: 169 },
  // School of Science
  { id: "B. Pharm", name: "Bachelor of Pharmacy", departmentCode: "PHR", totalCredits: 160 },
  // School of Information Technology
  { id: "B.Sc in ICT", name: "B.Sc in Information & Communication Technology", departmentCode: "ICT", totalCredits: 140 },
  // Southeast Business School
  { id: "BBA", name: "Bachelor of Business Administration", departmentCode: "BBA", totalCredits: 130 },
  { id: "MBA (Regular)", name: "Master of Business Administration (Regular)", departmentCode: "BBA", totalCredits: 60 },
  { id: "MBA (1 Year)", name: "Master of Business Administration (1 Year)", departmentCode: "BBA", totalCredits: 36 },
  { id: "EMBA", name: "Executive MBA", departmentCode: "BBA", totalCredits: 48 },
  // School of Law
  { id: "LLB (Hons.)", name: "Bachelor of Laws (Hons.)", departmentCode: "LAW", totalCredits: 141 },
  { id: "LLM", name: "Master of Laws", departmentCode: "LAW", totalCredits: 40 },
  // School of Arts & Social Sciences
  { id: "BA in English", name: "BA in English (Hons.)", departmentCode: "ENG", totalCredits: 132 },
  { id: "BSS in Economics", name: "BSS in Economics (Hons.)", departmentCode: "ECO", totalCredits: 132 },
  { id: "BA in Bangla", name: "BA in Bangla (Hons.)", departmentCode: "BAN", totalCredits: 132 },
  { id: "MA in English", name: "MA in English (1 year)", departmentCode: "ENG", totalCredits: 40 },
  { id: "MA in Bangla", name: "MA in Bangla (1 year)", departmentCode: "BAN", totalCredits: 40 },
  { id: "MDS", name: "Master of Development Studies", departmentCode: "ECO", totalCredits: 40 },
] as const;

export const GRADING_SCALE = [
  { grade: "A+", point: 4.00, minMarks: 97, maxMarks: 100 },
  { grade: "A",  point: 4.00, minMarks: 90, maxMarks: 96 },
  { grade: "A-", point: 3.70, minMarks: 85, maxMarks: 89 },
  { grade: "B+", point: 3.30, minMarks: 80, maxMarks: 84 },
  { grade: "B",  point: 3.00, minMarks: 75, maxMarks: 79 },
  { grade: "B-", point: 2.70, minMarks: 70, maxMarks: 74 },
  { grade: "C+", point: 2.30, minMarks: 65, maxMarks: 69 },
  { grade: "C",  point: 2.00, minMarks: 60, maxMarks: 64 },
  { grade: "D",  point: 1.00, minMarks: 50, maxMarks: 59 },
  { grade: "F",  point: 0.00, minMarks: 0,  maxMarks: 49 },
] as const;

export const DAYS_OF_WEEK = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

export const FORUM_TAGS = [
  "exam",
  "assignment",
  "help",
  "tips",
  "resource",
  "event",
  "discussion",
  "career",
] as const;

export const CLASS_COLORS = [
  "#3b82f6", // blue
  "#ef4444", // red
  "#22c55e", // green
  "#f59e0b", // amber
  "#8b5cf6", // violet
  "#ec4899", // pink
  "#06b6d4", // cyan
  "#f97316", // orange
  "#14b8a6", // teal
  "#6366f1", // indigo
] as const;

export const CREDIT_OPTIONS = [0.75, 1, 1.5, 2, 3, 4, 4.5, 6] as const;

export function getGradePoint(grade: string): number {
  const normalized = grade.trim().toUpperCase();
  const found = GRADING_SCALE.find((g) => g.grade === normalized);
  return found ? found.point : 0;
}

export function calculateGPA(
  courses: { credits: number; gradePoint: number }[]
): number {
  const totalCredits = courses.reduce((sum, c) => sum + c.credits, 0);
  if (totalCredits === 0) return 0;
  const weightedSum = courses.reduce(
    (sum, c) => sum + c.credits * c.gradePoint,
    0
  );
  return Number((weightedSum / totalCredits).toFixed(2));
}

export function calculateCGPA(
  semesters: { gpa: number; totalCredits: number }[]
): number {
  const totalCredits = semesters.reduce((sum, s) => sum + s.totalCredits, 0);
  if (totalCredits === 0) return 0;
  const weightedSum = semesters.reduce(
    (sum, s) => sum + s.gpa * s.totalCredits,
    0
  );
  return Number((weightedSum / totalCredits).toFixed(2));
}

/**
 * Exact cumulative GPA directly from individual courses across all semesters
 * (avoids intermediate per-semester rounding drift).
 */
export function calculateExactCGPA(
  semesters: { courses: { credits: number; gradePoint: number }[] }[]
): number {
  return calculateGPA(semesters.flatMap((s) => s.courses));
}
