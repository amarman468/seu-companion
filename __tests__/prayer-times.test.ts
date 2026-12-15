import { describe, expect, it } from "vitest";
import {
  calculateDhakaPrayerTimes,
  formatCountdownMinutes,
  formatMinutes12,
  formatMinutes24,
} from "@/lib/prayer-times";

describe("Dhaka / SEU Campus prayer times calculator", () => {
  it("computes strictly increasing prayer times for Dhaka winter", () => {
    // 2026-12-16 10:00 AM Dhaka (04:00 UTC)
    const schedule = calculateDhakaPrayerTimes(new Date("2026-12-16T04:00:00Z"));
    expect(schedule.dateIso).toBe("2026-12-16");
    expect(schedule.entries.map((e) => e.name)).toEqual([
      "Fajr",
      "Sunrise",
      "Dhuhr",
      "Asr",
      "Maghrib",
      "Isha",
    ]);

    const mins = schedule.entries.map((e) => e.minutes);
    for (let i = 1; i < mins.length; i++) {
      expect(mins[i]).toBeGreaterThan(mins[i - 1]);
    }

    // Realistic Dhaka winter window checks
    const byName = Object.fromEntries(schedule.entries.map((e) => [e.name, e.minutes]));
    expect(byName.Fajr).toBeGreaterThanOrEqual(4 * 60 + 45);
    expect(byName.Fajr).toBeLessThanOrEqual(5 * 60 + 40);
    expect(byName.Dhuhr).toBeGreaterThanOrEqual(11 * 60 + 30);
    expect(byName.Dhuhr).toBeLessThanOrEqual(12 * 60 + 25);
    expect(byName.Maghrib).toBeGreaterThanOrEqual(17 * 60);
    expect(byName.Maghrib).toBeLessThanOrEqual(17 * 60 + 45);

    // At 10:00 AM Dhaka, next obligatory prayer is Dhuhr
    expect(schedule.nextPrayer.name).toBe("Dhuhr");
    expect(schedule.nextPrayer.isTomorrow).toBe(false);
    expect(schedule.nextPrayer.minutesRemaining).toBeGreaterThan(60);
  });

  it("computes strictly increasing prayer times for Dhaka summer (longer daylight)", () => {
    // 2026-06-21 15:00 Dhaka (09:00 UTC)
    const summer = calculateDhakaPrayerTimes(new Date("2026-06-21T09:00:00Z"));
    const winter = calculateDhakaPrayerTimes(new Date("2026-12-21T09:00:00Z"));

    const summerByName = Object.fromEntries(summer.entries.map((e) => [e.name, e.minutes]));
    const winterByName = Object.fromEntries(winter.entries.map((e) => [e.name, e.minutes]));

    // Summer Fajr is earlier and Maghrib is later than winter in Dhaka
    expect(summerByName.Fajr).toBeLessThan(winterByName.Fajr);
    expect(summerByName.Maghrib).toBeGreaterThan(winterByName.Maghrib);
    expect(summer.nextPrayer.name).toBe("Asr");
  });

  it("rolls over to tomorrow's Fajr after Isha", () => {
    // 2026-12-16 23:00 Dhaka (17:00 UTC)
    const lateNight = calculateDhakaPrayerTimes(new Date("2026-12-16T17:00:00Z"));
    expect(lateNight.nextPrayer.name).toBe("Fajr");
    expect(lateNight.nextPrayer.isTomorrow).toBe(true);
    expect(lateNight.nextPrayer.minutesRemaining).toBeGreaterThan(300);
    expect(lateNight.nextPrayer.minutesRemaining).toBeLessThan(480);
  });

  it("formats 24h, 12h, and countdown labels cleanly", () => {
    expect(formatMinutes24(0)).toBe("00:00");
    expect(formatMinutes24(13 * 60 + 5)).toBe("13:05");
    expect(formatMinutes12(0)).toBe("12:00 AM");
    expect(formatMinutes12(12 * 60 + 30)).toBe("12:30 PM");
    expect(formatMinutes12(17 * 60 + 18)).toBe("5:18 PM");
    expect(formatCountdownMinutes(45)).toBe("45m");
    expect(formatCountdownMinutes(120)).toBe("2h");
    expect(formatCountdownMinutes(135)).toBe("2h 15m");
  });
});
