export interface ParsedSlot {
  day: string;
  startTime: string;
  endTime: string;
  startMin: number;
  endMin: number;
  room: string;
}

export interface ParsedSection {
  id: string;
  courseCode: string;
  section: string;
  facultyInitials: string;
  facultyName: string;
  slots: ParsedSlot[];
  isLocked?: boolean;
  /** Optional metadata available when pasting the full UMS advising table. */
  title?: string;
  credits?: number;
  availableSeats?: number;
  advisingType?: string;
}

export interface ParsedCourse {
  courseCode: string;
  title?: string;
  credits?: number;
  sections: ParsedSection[];
}

export function timeToMinutes(timeStr: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeStr.trim());
  if (!match) return Number.NaN;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return Number.NaN;
  return hours * 60 + minutes;
}

export function checkSlotsConflict(slotA: ParsedSlot, slotB: ParsedSlot): boolean {
  if (slotA.day !== slotB.day) return false;
  return Math.max(slotA.startMin, slotB.startMin) < Math.min(slotA.endMin, slotB.endMin);
}

export function checkSectionsConflict(
  secA: ParsedSection,
  secB: ParsedSection
): { conflict: boolean; slotA?: ParsedSlot; slotB?: ParsedSlot } {
  for (const slotA of secA.slots) {
    for (const slotB of secB.slots) {
      if (checkSlotsConflict(slotA, slotB)) {
        return { conflict: true, slotA, slotB };
      }
    }
  }
  return { conflict: false };
}

/**
 * Parses SEU routine data. Accepts both:
 *  - the compact one-line format (`CSE383.3 [NR] Name MON # 10:00 ~ 11:20 @ SEU611 ...`)
 *  - the UMS advising table copied from the portal (cells separated by tabs/newlines:
 *    Code, Title, Credits, Faculty, Available, Day # Time # Room, Advising Type, Note)
 * Results from both formats are merged by section id.
 */
export function parseSEUData(rawText: string): ParsedCourse[] {
  const compact = parseCompactSEUData(rawText);
  const table = parseUMSAdvisingTable(rawText);
  if (table.length === 0) return compact;
  if (compact.length === 0) return table;

  const merged: Record<string, ParsedCourse> = {};
  for (const course of [...compact, ...table]) {
    const target = (merged[course.courseCode] ??= {
      courseCode: course.courseCode,
      title: course.title,
      credits: course.credits,
      sections: [],
    });
    target.title ??= course.title;
    target.credits ??= course.credits;
    for (const sec of course.sections) {
      if (!target.sections.some((s) => s.id === sec.id)) target.sections.push(sec);
    }
  }
  return Object.values(merged);
}

/* ----------------------------- UMS table format ---------------------------- */

const DAY_ALIASES: Record<string, string> = {
  SUN: "SUN", SUNDAY: "SUN",
  MON: "MON", MONDAY: "MON",
  TUE: "TUE", TUES: "TUE", TUESDAY: "TUE",
  WED: "WED", WEDNESDAY: "WED",
  THU: "THU", THUR: "THU", THURS: "THU", THURSDAY: "THU",
  FRI: "FRI", FRIDAY: "FRI",
  SAT: "SAT", SATURDAY: "SAT",
};

const TABLE_HEADER_CELLS = new Set([
  "code", "title", "credits", "credit", "faculty", "available",
  "day # time # room", "advising type", "note", "section", "course",
]);

const TABLE_CODE_RE = /^([A-Za-z]{2,6})\s?(\d{3,4}[A-Za-z]?)\.(\d+[A-Za-z]?)$/;
const TABLE_SLOT_RE =
  /([A-Za-z]{3,9})\s*#\s*(\d{1,2}[:.]\d{2})\s*(?:~|-|to)\s*(\d{1,2}[:.]\d{2})\s*(?:@\s*([A-Za-z0-9_\-/]+))?/gi;

/** Normalises "1:00" / "08.30" style times. SEU classes run 08:00–21:00, so 1–7 o'clock means PM. */
function normaliseClock(raw: string): { text: string; minutes: number } {
  const [hRaw, mRaw = "0"] = raw.trim().replace(".", ":").split(":");
  let h = parseInt(hRaw, 10);
  const m = parseInt(mRaw, 10) || 0;
  if (h >= 1 && h <= 7) h += 12;
  return { text: `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`, minutes: h * 60 + m };
}

function minutesToClock(total: number): string {
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/** Extracts every `DAY # hh:mm ~ hh:mm @ ROOM` occurrence from one cell. */
export function extractSlots(cell: string): ParsedSlot[] {
  const slots: ParsedSlot[] = [];
  TABLE_SLOT_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = TABLE_SLOT_RE.exec(cell)) !== null) {
    const day = DAY_ALIASES[match[1].toUpperCase()];
    if (!day) continue;
    const start = normaliseClock(match[2]);
    const end = normaliseClock(match[3]);
    let endMin = end.minutes;
    let endText = end.text;
    if (endMin <= start.minutes && endMin + 720 > start.minutes) {
      endMin += 720;
      endText = minutesToClock(endMin);
    }
    if (endMin <= start.minutes) continue;
    slots.push({
      day,
      startTime: start.text,
      endTime: endText,
      startMin: start.minutes,
      endMin,
      room: (match[4] || "TBA").trim(),
    });
  }
  return slots;
}

function parseFacultyCell(cell: string): { initials: string; name: string } {
  const trimmed = cell.trim();
  const bracket = trimmed.match(/^\[([^\]]+)\]\s*(.*)$/);
  if (bracket) {
    const initials = bracket[1].trim().toUpperCase();
    return { initials, name: bracket[2].trim() || initials };
  }
  if (!trimmed || trimmed.toUpperCase() === "TBA") return { initials: "TBA", name: "To Be Announced" };
  const initials = trimmed
    .replace(/^(Dr\.|Prof\.|Md\.|Mr\.|Ms\.|Mrs\.)\s*/gi, "")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase())
    .join("")
    .slice(0, 5);
  return { initials: initials || "TBA", name: trimmed };
}

/** Parses the advising table as copied from UMS (multi-line or tab-separated cells). */
export function parseUMSAdvisingTable(rawText: string): ParsedCourse[] {
  if (!rawText.trim()) return [];
  const cells = rawText
    .replace(/\r\n/g, "\n")
    .split("\n")
    .flatMap((line) => (line.includes("\t") ? line.split("\t") : [line]))
    .map((c) => c.trim())
    .filter((c) => c.length > 0 && !TABLE_HEADER_CELLS.has(c.toLowerCase().replace(/\s+/g, " ")));

  const courses: Record<string, ParsedCourse> = {};
  let i = 0;
  while (i < cells.length) {
    const codeMatch = cells[i].match(TABLE_CODE_RE);
    if (!codeMatch) {
      i++;
      continue;
    }
    const courseCode = `${codeMatch[1]}${codeMatch[2]}`.toUpperCase();
    const section = codeMatch[3];
    i++;

    const body: string[] = [];
    while (i < cells.length && !TABLE_CODE_RE.test(cells[i])) body.push(cells[i++]);

    let title: string | undefined;
    let credits: number | undefined;
    let seats: number | undefined;
    let faculty: { initials: string; name: string } | undefined;
    let advisingType: string | undefined;
    const slots: ParsedSlot[] = [];

    for (const cell of body) {
      const cellSlots = extractSlots(cell);
      if (cellSlots.length > 0) {
        slots.push(...cellSlots);
        continue;
      }
      if (/^-?\d+(\.\d+)?$/.test(cell)) {
        if (credits === undefined) credits = parseFloat(cell);
        else if (seats === undefined) seats = Math.max(0, parseInt(cell, 10));
        continue;
      }
      if (cell.startsWith("[") || (title !== undefined && faculty === undefined && slots.length === 0)) {
        faculty ??= parseFacultyCell(cell);
        continue;
      }
      if (title === undefined && slots.length === 0) {
        title = cell;
        continue;
      }
      if (slots.length > 0 && advisingType === undefined && /^[A-Z][A-Z _-]{2,}$/.test(cell)) {
        advisingType = cell;
      }
      // Remaining cells (notes) are ignored.
    }

    if (slots.length === 0) continue;
    const fac = faculty ?? { initials: "TBA", name: "To Be Announced" };
    const id = `${courseCode}.${section}`;
    const course = (courses[courseCode] ??= { courseCode, title, credits, sections: [] });
    course.title ??= title;
    course.credits ??= credits;
    if (!course.sections.some((s) => s.id === id)) {
      course.sections.push({
        id,
        courseCode,
        section,
        facultyInitials: fac.initials,
        facultyName: fac.name,
        slots,
        isLocked: false,
        title,
        credits,
        availableSeats: seats,
        advisingType,
      });
    }
  }
  return Object.values(courses);
}

/* ---------------------------- Compact one-line format ---------------------- */

export function parseCompactSEUData(rawText: string): ParsedCourse[] {
  const lines = rawText.split("\n");
  const parsedCourses: Record<string, ParsedCourse> = {};

  lines.forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed) return;

    // Supports all 7 days including FRI (for graduate MBA/EMBA/LLM/MDS classes at SEU)
    const headerMatch = trimmed.match(
      /^([A-Z]{2,4}\d{3,4}[A-Z]?)\.(\d+)\s+\[([A-Za-z0-9._-]+)\]\s*(.*?)(?=\s+(?:SUN|MON|TUE|WED|THU|FRI|SAT)\s*#|$)/
    );

    if (!headerMatch) return;

    const courseCode = headerMatch[1];
    const section = headerMatch[2];
    const facultyInitials = headerMatch[3];
    const facultyName = headerMatch[4].trim().replace(/\s+\d+$/, "").trim();
    const remaining = trimmed.substring(headerMatch[0].length);

    const slots: ParsedSlot[] = [];
    const slotRegex =
      /(SUN|MON|TUE|WED|THU|FRI|SAT)\s*#\s*(\d{2}:\d{2})\s*~\s*(\d{2}:\d{2})\s*@\s*([A-Za-z0-9_-]+)/g;
    let slotMatch;

    while ((slotMatch = slotRegex.exec(remaining)) !== null) {
      const day = slotMatch[1];
      const startTime = slotMatch[2];
      const endTime = slotMatch[3];
      const room = slotMatch[4];
      const startMin = timeToMinutes(startTime);
      const endMin = timeToMinutes(endTime);

      if (endMin > startMin) {
        slots.push({
          day,
          startTime,
          endTime,
          startMin,
          endMin,
          room,
        });
      }
    }

    if (slots.length > 0) {
      const newSection: ParsedSection = {
        id: `${courseCode}.${section}`,
        courseCode,
        section,
        facultyInitials,
        facultyName,
        slots,
        isLocked: false,
      };

      if (!parsedCourses[courseCode]) {
        parsedCourses[courseCode] = { courseCode, sections: [] };
      }
      if (!parsedCourses[courseCode].sections.some((s) => s.id === newSection.id)) {
        parsedCourses[courseCode].sections.push(newSection);
      }
    }
  });

  return Object.values(parsedCourses);
}

export const DEFAULT_MAX_ROUTINES = 250;

export function generateAllConflictFreeRoutines(
  courses: ParsedCourse[],
  maxResults: number = DEFAULT_MAX_ROUTINES
): ParsedSection[][] {
  if (courses.length === 0 || !Number.isFinite(maxResults) || maxResults <= 0) return [];
  const resultLimit = Math.min(Math.floor(maxResults), DEFAULT_MAX_ROUTINES);
  const maxSteps = 100_000;
  let steps = 0;
  const allResults: ParsedSection[][] = [];
  const currentPath: ParsedSection[] = [];

  function backtrack(courseIndex: number) {
    if (allResults.length >= resultLimit || steps >= maxSteps) return;

    if (courseIndex === courses.length) {
      allResults.push([...currentPath]);
      return;
    }

    const currentCourse = courses[courseIndex];
    const lockedSection = currentCourse.sections.find((s) => s.isLocked);
    const sectionsToTry = lockedSection ? [lockedSection] : currentCourse.sections;

    for (const section of sectionsToTry) {
      if (allResults.length >= resultLimit || steps >= maxSteps) return;
      steps++;

      let hasConflict = false;
      for (const chosen of currentPath) {
        if (checkSectionsConflict(section, chosen).conflict) {
          hasConflict = true;
          break;
        }
      }

      if (!hasConflict) {
        currentPath.push(section);
        backtrack(courseIndex + 1);
        currentPath.pop();
      }
    }
  }

  backtrack(0);
  return allResults;
}
