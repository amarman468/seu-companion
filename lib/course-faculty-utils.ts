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
 * Strips UMS section suffixes after a course code (e.g. "CSE359.1" -> "CSE359",
 * "CSE 443.12" -> "CSE 443", "CSE261L.3" -> "CSE261L", "BPH1102 (Sec 2)" -> "BPH1102").
 * In SEU UMS codes, the token after `.` is the section number, never part of the course code.
 */
export function stripCourseSectionSuffix(raw: string): string {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return "";
  return trimmed
    .replace(/\s*\([^)]*\)\s*$/, "")
    .replace(/([A-Za-z]{2,6}\s*[-]?\s*\d{2,4}[A-Za-z]?)\s*[./]\s*[A-Za-z0-9-]+\b.*$/, "$1")
    .trim();
}

/**
 * Cleans a user-entered or UMS-imported course code for storage and display by removing
 * section suffixes (e.g. "CSE359.1" -> "CSE359", "cse 443.2" -> "CSE443") while leaving
 * non-code free-text labels (e.g. "General") intact.
 */
export function normalizeDisplayCourseCode(raw: string): string {
  const stripped = stripCourseSectionSuffix(raw).replace(/\s+/g, " ").trim();
  if (!stripped) return "";
  const compact = stripped.replace(/[\s-]+/g, "").toUpperCase();
  if (/^[A-Z]{2,6}\d{2,4}[A-Z]?$/.test(compact)) {
    return compact;
  }
  return stripped;
}

/**
 * Normalizes a course code by stripping section suffixes (e.g. "CSE359.1" -> "CSE359"),
 * spaces, hyphens, and punctuation (e.g. "CSE-2101" -> "CSE2101").
 */
export function normalizeCourseCodeKey(raw: string): string {
  return stripCourseSectionSuffix(raw)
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
  if (/\d[xX*]|\*+$/.test(cleanCode)) return true;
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

/**
 * Maps unambiguous SEU course code prefixes to canonical SEU_DEPARTMENTS codes.
 * General/cross-departmental service courses (MAT, PHY, CHM, STA, GED, SOC, etc.)
 * intentionally return null so faculty aren't tagged with the wrong home department.
 */
const COURSE_PREFIX_TO_DEPT_CODE: Record<string, string> = {
  CSE: "CSE",
  SWE: "SWE",
  ICT: "ICT",
  CS: "ICT",
  DS: "ICT",
  RE: "ICT",
  EEE: "EEE",
  ETE: "EEE",
  PSD: "EEE",
  MEN: "EEE",
  TEX: "TEX",
  BCE: "TEX",
  MEC: "TEX",
  ARC: "ARC",
  MEP: "ARC",
  STR: "ARC",
  ECO: "ECO",
  MDS: "ECO",
  ENG: "ENG",
  ELL: "ENG",
  BAN: "BAN",
  BEN: "BAN",
  BNG: "BAN",
  BBA: "BBA",
  BUS: "BBA",
  ACT: "BBA",
  FIN: "BBA",
  MGT: "BBA",
  MKT: "BBA",
  HRM: "BBA",
  MIS: "BBA",
  SCM: "BBA",
  BNK: "BBA",
  MBA: "BBA",
  EMBA: "BBA",
  TAM: "BBA",
  LAW: "LAW",
  LLB: "LAW",
  LLM: "LAW",
  PHR: "PHR",
  BPH: "PHR",
  ORE: "PHR",
};

/**
 * Extracts a canonical root SEU course code (stripping section suffixes like `.2`, `(Sec 1)`, `/2`)
 * and validates that it is a real catalog course code (not a placeholder like `CSE4XXX` or `GED01`).
 */
export function extractCanonicalCourseCode(raw: string): string | null {
  const withoutSection = stripCourseSectionSuffix(raw).toUpperCase();
  if (!withoutSection) return null;
  const norm = normalizeCourseCodeKey(withoutSection);
  if (norm.length < 4 || norm.length > 16) return null;
  if (isPlaceholderCourse(withoutSection) || isPlaceholderCourse(norm)) return null;
  if (!/^[A-Z]{2,6}\d{2,4}[A-Z]?$/.test(norm)) return null;
  return norm;
}

/**
 * Infers a canonical SEU department code (e.g. "CSE", "ECO", "BBA", "PHR") from a course code
 * such as "CSE443.2", "ECO461.6", or "BPH1102L". Returns null for cross-department service prefixes.
 */
export function inferDepartmentCodeFromCourseCode(courseCode: string): string | null {
  const root = extractCanonicalCourseCode(courseCode);
  if (!root) return null;
  const prefixMatch = root.match(/^([A-Z]{2,6})\d/);
  if (!prefixMatch) return null;
  return COURSE_PREFIX_TO_DEPT_CODE[prefixMatch[1]] ?? null;
}

export interface ParsedFacultyLabel {
  name: string | null;
  initials: string | null;
  hasExplicitInitials: boolean;
}

const FACULTY_PLACEHOLDER_SET = new Set([
  "tba",
  "tbd",
  "na",
  "n/a",
  "none",
  "nil",
  "null",
  "unknown",
  "to be announced",
  "to be decided",
  "to be assigned",
  "faculty",
  "faculty member",
  "staff",
  "visiting",
  "visiting faculty",
  "adjunct",
  "adjunct faculty",
  "guest",
  "guest faculty",
  "instructor",
  "teacher",
  "professor",
  "lecturer",
  "room",
  "lab",
  "exam",
  "quiz",
  "seat",
  "slot",
  "final",
  "mid",
  "midterm",
  "admin",
  "seu",
]);

function normalizeInitialsToken(raw: string): string | null {
  const cleaned = String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  if (cleaned.length < 2 || cleaned.length > 6) return null;
  if (!/[A-Z]{2,}/.test(cleaned)) return null;
  if (FACULTY_PLACEHOLDER_SET.has(cleaned.toLowerCase())) return null;
  return cleaned;
}

function cleanFacultyFullName(raw: string): string | null {
  const collapsed = String(raw || "")
    .replace(/\s+/g, " ")
    .replace(/^[,\-–—:|]+|[,\-–—:|]+$/g, "")
    .trim();
  if (!collapsed || collapsed.length < 3 || collapsed.length > 80) return null;
  const low = collapsed.toLowerCase();
  if (FACULTY_PLACEHOLDER_SET.has(low)) return null;
  // Reject digits, URLs, emails, HTML/code tokens, or multi-faculty slash/semicolon strings
  if (/\d/.test(collapsed)) return null;
  if (/https?:\/\/|www\.|[@/\\<>{};=]/.test(collapsed)) return null;
  if (/^(?:room|hall|lab|slot|seat|floor|building|section|sec)\b/i.test(collapsed)) return null;
  if (!/^[A-Za-z][A-Za-z.\s'-]{2,79}$/.test(collapsed)) return null;
  if (normalizeFacultyNameKey(collapsed).length < 3) return null;
  return collapsed;
}

/**
 * Parses SEU UMS and manual faculty strings into structured full name + UMS initials.
 * Supports:
 * - "[GMRN] Gazi Maliha Raisa Noor" -> { name: "Gazi Maliha Raisa Noor", initials: "GMRN", hasExplicitInitials: true }
 * - "Dr. Ashraful Islam (MAI)" -> { name: "Dr. Ashraful Islam", initials: "MAI", hasExplicitInitials: true }
 * - "Gazi Maliha Raisa Noor" -> { name: "Gazi Maliha Raisa Noor", initials: null, hasExplicitInitials: false }
 * - "[GMRN]" or "GMRN" -> { name: null, initials: "GMRN", hasExplicitInitials: ... }
 * Rejects placeholders ("TBA", "N/A", "Visiting Faculty") and non-name tokens ("Room 502").
 */
export function parseFacultyLabel(raw?: string | null): ParsedFacultyLabel | null {
  const trimmed = String(raw || "")
    .replace(/\s+/g, " ")
    .trim();
  if (!trimmed || trimmed.length > 100) return null;
  if (FACULTY_PLACEHOLDER_SET.has(trimmed.toLowerCase())) return null;

  // Pattern 1: Leading [INITIALS] or (INITIALS), optionally followed by full name
  const leading = trimmed.match(/^[\[(]\s*([A-Za-z0-9._-]{2,8})\s*[\])]\s*(.*)$/);
  if (leading) {
    const initials = normalizeInitialsToken(leading[1]);
    const rest = leading[2].trim();
    if (!rest) {
      return initials ? { name: null, initials, hasExplicitInitials: true } : null;
    }
    const name = cleanFacultyFullName(rest);
    if (name) {
      return { name, initials, hasExplicitInitials: Boolean(initials) };
    }
    return initials ? { name: null, initials, hasExplicitInitials: true } : null;
  }

  // Pattern 2: Full name followed by trailing [INITIALS] or (INITIALS)
  const trailing = trimmed.match(/^(.*?)\s*[\[(]\s*([A-Za-z0-9._-]{2,8})\s*[\])]$/);
  if (trailing) {
    const initials = normalizeInitialsToken(trailing[2]);
    const name = cleanFacultyFullName(trailing[1]);
    if (name) {
      return { name, initials, hasExplicitInitials: Boolean(initials) };
    }
    return initials ? { name: null, initials, hasExplicitInitials: true } : null;
  }

  // Pattern 3: Standalone uppercase initials token (e.g. "GMRN", "SKDA", "NR")
  if (/^[A-Z]{2,6}$/.test(trimmed)) {
    const initials = normalizeInitialsToken(trimmed);
    return initials ? { name: null, initials, hasExplicitInitials: false } : null;
  }

  // Pattern 4: Plain full name
  const name = cleanFacultyFullName(trimmed);
  if (!name) return null;
  return { name, initials: null, hasExplicitInitials: false };
}

/**
 * Checks whether a parsed faculty name has enough real name structure (at least 2 words
 * after stripping academic titles and at least one 3+ char word) to safely auto-create
 * a new directory entry without polluting the directory with nicknames or fragments.
 */
export function isEligibleForAutoCreateFaculty(name: string): boolean {
  const cleaned = cleanFacultyFullName(name);
  if (!cleaned) return false;
  const norm = normalizeFacultyNameKey(cleaned);
  if (norm.length < 5) return false;
  const words = norm.split(/\s+/).filter(Boolean);
  if (words.length < 2) return false;
  return words.some((w) => w.length >= 3);
}

/**
 * Computes the naive first-letter acronym used in seeded faculty data
 * (e.g. "Snigdha Krishna Das" -> "SKD").
 */
export function computeNaiveFacultyInitials(name: string): string {
  return String(name || "")
    .replace(/\b(?:prof\.?|professor|dr\.?|engr\.?|mr\.?|ms\.?|mrs\.?|md\.?|ph\.?d\.?)\b/gi, "")
    .split(/[\s.-]+/)
    .filter((w) => /^[A-Za-z]/.test(w))
    .map((w) => w[0].toUpperCase())
    .join("")
    .slice(0, 6);
}

/**
 * Determines whether an existing faculty record's initials can safely be backfilled or
 * upgraded to an explicit UMS bracketed code (e.g. replacing seeded "SKD" with official UMS "SKDA"
 * for "Snigdha Krishna Das", while blocking unrelated/spam initials or flip-flopping).
 */
export function canSafelyUpgradeInitials(
  facultyName: string,
  existingInitials: string | null | undefined,
  incomingInitials: string
): boolean {
  const next = normalizeInitialsToken(incomingInitials);
  if (!next || /\d/.test(next) || !/^[A-Z]{2,6}$/.test(next)) return false;

  const nameWords = String(facultyName || "")
    .toUpperCase()
    .split(/[\s.'-]+/)
    .map((w) => w.replace(/[^A-Z]/g, ""))
    .filter(Boolean);
  if (nameWords.length === 0) return false;

  // Verify the incoming UMS code starts with an actual word initial and all its letters
  // appear in order across the faculty's name words (blocking garbage/numeric initials).
  let startOffset = -1;
  let runningOffset = 0;
  for (const w of nameWords) {
    if (w[0] === next[0]) {
      startOffset = runningOffset;
      break;
    }
    runningOffset += w.length;
  }
  if (startOffset === -1) return false;

  const joinedName = nameWords.join("");
  let searchFrom = startOffset;
  for (const ch of next) {
    const idx = joinedName.indexOf(ch, searchFrom);
    if (idx === -1) return false;
    searchFrom = idx + 1;
  }

  const existing = (existingInitials || "").trim().toUpperCase();
  if (!existing) return true;
  if (existing === next) return false;

  // Only upgrade if the stored initials match a naive first-letter acronym (from full or title-stripped name)
  const rawAcronym = String(facultyName || "")
    .split(/[\s.-]+/)
    .filter((w) => /^[A-Za-z]/.test(w))
    .map((w) => w[0].toUpperCase())
    .join("")
    .slice(0, 6);
  const strippedAcronym = computeNaiveFacultyInitials(facultyName);
  const existingLooksSeeded =
    existing === rawAcronym ||
    existing === rawAcronym.slice(0, 3) ||
    existing === strippedAcronym ||
    existing === strippedAcronym.slice(0, 3);
  return existingLooksSeeded;
}
