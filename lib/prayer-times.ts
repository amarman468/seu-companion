/**
 * Pure astronomical Prayer Times calculator for Southeast University Permanent Campus
 * (251/A & 252 Tejgaon I/A, Dhaka 1208 — 23.7639° N, 90.4067° E, UTC+6).
 *
 * Uses the standard Bangladesh calculation method:
 * - Karachi / Islamic Foundation Bangladesh twilight angles (Fajr 18°, Isha 18°)
 * - Hanafi Asr shadow ratio (factor = 2)
 * Zero external network calls or insecure redirects.
 */

export const SEU_CAMPUS_LAT = 23.7639;
export const SEU_CAMPUS_LNG = 90.4067;
export const DHAKA_TZ_HOURS = 6;

export type PrayerName = "Fajr" | "Sunrise" | "Dhuhr" | "Asr" | "Maghrib" | "Isha";

export interface PrayerTimeEntry {
  name: PrayerName;
  minutes: number; // minutes since 00:00 Dhaka time
  time24: string; // "HH:mm"
  time12: string; // "h:mm AM/PM"
  isObligatory: boolean;
}

export interface DailyPrayerSchedule {
  dateIso: string;
  entries: PrayerTimeEntry[];
  nextPrayer: {
    name: PrayerName;
    time12: string;
    minutesRemaining: number;
    countdownLabel: string;
    isTomorrow: boolean;
  };
}

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

function dSin(d: number): number {
  return Math.sin(d * DEG2RAD);
}
function dCos(d: number): number {
  return Math.cos(d * DEG2RAD);
}
function dTan(d: number): number {
  return Math.tan(d * DEG2RAD);
}
function dAsin(x: number): number {
  return Math.asin(Math.max(-1, Math.min(1, x))) * RAD2DEG;
}
function dAcos(x: number): number {
  return Math.acos(Math.max(-1, Math.min(1, x))) * RAD2DEG;
}
function dAtan2(y: number, x: number): number {
  return Math.atan2(y, x) * RAD2DEG;
}
function dAcot(x: number): number {
  return Math.atan(1 / x) * RAD2DEG;
}
function fixAngle(a: number): number {
  const r = a - 360 * Math.floor(a / 360);
  return r < 0 ? r + 360 : r;
}

function julianDate(year: number, month: number, day: number): number {
  let y = year;
  let m = month;
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  const a = Math.floor(y / 100);
  const b = 2 - a + Math.floor(a / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + b - 1524.5;
}

function sunPosition(jd: number): { decl: number; eqt: number } {
  const d = jd - 2451545.0;
  const g = fixAngle(357.529 + 0.98560028 * d);
  const q = fixAngle(280.459 + 0.98564736 * d);
  const l = fixAngle(q + 1.915 * dSin(g) + 0.02 * dSin(2 * g));
  const e = 23.439 - 0.00000036 * d;
  const ra = fixAngle(dAtan2(dCos(e) * dSin(l), dCos(l))) / 15;
  const decl = dAsin(dSin(e) * dSin(l));
  let eqt = q / 15 - ra;
  if (eqt > 12) eqt -= 24;
  if (eqt < -12) eqt += 24;
  return { decl, eqt };
}

function hourAngleForAltitude(lat: number, decl: number, altitudeDeg: number): number {
  const num = dSin(altitudeDeg) - dSin(lat) * dSin(decl);
  const den = dCos(lat) * dCos(decl);
  return dAcos(num / den) / 15;
}

function hoursToMinutes(h: number): number {
  const wrapped = ((h % 24) + 24) % 24;
  return Math.round(wrapped * 60) % 1440;
}

export function formatMinutes24(mins: number): string {
  const m = ((Math.round(mins) % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return `${String(h).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

export function formatMinutes12(mins: number): string {
  const m = ((Math.round(mins) % 1440) + 1440) % 1440;
  const h24 = Math.floor(m / 60);
  const rem = m % 60;
  const meridiem = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(rem).padStart(2, "0")} ${meridiem}`;
}

export function formatCountdownMinutes(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

/**
 * Calculates Dhaka / SEU Permanent Campus prayer times for any Date (defaults to current time).
 */
export function calculateDhakaPrayerTimes(now: Date = new Date()): DailyPrayerSchedule {
  // Shift to Asia/Dhaka (UTC+6, no DST)
  const dhakaMs = now.getTime() + DHAKA_TZ_HOURS * 3600_000;
  const dhaka = new Date(dhakaMs);
  const year = dhaka.getUTCFullYear();
  const month = dhaka.getUTCMonth() + 1;
  const day = dhaka.getUTCDate();
  const nowMinutes = dhaka.getUTCHours() * 60 + dhaka.getUTCMinutes();
  const dateIso = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

  // Julian date at Dhaka local noon (UTC 06:00)
  const jdNoon = julianDate(year, month, day) + (12 - DHAKA_TZ_HOURS) / 24;
  const { decl, eqt } = sunPosition(jdNoon);

  const solarNoon = 12 + DHAKA_TZ_HOURS - SEU_CAMPUS_LNG / 15 - eqt;
  const fajrDelta = hourAngleForAltitude(SEU_CAMPUS_LAT, decl, -18);
  const sunriseDelta = hourAngleForAltitude(SEU_CAMPUS_LAT, decl, -0.833);
  const asrAlt = dAcot(2 + Math.abs(dTan(SEU_CAMPUS_LAT - decl))); // Hanafi shadow factor = 2
  const asrDelta = hourAngleForAltitude(SEU_CAMPUS_LAT, decl, asrAlt);
  const ishaDelta = hourAngleForAltitude(SEU_CAMPUS_LAT, decl, -18);

  // Small Islamic Foundation Bangladesh safety offsets (+1 min Dhuhr, +2 min Maghrib)
  const rawList: Array<{ name: PrayerName; minutes: number; isObligatory: boolean }> = [
    { name: "Fajr", minutes: hoursToMinutes(solarNoon - fajrDelta), isObligatory: true },
    { name: "Sunrise", minutes: hoursToMinutes(solarNoon - sunriseDelta), isObligatory: false },
    { name: "Dhuhr", minutes: hoursToMinutes(solarNoon + 1 / 60), isObligatory: true },
    { name: "Asr", minutes: hoursToMinutes(solarNoon + asrDelta), isObligatory: true },
    { name: "Maghrib", minutes: hoursToMinutes(solarNoon + sunriseDelta + 2 / 60), isObligatory: true },
    { name: "Isha", minutes: hoursToMinutes(solarNoon + ishaDelta), isObligatory: true },
  ];

  const entries: PrayerTimeEntry[] = rawList.map((item) => ({
    ...item,
    time24: formatMinutes24(item.minutes),
    time12: formatMinutes12(item.minutes),
  }));

  const obligatory = entries.filter((e) => e.isObligatory);
  const upcoming = obligatory.find((e) => e.minutes > nowMinutes);

  if (upcoming) {
    const diff = upcoming.minutes - nowMinutes;
    return {
      dateIso,
      entries,
      nextPrayer: {
        name: upcoming.name,
        time12: upcoming.time12,
        minutesRemaining: diff,
        countdownLabel: formatCountdownMinutes(diff),
        isTomorrow: false,
      },
    };
  }

  // After Isha -> next Fajr tomorrow
  const fajr = obligatory[0];
  const diff = 1440 - nowMinutes + fajr.minutes;
  return {
    dateIso,
    entries,
    nextPrayer: {
      name: fajr.name,
      time12: fajr.time12,
      minutesRemaining: diff,
      countdownLabel: formatCountdownMinutes(diff),
      isTomorrow: true,
    },
  };
}
