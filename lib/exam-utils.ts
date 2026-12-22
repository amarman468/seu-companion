export type ExamType = "Midterm" | "Final" | "Lab Exam" | "Quiz";

export interface ExamItem {
  id: string;
  courseCode: string;
  courseTitle: string;
  examType: ExamType;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  room: string;
  seatNumber: string;
  faculty: string;
  notes: string;
}

export interface ExamOverlapConflict {
  date: string;
  examA: ExamItem;
  examB: ExamItem;
}

export interface SameDayCluster {
  date: string;
  exams: ExamItem[];
}

export function normalizeCourseRoot(code: string): string {
  const cleaned = (code || "")
    .trim()
    .replace(/\s*\([^)]*\)\s*$/, "")
    .replace(/[\s-]+/g, "")
    .toUpperCase();
  const match = cleaned.match(/^([A-Z]{2,6}\d{2,4}[A-Z]?)/);
  if (match) return match[1];
  return cleaned.replace(/[./]\d+[A-Z]?$/, "");
}

export function ensureValidExamTimeRange(
  startTime: string,
  endTime: string
): { startTime: string; endTime: string } {
  const startMin = timeToMinutes(startTime);
  const endMin = timeToMinutes(endTime);
  if (startMin >= 0 && endMin > startMin) {
    return { startTime, endTime };
  }
  const safeStartMin = startMin >= 0 ? startMin : 9 * 60;
  if (safeStartMin >= 23 * 60 + 50) {
    return { startTime: "22:00", endTime: "23:55" };
  }
  const safeEndMin = Math.min(23 * 60 + 55, safeStartMin + 120);
  return {
    startTime: `${String(Math.floor(safeStartMin / 60)).padStart(2, "0")}:${String(
      safeStartMin % 60
    ).padStart(2, "0")}`,
    endTime: `${String(Math.floor(safeEndMin / 60)).padStart(2, "0")}:${String(
      safeEndMin % 60
    ).padStart(2, "0")}`,
  };
}

export function timeToMinutes(hhmm: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec((hhmm || "").trim());
  if (!m) return -1;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return -1;
  return h * 60 + min;
}

export function normalizeClockTo24h(raw: string, fallback = "09:00"): string {
  const s = (raw || "").trim().toUpperCase();
  const match = s.match(/^(\d{1,2})(?:[:.](\d{2}))?(?::\d{2})?\s*(AM|PM)?$/);
  if (!match) return fallback;
  let h = Number(match[1]);
  const min = Number(match[2] ?? "0");
  const meridiem = match[3];
  if (!Number.isFinite(h) || !Number.isFinite(min) || min < 0 || min > 59) return fallback;
  if (meridiem) {
    if (h < 1 || h > 12) return fallback;
    if (meridiem === "PM" && h < 12) h += 12;
    if (meridiem === "AM" && h === 12) h = 0;
  } else if (h < 0 || h > 23) {
    return fallback;
  }
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

const MONTH_MAP: Record<string, number> = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

function formatValidatedDate(year: number, month: number, day: number): string | null {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  if (year < 2000 || year > 2099 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function isValidIsoDate(iso: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((iso || "").trim());
  if (!m) return false;
  return formatValidatedDate(Number(m[1]), Number(m[2]), Number(m[3])) !== null;
}

const DATE_TOKEN_PATTERNS: RegExp[] = [
  /\b(20\d{2})[./-](\d{1,2})[./-](\d{1,2})\b/,
  /\b(\d{1,2})[./-](\d{1,2})[./-](20\d{2}|\d{2})\b/,
  /\b(\d{1,2})(?:st|nd|rd|th)?[\s./-]+([A-Za-z]{3,9}),?[\s./-]+(20\d{2}|\d{2})\b/i,
  /\b([A-Za-z]{3,9})[\s./-]+(\d{1,2})(?:st|nd|rd|th)?,?\s+(20\d{2}|\d{2})\b/i,
];

function extractDateMatch(raw: string): { iso: string; matchedText: string } | null {
  const trimmed = (raw || "").trim();
  // YYYY-MM-DD, YYYY/MM/DD, YYYY.MM.DD
  const iso = trimmed.match(DATE_TOKEN_PATTERNS[0]);
  if (iso) {
    const formatted = formatValidatedDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
    if (formatted) return { iso: formatted, matchedText: iso[0] };
  }
  // DD.MM.YYYY, DD/MM/YYYY, DD-MM-YYYY (including 2-digit year variants)
  const dmy = trimmed.match(DATE_TOKEN_PATTERNS[1]);
  if (dmy) {
    const year = dmy[3].length === 2 ? 2000 + Number(dmy[3]) : Number(dmy[3]);
    const formatted = formatValidatedDate(year, Number(dmy[2]), Number(dmy[1]));
    if (formatted) return { iso: formatted, matchedText: dmy[0] };
  }
  // 18 Dec 2026, 18-Dec-2026, 18th Dec 2026
  const named1 = trimmed.match(DATE_TOKEN_PATTERNS[2]);
  if (named1) {
    const m = MONTH_MAP[named1[2].toLowerCase()];
    const year = named1[3].length === 2 ? 2000 + Number(named1[3]) : Number(named1[3]);
    if (m) {
      const formatted = formatValidatedDate(year, m, Number(named1[1]));
      if (formatted) return { iso: formatted, matchedText: named1[0] };
    }
  }
  // Dec 18, 2026 or Dec 18th 2026
  const named2 = trimmed.match(DATE_TOKEN_PATTERNS[3]);
  if (named2) {
    const m = MONTH_MAP[named2[1].toLowerCase()];
    const year = named2[3].length === 2 ? 2000 + Number(named2[3]) : Number(named2[3]);
    if (m) {
      const formatted = formatValidatedDate(year, m, Number(named2[2]));
      if (formatted) return { iso: formatted, matchedText: named2[0] };
    }
  }
  return null;
}

export function normalizeDateToIso(raw: string): string | null {
  return extractDateMatch(raw)?.iso ?? null;
}

export function detectExamConflicts(exams: ExamItem[]): {
  overlaps: ExamOverlapConflict[];
  sameDayClusters: SameDayCluster[];
} {
  const byDate = new Map<string, ExamItem[]>();
  for (const ex of exams) {
    if (!ex.date) continue;
    const list = byDate.get(ex.date) ?? [];
    list.push(ex);
    byDate.set(ex.date, list);
  }

  const overlaps: ExamOverlapConflict[] = [];
  const sameDayClusters: SameDayCluster[] = [];

  for (const [date, list] of byDate.entries()) {
    if (list.length < 2) continue;
    const sorted = [...list].sort(
      (a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime)
    );
    sameDayClusters.push({ date, exams: sorted });

    for (let i = 0; i < sorted.length; i++) {
      for (let j = i + 1; j < sorted.length; j++) {
        const a = sorted[i];
        const b = sorted[j];
        const aStart = timeToMinutes(a.startTime);
        const aEnd = timeToMinutes(a.endTime);
        const bStart = timeToMinutes(b.startTime);
        const bEnd = timeToMinutes(b.endTime);
        if (aStart >= 0 && aEnd > aStart && bStart >= 0 && bEnd > bStart) {
          if (aStart < bEnd && bStart < aEnd) {
            overlaps.push({ date, examA: a, examB: b });
          }
        }
      }
    }
  }

  return { overlaps, sameDayClusters };
}

const NON_COURSE_CODE_PREFIX_RE =
  /^(?:SEU|ROOM|HALL|LAB|SLOT|SEAT|JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|SEPT|OCT|NOV|DEC|JANUARY|FEBRUARY|MARCH|APRIL|JUNE|JULY|AUGUST|SEPTEMBER|OCTOBER|NOVEMBER|DECEMBER)\d/i;

function extractCourseCodeMatch(line: string): RegExpExecArray | null {
  const re = /\b([A-Z]{2,6}\s?\d{2,4}[A-Z]?(?:\.\d+[A-Z]?)?)\b/gi;
  let fallback: RegExpExecArray | null = null;
  let match: RegExpExecArray | null;
  while ((match = re.exec(line)) !== null) {
    const compact = match[1].replace(/\s+/g, "");
    if (!NON_COURSE_CODE_PREFIX_RE.test(compact)) return match;
    if (!fallback) fallback = match;
  }
  return fallback;
}

function parseSingleExamLine(
  line: string,
  defaultExamType: ExamType
): Omit<ExamItem, "id"> | null {
  const dateFound = extractDateMatch(line);
  if (!dateFound) return null;
  const lineWithoutDate = line.replace(dateFound.matchedText, " | ");
  const codeMatch = extractCourseCodeMatch(lineWithoutDate);
  if (!codeMatch) return null;

  // Detect explicit time range first (propagating trailing AM/PM on ranges like "2:00 - 4:00 PM")
  let startTime = "09:00";
  let endTime = "11:00";
  let strippedLine = lineWithoutDate.replace(codeMatch[0], " | ");

  // Extract optional UMS exam slot token (e.g., "Slot-15", "Slot 21") into notes
  let slotNote = "";
  const slotMatch = strippedLine.match(/\b(Slot\s*[-#:]?\s*\d+[A-Z]?)\b/i);
  if (slotMatch) {
    slotNote = slotMatch[1].replace(/\s+/g, " ").trim();
    strippedLine = strippedLine.replace(slotMatch[0], " | ");
  }

  // Extract optional explicit seat token (e.g., "Seat: B-14")
  let seatNumber = "";
  const seatMatch = strippedLine.match(/\bseat\s*(?:no\.?|#|:)?\s*([A-Z]?-?\d+[A-Z]?)\b/i);
  if (seatMatch) {
    seatNumber = seatMatch[1].trim();
    strippedLine = strippedLine.replace(seatMatch[0], " | ");
  }

  // Extract optional UMS faculty column formatted as "[GMRN] Gazi Maliha Raisa Noor"
  let faculty = "TBA";
  const facultyMatch = strippedLine.match(
    /\[([A-Z0-9]{2,8})\](?:\s+([^|\t]+?))?(?=\s{2,}|\t|\||$)/
  );
  if (facultyMatch) {
    const initials = facultyMatch[1].trim();
    let fullName = (facultyMatch[2] || "").trim();
    let matchedFacultyText = facultyMatch[0];
    // Preserve trailing room token if single-space separated after faculty name
    const trailingRoom = fullName.match(/\s+((?:Room\s*:?\s*[A-Z0-9-]+|SEU\s*\d+[A-Z]?))$/i);
    if (trailingRoom) {
      fullName = fullName.slice(0, trailingRoom.index).trim();
      matchedFacultyText = matchedFacultyText.slice(0, matchedFacultyText.length - trailingRoom[1].length);
    }
    faculty = fullName ? `[${initials}] ${fullName}` : initials;
    strippedLine = strippedLine.replace(matchedFacultyText, " | ");
  }

  const rangeMatch = strippedLine.match(
    /\b(\d{1,2}:\d{2})(?::\d{2})?\s*(AM|PM)?\s*(?:-|–|—|~|to)\s*(\d{1,2}:\d{2})(?::\d{2})?\s*(AM|PM)?\b/i
  );
  if (rangeMatch) {
    const endMer = (rangeMatch[4] || rangeMatch[2] || "").toUpperCase();
    let startMer = (rangeMatch[2] || "").toUpperCase();
    if (!startMer && endMer) {
      const startHour = Number(rangeMatch[1].split(":")[0]);
      const endHour = Number(rangeMatch[3].split(":")[0]);
      // Cross-meridiem morning-to-afternoon slots like "11:00 - 1:00 PM" or "10:30 - 12:30 PM"
      if (
        endMer === "PM" &&
        startHour >= 7 &&
        startHour <= 11 &&
        (endHour === 12 || endHour < startHour)
      ) {
        startMer = "AM";
      } else {
        startMer = endMer;
      }
    }
    startTime = normalizeClockTo24h(`${rangeMatch[1]} ${startMer}`.trim(), "09:00");
    endTime = normalizeClockTo24h(`${rangeMatch[3]} ${endMer}`.trim(), "11:00");
    strippedLine = strippedLine.replace(rangeMatch[0], " | ");
  } else {
    const timeMatches = [
      ...strippedLine.matchAll(/\b(\d{1,2}:\d{2})(?::\d{2})?(?:\s*(AM|PM))?\b/gi),
    ];
    if (timeMatches[0]) {
      startTime = normalizeClockTo24h(
        `${timeMatches[0][1]} ${timeMatches[0][2] || ""}`.trim(),
        "09:00"
      );
      strippedLine = strippedLine.replace(timeMatches[0][0], " | ");
    }
    if (timeMatches[1]) {
      endTime = normalizeClockTo24h(
        `${timeMatches[1][1]} ${timeMatches[1][2] || ""}`.trim(),
        "11:00"
      );
      strippedLine = strippedLine.replace(timeMatches[1][0], " | ");
    }
  }

  const parts = strippedLine
    .split(/[|\t,]+|\s{2,}/)
    .map((p) => p.trim())
    .filter(
      (p) =>
        p.length > 0 &&
        !/^(midterm|final|lab exam|quiz|sun|mon|tue|wed|thu|fri|sat|sunday|monday|tuesday|wednesday|thursday|friday|saturday)$/i.test(
          p
        ) &&
        !/^[-–—:]+$/.test(p)
    );

  // Strip section suffix (e.g. "CSE359.1" -> "CSE359") — digits after '.' are section numbers
  const courseCode = normalizeCourseRoot(codeMatch[1]);

  const isRoomCandidate = (p: string): boolean => {
    if (/^20\d{2}$/.test(p)) return false; // Never treat standalone year as room
    if (/\b(?:room|seu\s*\d+|hall|gallery|auditorium)\b/i.test(p)) return true;
    if (/\blab\s*[-#:]?\s*[a-z]?\d{2,4}\b/i.test(p)) return true;
    if (/^[a-z]{0,4}\d{3,4}[a-z]?$/i.test(p)) return true;
    return false;
  };

  const roomPart = parts.find(isRoomCandidate);
  const titlePart = parts.find((p) => p !== roomPart && p.length > 2);

  const lowerLine = line.toLowerCase();
  const isLabRoom = Boolean(roomPart && /^lab\s*[-#:]?\s*[a-z]?\d/i.test(roomPart));
  const examType: ExamType =
    /\blab\s*(?:exam|final|mid|test)\b/i.test(lowerLine) || isLabRoom
      ? "Lab Exam"
      : lowerLine.includes("midterm") || /\bmid\b/.test(lowerLine)
        ? "Midterm"
        : /\bquiz\b/.test(lowerLine)
          ? "Quiz"
          : defaultExamType;

  const validatedRange = ensureValidExamTimeRange(startTime, endTime);
  startTime = validatedRange.startTime;
  endTime = validatedRange.endTime;

  return {
    courseCode,
    courseTitle: titlePart || courseCode,
    examType,
    date: dateFound.iso,
    startTime,
    endTime,
    room: roomPart ? roomPart.replace(/^room\s*:?\s*/i, "").trim() : "TBA",
    seatNumber,
    faculty,
    notes: slotNote,
  };
}

export function parseBulkExamText(
  text: string,
  defaultExamType: ExamType = "Final"
): Array<Omit<ExamItem, "id">> {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const parsed: Array<Omit<ExamItem, "id">> = [];

  for (const line of lines) {
    const item = parseSingleExamLine(line, defaultExamType);
    if (item) parsed.push(item);
  }

  // Fallback for vertically wrapped UMS HTML table pastes (1 cell per line)
  if (parsed.length === 0 && lines.length >= 2) {
    const groups: string[][] = [];
    let current: string[] = [];
    let hasDate = false;
    let hasCode = false;

    for (const line of lines) {
      const startsNewSlot = /^Slot\s*[-#:]?\s*\d+/i.test(line);
      const lineHasDate = Boolean(extractDateMatch(line));
      const lineHasCode = Boolean(extractCourseCodeMatch(line));

      if (
        current.length > 0 &&
        (startsNewSlot ||
          (hasDate && hasCode && (lineHasDate || lineHasCode)))
      ) {
        groups.push(current);
        current = [];
        hasDate = false;
        hasCode = false;
      }

      current.push(line);
      if (lineHasDate) hasDate = true;
      if (lineHasCode) hasCode = true;
    }
    if (current.length > 0) groups.push(current);

    for (const group of groups) {
      const item = parseSingleExamLine(group.join("\t"), defaultExamType);
      if (item) parsed.push(item);
    }
  }

  return parsed;
}

export function buildExamIcs(exams: ExamItem[]): string {
  const escapeIcs = (s: string) =>
    (s || "")
      .replace(/\r/g, "")
      .replace(/\\/g, "\\\\")
      .replace(/;/g, "\\;")
      .replace(/,/g, "\\,")
      .replace(/\n/g, "\\n");

  const nowStamp = new Date()
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//SEU Companion//Exam Schedule//EN",
    "CALSCALE:GREGORIAN",
    "X-WR-TIMEZONE:Asia/Dhaka",
    "BEGIN:VTIMEZONE",
    "TZID:Asia/Dhaka",
    "BEGIN:STANDARD",
    "DTSTART:19700101T000000",
    "TZOFFSETFROM:+0600",
    "TZOFFSETTO:+0600",
    "TZNAME:+06",
    "END:STANDARD",
    "END:VTIMEZONE",
  ];

  for (const ex of exams) {
    if (!ex.date) continue;
    const dClean = ex.date.replace(/-/g, "");
    const safeRange = ensureValidExamTimeRange(
      normalizeClockTo24h(ex.startTime, "09:00"),
      normalizeClockTo24h(ex.endTime, "11:00")
    );
    const sClean = `${safeRange.startTime.replace(":", "")}00`;
    const eClean = `${safeRange.endTime.replace(":", "")}00`;
    const summary = `[${ex.examType}] ${ex.courseCode} — ${ex.courseTitle}`;
    const descParts = [
      `Course: ${ex.courseCode} (${ex.courseTitle})`,
      `Room: ${ex.room || "TBA"}`,
      ex.seatNumber ? `Seat: ${ex.seatNumber}` : "",
      ex.faculty && ex.faculty !== "TBA" ? `Faculty: ${ex.faculty}` : "",
      ex.notes ? `Notes: ${ex.notes}` : "",
    ].filter(Boolean);

    lines.push(
      "BEGIN:VEVENT",
      `UID:${ex.id}@seu-companion.vercel.app`,
      `DTSTAMP:${nowStamp}`,
      `DTSTART;TZID=Asia/Dhaka:${dClean}T${sClean}`,
      `DTEND;TZID=Asia/Dhaka:${dClean}T${eClean}`,
      `SUMMARY:${escapeIcs(summary)}`,
      `LOCATION:${escapeIcs(ex.room ? `SEU Room ${ex.room.replace(/^room\s+/i, "")}` : "Southeast University, Tejgaon")}`,
      `DESCRIPTION:${escapeIcs(descParts.join("\n"))}`,
      "BEGIN:VALARM",
      "TRIGGER:-PT1H",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escapeIcs(`Exam starts in 1 hour: ${ex.courseCode} @ Room ${ex.room}`)}`,
      "END:VALARM",
      "END:VEVENT"
    );
  }

  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}
