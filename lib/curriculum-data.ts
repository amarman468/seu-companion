import { isPlaceholderCourse, stripCourseSectionSuffix } from "@/lib/course-faculty-utils";

export interface ProgramCourse {
  code: string;
  title: string;
  category: string;
  prototype: string;
  credits: number;
  prerequisite: string;
  topics?: string[];
}

export interface ProgramSemester {
  semester: number;
  total_credits: number;
  courses: ProgramCourse[];
}

export interface ProgramElectiveTrack {
  name: string;
  courses: ProgramCourse[];
}

export interface ProgramCreditBreakdown {
  category: string;
  courses: number;
  credits: number;
}

export interface SeuProgramCurriculum {
  id: string;
  code: string;
  name: string;
  school: string;
  level: "Undergraduate" | "Graduate";
  effectiveFrom: string;
  duration: string;
  minCgpa: string;
  total_semesters: number;
  total_credits: number;
  required_courses: number;
  sourceUrl: string;
  creditBreakdown: ProgramCreditBreakdown[];
  semesters: ProgramSemester[];
  electiveTracks: ProgramElectiveTrack[];
}

export interface SeuCurriculaDataset {
  programs: SeuProgramCurriculum[];
}

export interface FlattenedCatalogCourse extends ProgramCourse {
  programId: string;
  programCode: string;
  programName: string;
  level: "Undergraduate" | "Graduate";
  semester?: number;
  trackName?: string;
}

export function normalizeCourseCode(code: string): string {
  return stripCourseSectionSuffix(code).replace(/\s+/g, "").toUpperCase();
}

const PREREQ_STOPWORDS = new Set([
  "OF",
  "IN",
  "AT",
  "TO",
  "OR",
  "BY",
  "AN",
  "AS",
  "IS",
  "ON",
  "NO",
  "UP",
]);

export function extractPrereqCodes(raw: string): string[] {
  if (!raw || raw.toLowerCase() === "nil") return [];
  return [...raw.toUpperCase().matchAll(/\b([A-Z]{2,5})\s*(\d{3,4}[A-Z]?)\b/g)]
    .filter((m) => !PREREQ_STOPWORDS.has(m[1]))
    .map((m) => `${m[1]}${m[2]}`);
}

/**
 * Deduplicates all courses within a single program (core semester courses + elective/major tracks).
 */
export function getProgramCatalogCourses(program: SeuProgramCurriculum): FlattenedCatalogCourse[] {
  const seen = new Set<string>();
  const out: FlattenedCatalogCourse[] = [];

  for (const sem of program.semesters) {
    for (const c of sem.courses) {
      // Skip generic placeholder slots like "CSE4XXX", "Elective I", or "Major Course I" in catalog view when real tracks exist
      const norm = normalizeCourseCode(c.code);
      if (program.electiveTracks.length > 0 && isPlaceholderCourse(c.code, c.title)) {
        continue;
      }
      const key = `${norm}|${c.title.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        ...c,
        programId: program.id,
        programCode: program.code,
        programName: program.name,
        level: program.level,
        semester: sem.semester,
      });
    }
  }

  for (const track of program.electiveTracks) {
    for (const c of track.courses) {
      const norm = normalizeCourseCode(c.code);
      const key = `${norm}|${c.title.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        ...c,
        category: c.category === "Elective" ? track.name : c.category,
        programId: program.id,
        programCode: program.code,
        programName: program.name,
        level: program.level,
        trackName: track.name,
      });
    }
  }

  return out;
}

/**
 * Builds a deep link to AI Study Studio (Tutor Chat) pre-filled for studying a specific SEU course.
 */
export function buildAiStudyHref(
  course: Pick<ProgramCourse, "code" | "title">,
  programCode?: string
): string {
  const deptLabel = programCode ? `${programCode}, ` : "";
  const prompt = `Help me study ${course.code} — ${course.title} (${deptLabel}Southeast University). Give me a concise overview of core concepts to master, important formulas or frameworks, likely midterm/final exam topics, and 3 quick practice questions.`;
  const params = new URLSearchParams({
    tab: "chat",
    code: course.code,
    topic: course.title,
    prompt,
  });
  return `/dashboard/ai?${params.toString()}`;
}

/**
 * Builds a deep link to AI Study Studio (Tutor Chat) pre-filled to generate a detailed syllabus & study guide.
 */
export function buildAiSyllabusHref(
  course: Pick<ProgramCourse, "code" | "title" | "topics">,
  programCode?: string
): string {
  const deptLabel = programCode ? `${programCode}, ` : "";
  const topicHint =
    course.topics && course.topics.length > 0
      ? ` Cover these key topics: ${course.topics.join(", ")}.`
      : "";
  const prompt = `Create a structured week-by-week syllabus outline and study guide for ${course.code} — ${course.title} (${deptLabel}Southeast University).${topicHint} Include weekly modules, recommended textbooks, practical tips, and midterm/final preparation advice.`;
  const params = new URLSearchParams({
    tab: "chat",
    code: course.code,
    topic: course.title,
    prompt,
  });
  return `/dashboard/ai?${params.toString()}`;
}

/**
 * Builds a deep link to AI Study Studio (Smart Quiz Generator) pre-filled for a specific SEU course.
 */
export function buildAiQuizHref(course: Pick<ProgramCourse, "code" | "title">): string {
  const params = new URLSearchParams({
    tab: "quiz",
    code: course.code,
    topic: course.title,
  });
  return `/dashboard/ai?${params.toString()}`;
}
