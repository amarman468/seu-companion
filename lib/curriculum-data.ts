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
  return (code || "").replace(/\s+/g, "").toUpperCase();
}

export function extractPrereqCodes(raw: string): string[] {
  if (!raw || raw.toLowerCase() === "nil") return [];
  return [...raw.toUpperCase().matchAll(/\b[A-Z]{2,5}\s*\d{3,4}[A-Z]?\b/g)].map((m) =>
    m[0].replace(/\s+/g, "")
  );
}

/**
 * Deduplicates all courses within a single program (core semester courses + elective/major tracks).
 */
export function getProgramCatalogCourses(program: SeuProgramCurriculum): FlattenedCatalogCourse[] {
  const seen = new Set<string>();
  const out: FlattenedCatalogCourse[] = [];

  for (const sem of program.semesters) {
    for (const c of sem.courses) {
      // Skip generic placeholder slots like "CSE4XXX" or "Elective I" in catalog view when real tracks exist
      const norm = normalizeCourseCode(c.code);
      if (program.electiveTracks.length > 0 && (/X{2,}|\*{2,}/i.test(norm) || /^ELECTIVE/i.test(c.code))) {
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
