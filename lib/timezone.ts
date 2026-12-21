/**
 * Southeast University operates in Dhaka, Bangladesh (Asia/Dhaka, UTC+6).
 * Always compute campus day-of-week and wall-clock time in Asia/Dhaka rather than
 * relying on the Node/serverless host timezone (which is UTC on Vercel/CI).
 */

const WEEKDAY_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export function formatDhakaDate(date: Date): string {
  return new Intl.DateTimeFormat("en-BD", { timeZone: "Asia/Dhaka", dateStyle: "medium" }).format(date);
}

export function formatDhakaTime(date: Date): string {
  return new Intl.DateTimeFormat("en-BD", {
    timeZone: "Asia/Dhaka",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h12",
  }).format(date);
}

export function getDhakaIsoDate(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

export function getDhakaYear(now: Date = new Date()): number {
  return Number.parseInt(getDhakaIsoDate(now).slice(0, 4), 10);
}

export function getCurrentSeuSemester(now: Date = new Date()): string {
  const iso = getDhakaIsoDate(now);
  const year = Number.parseInt(iso.slice(0, 4), 10) || 2026;
  const month = Number.parseInt(iso.slice(5, 7), 10) || 1;
  if (month <= 4) return `Spring ${year}`;
  if (month <= 8) return `Summer ${year}`;
  return `Fall ${year}`;
}

interface DhakaWallClock {
  dayOfWeek: number;
  hour: number;
  minute: number;
  timeStr: string;
}

export function getDhakaNow(now: Date = new Date()): DhakaWallClock {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Dhaka",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);

  const weekday = parts.find((p) => p.type === "weekday")?.value ?? "Sun";
  const hourStr = parts.find((p) => p.type === "hour")?.value ?? "00";
  const minuteStr = parts.find((p) => p.type === "minute")?.value ?? "00";

  const hour = Number.parseInt(hourStr, 10) % 24;
  const minute = Number.parseInt(minuteStr, 10);

  return {
    dayOfWeek: WEEKDAY_INDEX[weekday] ?? 0,
    hour,
    minute,
    timeStr: `${hour.toString().padStart(2, "0")}:${minute.toString().padStart(2, "0")}`,
  };
}
