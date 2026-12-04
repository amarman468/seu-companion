import { describe, it, expect } from "vitest";
import { ParsedCourse, ParsedSection } from "@/lib/routine-parser";
import {
  computeMetrics,
  DEFAULT_PREFERENCES,
  minutesToClock,
  PlannerPreferences,
  rankRoutines,
} from "@/lib/routine-ranking";

function makeSection(
  courseCode: string,
  section: string,
  facultyInitials: string,
  slots: Array<[string, number, number]>,
  credits = 3
): ParsedSection {
  return {
    id: `${courseCode}.${section}`,
    courseCode,
    section,
    facultyInitials,
    facultyName: `Faculty ${facultyInitials}`,
    credits,
    slots: slots.map(([day, startMin, endMin]) => ({
      day,
      startTime: minutesToClock(startMin),
      endTime: minutesToClock(endMin),
      startMin,
      endMin,
      room: "SEU101",
    })),
  };
}

const sampleCourses: ParsedCourse[] = [
  {
    courseCode: "CSE261",
    credits: 3,
    sections: [
      // Morning SUN/TUE 08:30-09:50
      makeSection("CSE261", "1", "FUZ", [
        ["SUN", 510, 590],
        ["TUE", 510, 590],
      ]),
      // Afternoon MON/WED 14:00-15:20
      makeSection("CSE261", "2", "NR", [
        ["MON", 840, 920],
        ["WED", 840, 920],
      ]),
    ],
  },
  {
    courseCode: "CSE383",
    credits: 3,
    sections: [
      // SUN/TUE 10:00-11:20 (10 min gap after CSE261.1 -> compact!)
      makeSection("CSE383", "1", "SM", [
        ["SUN", 600, 680],
        ["TUE", 600, 680],
      ]),
      // SUN/TUE 13:00-14:20 (190 min gap after CSE261.1 -> long gap!)
      makeSection("CSE383", "2", "AK", [
        ["SUN", 780, 860],
        ["TUE", 780, 860],
      ]),
      // THU 09:00-10:20 (adds an extra campus day)
      makeSection("CSE383", "3", "FA", [["THU", 540, 620]]),
    ],
  },
];

describe("Routine Ranking Utilities", () => {
  it("computes campus days, daily window, total/max gaps, and total credits", () => {
    const secA = sampleCourses[0].sections[0]; // SUN/TUE 08:30-09:50
    const secB = sampleCourses[1].sections[1]; // SUN/TUE 13:00-14:20 -> 190m gap each day
    const m = computeMetrics([secA, secB]);

    expect(m.activeDays).toEqual(["SUN", "TUE"]);
    expect(m.earliestStart).toBe(510);
    expect(m.latestEnd).toBe(860);
    expect(m.maxGapMinutes).toBe(190);
    expect(m.totalGapMinutes).toBe(380);
    expect(m.totalCredits).toBe(6);
  });

  it("ranks by smallest_gap, finish_early, and fewest_days correctly", () => {
    const smallestGap = rankRoutines(sampleCourses, {
      ...DEFAULT_PREFERENCES,
      sortMode: "smallest_gap",
    });
    expect(smallestGap.unsolvable).toBeNull();
    expect(smallestGap.routines.length).toBeGreaterThan(0);
    // Top routine has 0m gap (e.g. different days) or 20m gap, sorted non-decreasing
    for (let i = 1; i < smallestGap.routines.length; i++) {
      expect(smallestGap.routines[i].metrics.totalGapMinutes).toBeGreaterThanOrEqual(
        smallestGap.routines[i - 1].metrics.totalGapMinutes
      );
    }

    const finishEarly = rankRoutines(sampleCourses, {
      ...DEFAULT_PREFERENCES,
      sortMode: "finish_early",
    });
    expect(finishEarly.routines[0].metrics.latestEnd).toBe(620); // 10:20 (CSE261.1 + CSE383.3)

    const fewestDays = rankRoutines(sampleCourses, {
      ...DEFAULT_PREFERENCES,
      sortMode: "fewest_days",
    });
    expect(fewestDays.routines[0].metrics.activeDays.length).toBe(2);
  });

  it("filters by favourite faculty and falls back with a notice if favourites clash", () => {
    // Prefer FUZ + SM -> both fit cleanly on SUN/TUE
    const favPrefs: PlannerPreferences = {
      ...DEFAULT_PREFERENCES,
      favouriteFaculty: { CSE261: ["FUZ"], CSE383: ["SM"] },
    };
    const exactFav = rankRoutines(sampleCourses, favPrefs);
    expect(exactFav.notices).toHaveLength(0);
    expect(exactFav.routines).toHaveLength(1);
    expect(exactFav.routines[0].sections.map((s) => s.id).sort()).toEqual(["CSE261.1", "CSE383.1"]);

    // Conflicting favourites: create two courses whose favourite sections overlap
    const clashing: ParsedCourse[] = [
      {
        courseCode: "C1",
        sections: [
          makeSection("C1", "1", "FA", [["SUN", 540, 620]]),
          makeSection("C1", "2", "FB", [["MON", 540, 620]]),
        ],
      },
      {
        courseCode: "C2",
        sections: [makeSection("C2", "1", "FC", [["SUN", 550, 630]])],
      },
    ];
    const fallback = rankRoutines(clashing, {
      ...DEFAULT_PREFERENCES,
      favouriteFaculty: { C1: ["FA"], C2: ["FC"] },
    });
    expect(fallback.unsolvable).toBeNull();
    expect(fallback.routines).toHaveLength(1);
    expect(fallback.notices.some((n) => n.toLowerCase().includes("favourite faculty"))).toBe(true);
  });

  it("emits a closest-matches notice when time or gap preferences cannot be met strictly", () => {
    const afternoonOnly = rankRoutines(sampleCourses, {
      ...DEFAULT_PREFERENCES,
      timePreference: "afternoon",
      allowedDays: ["SUN", "TUE"], // CSE261 only has a Morning section on SUN/TUE
    });
    expect(afternoonOnly.unsolvable).toBeNull();
    expect(afternoonOnly.routines.length).toBeGreaterThan(0);
    expect(afternoonOnly.notices.some((n) => n.includes("Afternoon"))).toBe(true);
  });

  it("reports a clear unsolvable reason when a locked section is on an excluded day", () => {
    const res = rankRoutines(
      sampleCourses,
      { ...DEFAULT_PREFERENCES, allowedDays: ["MON", "WED"] },
      { lockedSectionIds: new Set(["CSE261.1"]) }
    );
    expect(res.routines).toHaveLength(0);
    expect(res.unsolvable).toContain("CSE261.1");
    expect(res.unsolvable).toContain("SUN");
  });
});
