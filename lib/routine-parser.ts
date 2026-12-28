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
  hasExplicitInitials?: boolean;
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
  if (slotA.day.toUpperCase() !== slotB.day.toUpperCase()) return false;
  if (
    !Number.isFinite(slotA.startMin) ||
    !Number.isFinite(slotA.endMin) ||
    !Number.isFinite(slotB.startMin) ||
    !Number.isFinite(slotB.endMin)
  ) {
    return false;
  }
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
  /([A-Za-z]{3,9})\s*#\s*(\d{1,2}[:.]\d{2}(?:\s*[AP]M)?)\s*(?:~|-|to)\s*(\d{1,2}[:.]\d{2}(?:\s*[AP]M)?)\s*(?:@\s*([A-Za-z0-9_\-/]+))?/gi;

/** Normalises "1:00" / "08.30" / "10:00 AM" style times. SEU classes run 08:00–21:00, so unqualified 1–7 means PM. */
function normaliseClock(raw: string): { text: string; minutes: number } | null {
  const match = raw.trim().match(/^(\d{1,2})[:.](\d{2})(?:\s*([AP]M))?$/i);
  if (!match) return null;
  let h = parseInt(match[1], 10);
  const m = parseInt(match[2], 10);
  const meridiem = match[3]?.toUpperCase();

  if (m < 0 || m > 59) return null;
  if (meridiem) {
    if (h < 1 || h > 12) return null;
    if (meridiem === "AM") {
      if (h === 12) h = 0;
    } else if (meridiem === "PM") {
      if (h !== 12) h += 12;
    }
  } else {
    if (h < 0 || h > 23) return null;
    if (h >= 1 && h <= 7) h += 12;
  }

  return { text: `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`, minutes: h * 60 + m };
}

export function minutesToClock(total: number | null): string {
  if (total === null || !Number.isFinite(total)) return "--:--";
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/** Extracts every `DAY # hh:mm ~ hh:mm @ ROOM` occurrence from one cell. */
function extractSlots(cell: string): ParsedSlot[] {
  const slots: ParsedSlot[] = [];
  TABLE_SLOT_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = TABLE_SLOT_RE.exec(cell)) !== null) {
    const day = DAY_ALIASES[match[1].toUpperCase()];
    if (!day) continue;
    let rawStart = match[2].trim();
    const rawEnd = match[3].trim();
    const startHasMeridiem = /[AP]M\s*$/i.test(rawStart);
    const endMeridiemMatch = rawEnd.match(/([AP]M)\s*$/i);
    if (!startHasMeridiem && endMeridiemMatch) {
      const endMeridiem = endMeridiemMatch[1].toUpperCase();
      const startHourMatch = rawStart.match(/^(\d{1,2})[:.]/);
      const endHourMatch = rawEnd.match(/^(\d{1,2})[:.]/);
      const sh = startHourMatch ? parseInt(startHourMatch[1], 10) : Number.NaN;
      const eh = endHourMatch ? parseInt(endHourMatch[1], 10) : Number.NaN;
      if (sh >= 1 && sh <= 12) {
        if (endMeridiem === "AM") {
          rawStart = `${rawStart} AM`;
        } else {
          // Preserve morning-to-noon (7..11 -> 12) and morning-to-early-afternoon (7..11 -> 1..sh-1) as AM
          const isMorningCrossingNoon =
            sh >= 7 && sh <= 11 && (eh === 12 || (eh >= 1 && eh < sh));
          rawStart = `${rawStart} ${isMorningCrossingNoon ? "AM" : "PM"}`;
        }
      }
    }
    const start = normaliseClock(rawStart);
    const end = normaliseClock(rawEnd);
    if (!start || !end) continue;
    let endMin = end.minutes;
    let endText = end.text;
    if (endMin <= start.minutes && endMin + 720 > start.minutes && endMin + 720 < 1440) {
      endMin += 720;
      endText = minutesToClock(endMin);
    }
    if (endMin <= start.minutes || endMin >= 1440) continue;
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

function parseFacultyCell(cell: string): {
  initials: string;
  name: string;
  hasExplicitInitials: boolean;
} {
  const trimmed = cell.trim();
  const bracket = trimmed.match(/^\[([^\]]+)\]\s*(.*)$/);
  if (bracket) {
    const initials = bracket[1].trim().toUpperCase();
    return { initials, name: bracket[2].trim() || initials, hasExplicitInitials: true };
  }
  if (!trimmed || trimmed.toUpperCase() === "TBA") {
    return { initials: "TBA", name: "To Be Announced", hasExplicitInitials: false };
  }
  const initials = trimmed
    .replace(/^(Dr\.|Prof\.|Md\.|Mr\.|Ms\.|Mrs\.)\s*/gi, "")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase())
    .join("")
    .slice(0, 5);
  return { initials: initials || "TBA", name: trimmed, hasExplicitInitials: false };
}

/** Parses the advising table as copied from UMS (multi-line or tab-separated cells). */
function parseUMSAdvisingTable(rawText: string): ParsedCourse[] {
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
    let faculty: { initials: string; name: string; hasExplicitInitials: boolean } | undefined;
    let advisingType: string | undefined;
    const slots: ParsedSlot[] = [];

    let facultyIsExplicit = false;
    for (const cell of body) {
      const cellSlots = extractSlots(cell);
      if (cellSlots.length > 0) {
        slots.push(...cellSlots);
        continue;
      }
      if (/^-?\d+(\.\d+)?$/.test(cell)) {
        const num = parseFloat(cell);
        if (credits === undefined && num >= 0 && num <= 12) {
          credits = num;
        } else if (seats === undefined) {
          seats = Math.max(0, Math.floor(num));
        }
        continue;
      }
      if (cell.startsWith("[")) {
        faculty = parseFacultyCell(cell);
        facultyIsExplicit = true;
        continue;
      }
      if (title !== undefined && !facultyIsExplicit && faculty === undefined && slots.length === 0) {
        faculty = parseFacultyCell(cell);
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
    const fac = faculty ?? {
      initials: "TBA",
      name: "To Be Announced",
      hasExplicitInitials: false,
    };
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
        hasExplicitInitials: fac.hasExplicitInitials,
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

function parseCompactSEUData(rawText: string): ParsedCourse[] {
  const lines = rawText.split("\n");
  const parsedCourses: Record<string, ParsedCourse> = {};

  lines.forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed) return;

    // Supports all 7 days (short or full names) and 2-6 letter department prefixes
    const headerMatch = trimmed.match(
      /^([A-Za-z]{2,6})\s?(\d{3,4}[A-Za-z]?)\.(\d+[A-Za-z]?)\s+\[([A-Za-z0-9._-]+)\]\s*(.*?)(?=\s+(?:SUN(?:DAY)?|MON(?:DAY)?|TUE(?:S|SDAY)?|WED(?:NESDAY)?|THU(?:R|RS|RSDAY)?|FRI(?:DAY)?|SAT(?:URDAY)?)\s*#|$)/i
    );

    if (!headerMatch) return;

    const courseCode = `${headerMatch[1]}${headerMatch[2]}`.toUpperCase();
    const section = headerMatch[3].toUpperCase();
    const facultyInitials = headerMatch[4].toUpperCase();
    const facultyName = headerMatch[5].trim().replace(/\s+\d+$/, "").trim();
    const remaining = trimmed.substring(headerMatch[0].length);

    const slots = extractSlots(remaining);

    if (slots.length > 0) {
      const newSection: ParsedSection = {
        id: `${courseCode}.${section}`,
        courseCode,
        section,
        facultyInitials,
        facultyName,
        hasExplicitInitials: true,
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

const DEFAULT_MAX_ROUTINES = 250;
const HARD_MAX_ROUTINES = 5000;

export function generateAllConflictFreeRoutines(
  courses: ParsedCourse[],
  maxResults: number = DEFAULT_MAX_ROUTINES
): ParsedSection[][] {
  if (courses.length === 0 || !Number.isFinite(maxResults) || maxResults <= 0) return [];
  const resultLimit = Math.min(Math.floor(maxResults), HARD_MAX_ROUTINES);
  const maxSteps = 250_000;
  let steps = 0;
  const allResults: ParsedSection[][] = [];

  // Minimum Remaining Values (MRV): explore locked / smallest-domain courses first to prune conflicts early
  const indexed = courses.map((course, originalIdx) => {
    const locked = course.sections.find((s) => s.isLocked);
    const domain = locked ? [locked] : course.sections;
    return { originalIdx, domain };
  });
  indexed.sort((a, b) => a.domain.length - b.domain.length || a.originalIdx - b.originalIdx);

  const currentPath: ParsedSection[] = [];
  const slotByOriginalIdx: ParsedSection[] = new Array(courses.length);

  function backtrack(courseIndex: number) {
    if (allResults.length >= resultLimit || steps >= maxSteps) return;

    if (courseIndex === indexed.length) {
      allResults.push([...slotByOriginalIdx]);
      return;
    }

    const { originalIdx, domain } = indexed[courseIndex];

    for (const section of domain) {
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
        slotByOriginalIdx[originalIdx] = section;
        backtrack(courseIndex + 1);
        currentPath.pop();
      }
    }
  }

  backtrack(0);
  return allResults;
}
