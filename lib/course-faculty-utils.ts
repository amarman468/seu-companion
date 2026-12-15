export type ViewerAccessLevel = "guest" | "unpaid" | "active";

export interface PublicFacultyOption {
  id: string;
  name: string;
  initials: string | null;
  designation: string;
  departments: string[];
}

export interface PublicCourseFacultyEntry {
  facultyId: string;
  name: string;
  initials: string | null;
  designation: string;
  department: string;
  reportCount: number;
  totalReviews: number;
}

export interface CourseFacultyReviewItem {
  id: string;
  courseCode: string | null;
  teachingQuality: number;
  gradingFairness: number;
  helpfulness: number;
  reviewText: string;
  createdAt: string;
}

export interface CourseFacultyReviewDetail {
  facultyId: string;
  name: string;
  initials: string | null;
  designation: string;
  department: string;
  room: string | null;
  reportCount: number;
  overallRating: number;
  avgTeachingQuality: number;
  avgGradingFairness: number;
  avgHelpfulness: number;
  totalReviews: number;
  reviews: CourseFacultyReviewItem[];
}

/**
 * Normalizes a course code by stripping spaces, hyphens, and punctuation (e.g. "CSE-2101" -> "CSE2101").
 */
export function normalizeCourseCodeKey(raw: string): string {
  return String(raw || "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toUpperCase()
    .slice(0, 20);
}

/**
 * Strips common academic titles so duplicate faculty entries match reliably across official & custom additions.
 */
export function normalizeFacultyNameKey(raw: string): string {
  return String(raw || "")
    .toLowerCase()
    .replace(/\b(prof\.?|professor|dr\.?|engr\.?|mr\.?|ms\.?|mrs\.?|md\.?|ph\.?d\.?)\b/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Detects generic curriculum placeholder slots (e.g. "CSE4XXX", "EEE4***", "Elective I", "Major Course I")
 * that are not real catalog courses and should not be mapped in CourseFacultyMapping.
 */
export function isPlaceholderCourse(code: string, title?: string): boolean {
  const norm = normalizeCourseCodeKey(code);
  const cleanCode = String(code || "").trim();
  const cleanTitle = String(title || "").trim();
  if (!norm) return true;
  if (/X{2,}|\*{2,}/i.test(cleanCode)) return true;
  if (/^(ELECTIVE|MAJORCOURSE|OPTIONAL|OPENELECTIVE|GENED)/i.test(norm)) return true;
  if (/^GED\d{1,2}$/i.test(norm)) return true;
  if (
    /^(elective|major\s+course|optional\s+course|open\s+elective|general\s+education\s+elective)/i.test(
      cleanTitle
    )
  ) {
    return true;
  }
  return false;
}

const PROGRAM_TO_DEPT_CODE: Record<string, string> = {
  CSE: "CSE",
  SWE: "SWE",
  ICT: "ICT",
  EEE: "EEE",
  TEX: "TEX",
  ARC: "ARC",
  BBA: "BBA",
  MBA: "BBA",
  "MBA-F": "BBA",
  EMBA: "BBA",
  "MBA-1Y": "BBA",
  ECO: "ECO",
  MDS: "ECO",
  ENG: "ENG",
  "MA-ENG": "ENG",
  BAN: "BAN",
  "MA-BAN": "BAN",
  LAW: "LAW",
  LLM: "LAW",
  PHR: "PHR",
};

/**
 * Resolves any undergraduate or graduate program code (e.g. "CSE (150-Cr)", "EMBA", "LLM", "MDS", "MA-BAN")
 * to its canonical SEU_DEPARTMENTS code ("CSE", "BBA", "LAW", "ECO", "BAN").
 */
export function resolveProgramDepartmentCode(programCode: string): string {
  const stripped = String(programCode || "")
    .replace(/\s*\(.*\)$/, "")
    .trim()
    .toUpperCase();
  return PROGRAM_TO_DEPT_CODE[stripped] || stripped;
}
