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
}

export interface ParsedCourse {
  courseCode: string;
  sections: ParsedSection[];
}

export function timeToMinutes(timeStr: string): number {
  if (!timeStr) return 0;
  const parts = timeStr.trim().split(':');
  const h = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  return (h * 60) + (isNaN(m) ? 0 : m);
}

export function checkSlotsConflict(slotA: ParsedSlot, slotB: ParsedSlot): boolean {
  if (slotA.day !== slotB.day) return false;
  return Math.max(slotA.startMin, slotB.startMin) < Math.min(slotA.endMin, slotB.endMin);
}

export function checkSectionsConflict(secA: ParsedSection, secB: ParsedSection): { conflict: boolean; slotA?: ParsedSlot; slotB?: ParsedSlot } {
  for (const slotA of secA.slots) {
    for (const slotB of secB.slots) {
      if (checkSlotsConflict(slotA, slotB)) {
        return { conflict: true, slotA, slotB };
      }
    }
  }
  return { conflict: false };
}

export function parseSEUData(rawText: string): ParsedCourse[] {
  const lines = rawText.split('\n');
  const parsedCourses: Record<string, ParsedCourse> = {};

  lines.forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed) return;

    // Regex to match: COURSE.SECTION [INITIALS] Name <number> DAY # START ~ END @ ROOM
    const headerMatch = trimmed.match(/^([A-Z]{2,4}\d{3}[A-Z]?)\.(\d+)\s+\[([A-Za-z0-9]+)\]\s*(.*?)(?=\s+(?:SUN|MON|TUE|WED|THU|SAT)\s*#|$)/);

    let courseCode = '';
    let section = '';
    let facultyInitials = '';
    let facultyName = '';
    let remaining = trimmed;

    if (headerMatch) {
      courseCode = headerMatch[1];
      section = headerMatch[2];
      facultyInitials = headerMatch[3];
      facultyName = headerMatch[4].trim();
      // Remove trailing digits that SEU advising portal sometimes adds before the day
      facultyName = facultyName.replace(/\s+\d+$/, '').trim();
      remaining = trimmed.substring(headerMatch[0].length);
    } else {
      return; // Skip lines that don't match standard SEU header format
    }

    const slots: ParsedSlot[] = [];
    const slotRegex = /(SUN|MON|TUE|WED|THU|SAT)\s*#\s*(\d{2}:\d{2})\s*~\s*(\d{2}:\d{2})\s*@\s*([A-Za-z0-9]+)/g;
    let slotMatch;

    while ((slotMatch = slotRegex.exec(remaining)) !== null) {
      const day = slotMatch[1];
      const startTime = slotMatch[2];
      const endTime = slotMatch[3];
      const room = slotMatch[4];

      slots.push({
        day,
        startTime,
        endTime,
        startMin: timeToMinutes(startTime),
        endMin: timeToMinutes(endTime),
        room
      });
    }

    if (slots.length > 0) {
      const newSection: ParsedSection = {
        id: `${courseCode}.${section}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        courseCode,
        section,
        facultyInitials,
        facultyName,
        slots,
        isLocked: false
      };

      if (!parsedCourses[courseCode]) {
        parsedCourses[courseCode] = { courseCode, sections: [] };
      }
      parsedCourses[courseCode].sections.push(newSection);
    }
  });

  return Object.values(parsedCourses);
}

export function generateAllConflictFreeRoutines(courses: ParsedCourse[]): ParsedSection[][] {
  const allResults: ParsedSection[][] = [];
  const currentPath: ParsedSection[] = [];

  function backtrack(courseIndex: number) {
    if (courseIndex === courses.length) {
      allResults.push([...currentPath]);
      return;
    }

    const currentCourse = courses[courseIndex];

    // Check if any section in this course is locked by the user
    const lockedSection = currentCourse.sections.find(s => s.isLocked);
    const sectionsToTry = lockedSection ? [lockedSection] : currentCourse.sections;

    for (const section of sectionsToTry) {
      // Check if this section conflicts with any already chosen section in result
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
