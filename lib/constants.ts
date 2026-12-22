// SEU-specific constants

const DEFAULT_SITE_URL = "https://seu-companion.vercel.app";

export function resolveSiteUrl(raw?: string): string {
  const trimmed = raw?.trim();
  if (!trimmed) return DEFAULT_SITE_URL;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.origin;
    }
  } catch {
    // Fall back to default origin if NEXT_PUBLIC_SITE_URL is malformed
  }
  return DEFAULT_SITE_URL;
}

/**
 * Canonical site origin used for metadata, sitemap, and structured data.
 * Set NEXT_PUBLIC_SITE_URL (e.g. https://seucompanion.com) when moving to a custom domain.
 */
export const SITE_URL = resolveSiteUrl(process.env.NEXT_PUBLIC_SITE_URL);

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";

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
  { code: "SWE", name: "Software Engineering", school: "School of Information Technology (SIT)" },
] as const;

export const SEU_PROGRAMS = [
  // School of Engineering
  { id: "B.Sc in CSE", name: "B.Sc in Computer Science & Engineering", departmentCode: "CSE", totalCredits: 141 },
  { id: "B.Sc in EEE", name: "B.Sc in Electrical & Electronic Engineering", departmentCode: "EEE", totalCredits: 142 },
  { id: "B.Sc in Textile Eng.", name: "B.Sc in Textile Engineering", departmentCode: "TEX", totalCredits: 149 },
  { id: "B. Architecture", name: "Bachelor of Architecture", departmentCode: "ARC", totalCredits: 170 },
  // School of Science
  { id: "B. Pharm", name: "Bachelor of Pharmacy", departmentCode: "PHR", totalCredits: 160 },
  // School of Information Technology
  { id: "B.Sc in ICT", name: "B.Sc in Information & Communication Technology", departmentCode: "ICT", totalCredits: 140 },
  { id: "B.Sc in SWE", name: "B.Sc in Software Engineering", departmentCode: "SWE", totalCredits: 140 },
  // Southeast Business School
  { id: "BBA", name: "Bachelor of Business Administration", departmentCode: "BBA", totalCredits: 130 },
  { id: "MBA (Regular)", name: "Master of Business Administration (Regular)", departmentCode: "BBA", totalCredits: 60 },
  { id: "MBA (Friday)", name: "Master of Business Administration (Friday)", departmentCode: "BBA", totalCredits: 48 },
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

/**
 * Official Southeast University (SEU), Bangladesh grading policy
 * following the Bangladesh UGC uniform grading scale.
 */
export const GRADING_SCALE = [
  { grade: "A+", point: 4.00, minMarks: 80, maxMarks: 100 },
  { grade: "A",  point: 3.75, minMarks: 75, maxMarks: 79 },
  { grade: "A-", point: 3.50, minMarks: 70, maxMarks: 74 },
  { grade: "B+", point: 3.25, minMarks: 65, maxMarks: 69 },
  { grade: "B",  point: 3.00, minMarks: 60, maxMarks: 64 },
  { grade: "B-", point: 2.75, minMarks: 55, maxMarks: 59 },
  { grade: "C+", point: 2.50, minMarks: 50, maxMarks: 54 },
  { grade: "C",  point: 2.25, minMarks: 45, maxMarks: 49 },
  { grade: "D",  point: 2.00, minMarks: 40, maxMarks: 44 },
  { grade: "F",  point: 0.00, minMarks: 0,  maxMarks: 39 },
] as const;

/** Non-GPA transcript status grades (excluded from GPA denominator and earned credits). */
export const NON_GPA_GRADES = ["W", "I", "S", "U"] as const;

export const VALID_TRANSCRIPT_GRADES = [
  ...GRADING_SCALE.map((g) => g.grade),
  ...NON_GPA_GRADES,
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

export const CREDIT_OPTIONS = [0, 0.75, 1, 1.5, 2, 3, 4, 4.5, 6] as const;

export function isNonGpaGrade(grade?: string | null): boolean {
  if (!grade) return false;
  return (NON_GPA_GRADES as readonly string[]).includes(grade.trim().toUpperCase());
}

export function normalizeTranscriptGrade(grade: string): string {
  const normalized = grade.replace(/\s+/g, "").toUpperCase();
  if ((VALID_TRANSCRIPT_GRADES as readonly string[]).includes(normalized)) {
    return normalized;
  }
  return "F";
}

export function getGradePoint(grade: string): number {
  const normalized = grade.trim().toUpperCase();
  const found = GRADING_SCALE.find((g) => g.grade === normalized);
  return found ? found.point : 0;
}

interface GradeCourseLike {
  courseName?: string;
  credits: number;
  grade?: string;
  gradePoint: number;
}

function normalizeCourseKey(name?: string): string | null {
  if (!name) return null;
  const trimmed = name.trim().toUpperCase();
  if (!trimmed) return null;
  // Extract canonical course code if present (e.g. "CSE 101 - Intro" -> "CSE101")
  const codeMatch = trimmed.match(/^([A-Z]{2,5})\s*[- ]?\s*(\d{3,4}[A-Z]?)\b/);
  if (codeMatch) return `${codeMatch[1]}${codeMatch[2]}`;
  return trimmed.replace(/\s+/g, " ");
}

/**
 * Deduplicates retaken courses across semesters, keeping the highest gradePoint
 * (or latest attempt on a tie) for each unique course code/name, while excluding
 * non-GPA grades (W, I, S, U).
 */
function resolveEffectiveCourses<T extends GradeCourseLike>(
  semesters: { courses: T[] }[]
): T[] {
  const all = semesters.flatMap((s) => s.courses).filter((c) => !isNonGpaGrade(c.grade));
  const bestByKey = new Map<string, T>();
  const unnamed: T[] = [];

  for (const course of all) {
    const key = normalizeCourseKey(course.courseName);
    if (!key) {
      unnamed.push(course);
      continue;
    }
    const prev = bestByKey.get(key);
    const curPt = Number.isFinite(course.gradePoint) ? course.gradePoint : 0;
    const prevPt = prev && Number.isFinite(prev.gradePoint) ? prev.gradePoint : -1;
    if (!prev || curPt >= prevPt) {
      bestByKey.set(key, course);
    }
  }

  return [...bestByKey.values(), ...unnamed];
}

export function calculateGPA(courses: GradeCourseLike[]): number {
  const gpaCourses = courses.filter(
    (c) =>
      !isNonGpaGrade(c.grade) &&
      Number.isFinite(c.credits) &&
      c.credits > 0 &&
      Number.isFinite(c.gradePoint)
  );
  const totalCredits = gpaCourses.reduce((sum, c) => sum + c.credits, 0);
  if (totalCredits <= 0) return 0;
  const weightedSum = gpaCourses.reduce(
    (sum, c) => sum + c.credits * Math.max(0, c.gradePoint),
    0
  );
  return Number((weightedSum / totalCredits).toFixed(2));
}

/**
 * Exact cumulative GPA directly from individual courses across all semesters
 * (avoids per-semester rounding drift and supersedes retaken attempts).
 */
export function calculateExactCGPA(
  semesters: { courses: GradeCourseLike[] }[]
): number {
  return calculateGPA(resolveEffectiveCourses(semesters));
}

/**
 * Total earned/completed credits across all semesters (deduplicating retakes,
 * including Satisfactory "S" passing grades, and excluding F, W, I, and U grades).
 */
export function calculateEarnedCredits(
  semesters: { courses: GradeCourseLike[] }[]
): number {
  const effective = resolveEffectiveCourses(semesters);
  const seenKeys = new Set<string>();
  let total = 0;

  for (const c of effective) {
    const key = normalizeCourseKey(c.courseName);
    if (key) seenKeys.add(key);
    const normalized = c.grade?.trim().toUpperCase();
    if (
      normalized === "F" ||
      !Number.isFinite(c.gradePoint) ||
      c.gradePoint <= 0 ||
      !Number.isFinite(c.credits)
    ) {
      continue;
    }
    total += Math.max(0, c.credits);
  }

  // Include Satisfactory ("S") non-GPA passing courses that aren't already counted via GPA attempt
  const seenSKeys = new Set<string>();
  for (const s of semesters) {
    for (const c of s.courses) {
      if (c.grade?.trim().toUpperCase() !== "S") continue;
      if (!Number.isFinite(c.credits) || c.credits <= 0) continue;
      const key = normalizeCourseKey(c.courseName);
      if (key) {
        if (seenKeys.has(key) || seenSKeys.has(key)) continue;
        seenSKeys.add(key);
      }
      total += Math.max(0, c.credits);
    }
  }

  return Number(total.toFixed(2));
}
