import { describe, expect, it } from "vitest";
import {
  BANGLADESH_HACKATHONS,
  splitHackathonsByDate,
  type HackathonEvent,
} from "@/lib/hackathons-data";

describe("Bangladesh Hackathon Tracker helpers", () => {
  it("contains well-formed curated hackathon entries with unique IDs and https links", () => {
    const ids = new Set<string>();
    expect(BANGLADESH_HACKATHONS.length).toBeGreaterThanOrEqual(6);
    for (const ev of BANGLADESH_HACKATHONS) {
      expect(ids.has(ev.id)).toBe(false);
      ids.add(ev.id);
      expect(ev.dateStart).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      if (ev.dateEnd) {
        expect(ev.dateEnd).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(ev.dateEnd >= ev.dateStart).toBe(true);
      }
      if (ev.registrationUrl) {
        expect(ev.registrationUrl.startsWith("https://")).toBe(true);
      }
    }
  });

  it("splits upcoming and past events using multi-day dateEnd cutoff and sorts cleanly", () => {
    const sample: HackathonEvent[] = [
      {
        id: "past-old",
        title: "Old Contest",
        organizer: "Org A",
        dateStart: "2026-08-01",
        venue: "Dhaka",
        mode: "In-Person",
        category: "Hackathon",
        registrationUrl: "https://example.com/1",
        summary: "Old",
        tags: [],
      },
      {
        id: "past-recent",
        title: "Recent Past",
        organizer: "Org B",
        dateStart: "2026-11-10",
        venue: "Dhaka",
        mode: "Online",
        category: "CTF / Cyber",
        registrationUrl: "https://example.com/2",
        summary: "Recent",
        tags: [],
      },
      {
        id: "ongoing-multiday",
        title: "Ongoing Multi-day",
        organizer: "Org C",
        dateStart: "2026-12-15",
        dateEnd: "2026-12-17",
        venue: "Dhaka",
        mode: "Hybrid",
        category: "AI / ML",
        registrationUrl: "https://example.com/3",
        summary: "Ongoing",
        tags: [],
      },
      {
        id: "future-later",
        title: "Future Later",
        organizer: "Org D",
        dateStart: "2027-02-01",
        venue: "Dhaka",
        mode: "In-Person",
        category: "ICPC / CP",
        registrationUrl: "https://example.com/4",
        summary: "Later",
        tags: [],
      },
    ];

    const { upcoming, past } = splitHackathonsByDate(sample, "2026-12-16");
    // Multi-day event ending Dec 17 stays in upcoming on Dec 16; sorted soonest-first
    expect(upcoming.map((e) => e.id)).toEqual(["ongoing-multiday", "future-later"]);
    // Past events sorted most-recent-first
    expect(past.map((e) => e.id)).toEqual(["past-recent", "past-old"]);

    // Once today passes Dec 17, the multi-day event moves to past
    const afterEnd = splitHackathonsByDate(sample, "2026-12-18");
    expect(afterEnd.upcoming.map((e) => e.id)).toEqual(["future-later"]);
    expect(afterEnd.past[0].id).toBe("ongoing-multiday");
  });
});
