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
  const cleaned = (code || "").toUpperCase().replace(/\s+/g, "");
  const match = cleaned.match(/^([A-Z]{2,5}\d{3,4}[A-Z]?)/);
  return match ? match[1] : cleaned;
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
  const match = s.match(/(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?/);
  if (!match) return fallback;
  let h = Number(match[1]);
  const min = Number(match[2] ?? "0");
  const meridiem = match[3];
  if (!Number.isFinite(h) || !Number.isFinite(min) || min < 0 || min > 59) return fallback;
  if (meridiem === "PM" && h < 12) h += 12;
  if (meridiem === "AM" && h === 12) h = 0;
  if (h < 0 || h > 23) return fallback;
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

export function normalizeDateToIso(raw: string): string | null {
  const trimmed = (raw || "").trim();
  // YYYY-MM-DD
  const iso = trimmed.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/);
  if (iso) {
    const [, y, m, d] = iso;
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = trimmed.match(/\b(\d{1,2})[/-](\d{1,2})[/-](20\d{2})\b/);
  if (dmy) {
    const [, d, m, y] = dmy;
    if (Number(m) >= 1 && Number(m) <= 12 && Number(d) >= 1 && Number(d) <= 31) {
      return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
    }
  }
  // 18 Dec 2026 or Dec 18, 2026
  const named1 = trimmed.match(/\b(\d{1,2})\s+([A-Za-z]{3,9}),?\s+(20\d{2})\b/);
  if (named1) {
    const m = MONTH_MAP[named1[2].toLowerCase()];
    if (m) return `${named1[3]}-${String(m).padStart(2, "0")}-${named1[1].padStart(2, "0")}`;
  }
  const named2 = trimmed.match(/\b([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(20\d{2})\b/);
  if (named2) {
    const m = MONTH_MAP[named2[1].toLowerCase()];
    if (m) return `${named2[3]}-${String(m).padStart(2, "0")}-${named2[2].padStart(2, "0")}`;
  }
  return null;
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
    const sorted = [...list].sort((a, b) => a.startTime.localeCompare(b.startTime));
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
    const codeMatch = line.match(/\b([A-Z]{2,5}\s?\d{3,4}[A-Z]?(?:\.\d+)?)\b/i);
    const isoDate = normalizeDateToIso(line);
    if (!codeMatch || !isoDate) continue;

    const timeMatches = [...line.matchAll(/\b(\d{1,2}:\d{2}(?:\s*(?:AM|PM))?)\b/gi)].map((m) =>
      normalizeClockTo24h(m[1])
    );
    const parts = line
      .split(/[|\t,]+/)
      .map((p) => p.trim())
      .filter(Boolean);

    const courseCode = codeMatch[1].replace(/\s+/g, "").toUpperCase();
    const roomPart = parts.find(
      (p) =>
        /room|seu\d+|lab|hall|\b[a-z]?\d{3,4}\b/i.test(p) &&
        !p.toUpperCase().includes(courseCode) &&
        !normalizeDateToIso(p)
    );
    const titlePart = parts.find(
      (p) =>
        p.length > 4 &&
        !p.toUpperCase().includes(courseCode) &&
        !normalizeDateToIso(p) &&
        !/^\d{1,2}:\d{2}/.test(p) &&
        p !== roomPart
    );

    const lowerLine = line.toLowerCase();
    const examType: ExamType = lowerLine.includes("midterm") || lowerLine.includes("mid ")
      ? "Midterm"
      : lowerLine.includes("lab")
        ? "Lab Exam"
        : lowerLine.includes("quiz")
          ? "Quiz"
          : defaultExamType;

    const startTime = timeMatches[0] || "09:00";
    let endTime = timeMatches[1] || "11:00";
    if (timeToMinutes(endTime) <= timeToMinutes(startTime)) {
      const endMin = Math.min(23 * 60 + 55, timeToMinutes(startTime) + 120);
      endTime = `${String(Math.floor(endMin / 60)).padStart(2, "0")}:${String(endMin % 60).padStart(2, "0")}`;
    }

    parsed.push({
      courseCode,
      courseTitle: titlePart || courseCode,
      examType,
      date: isoDate,
      startTime,
      endTime,
      room: roomPart ? roomPart.replace(/^room\s*:?\s*/i, "").trim() : "TBA",
      seatNumber: "",
      faculty: "TBA",
      notes: "",
    });
  }

  return parsed;
}

export function buildExamIcs(exams: ExamItem[]): string {
  const escapeIcs = (s: string) =>
    (s || "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//SEU Companion//Exam Schedule//EN",
    "CALSCALE:GREGORIAN",
    "X-WR-TIMEZONE:Asia/Dhaka",
  ];

  for (const ex of exams) {
    if (!ex.date) continue;
    const dClean = ex.date.replace(/-/g, "");
    const sClean = `${ex.startTime.replace(":", "")}00`;
    const eClean = `${ex.endTime.replace(":", "")}00`;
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
      `DTSTART;TZID=Asia/Dhaka:${dClean}T${sClean}`,
      `DTEND;TZID=Asia/Dhaka:${dClean}T${eClean}`,
      `SUMMARY:${escapeIcs(summary)}`,
      `LOCATION:${escapeIcs(ex.room ? `SEU Room ${ex.room}` : "Southeast University, Tejgaon")}`,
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
