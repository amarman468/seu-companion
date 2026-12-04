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

export interface DhakaWallClock {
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
