import { describe, it, expect } from "vitest";
import {
  timeToMinutes,
  checkSlotsConflict,
  checkSectionsConflict,
  parseSEUData,
  generateAllConflictFreeRoutines,
  ParsedCourse,
  ParsedSection,
  ParsedSlot,
} from "@/lib/routine-parser";

describe("Routine Parser Utilities", () => {
  it("converts HH:MM strings to minutes correctly", () => {
    expect(timeToMinutes("08:30")).toBe(510);
    expect(timeToMinutes("09:00")).toBe(540);
    expect(timeToMinutes("17:45")).toBe(1065);
    expect(timeToMinutes("00:00")).toBe(0);
  });

  it("detects slot conflicts on overlapping days and times", () => {
    const slotA: ParsedSlot = {
      day: "SUN",
      startTime: "09:00",
      endTime: "10:30",
      startMin: 540,
      endMin: 630,
      room: "301",
    };
    const slotB: ParsedSlot = {
      day: "SUN",
      startTime: "10:00",
      endTime: "11:30",
      startMin: 600,
      endMin: 690,
      room: "302",
    };
    const slotC: ParsedSlot = {
      day: "MON",
      startTime: "09:00",
      endTime: "10:30",
      startMin: 540,
      endMin: 630,
      room: "301",
    };
    const slotD: ParsedSlot = {
      day: "SUN",
      startTime: "10:30",
      endTime: "12:00",
      startMin: 630,
      endMin: 720,
      room: "303",
    };

    expect(checkSlotsConflict(slotA, slotB)).toBe(true);
    expect(checkSlotsConflict(slotA, slotC)).toBe(false); // Different day
    expect(checkSlotsConflict(slotA, slotD)).toBe(false); // Back to back, not overlapping
  });

  it("detects section conflicts between sections with multiple slots", () => {
    const sec1: ParsedSection = {
      id: "sec1",
      courseCode: "CSE 101",
      section: "1",
      facultyInitials: "TA",
      facultyName: "Dr. Tanvir",
      slots: [
        { day: "SUN", startTime: "09:00", endTime: "10:30", startMin: 540, endMin: 630, room: "301" },
      ],
    };

    const sec2: ParsedSection = {
      id: "sec2",
      courseCode: "CSE 102",
      section: "1",
      facultyInitials: "MRI",
      facultyName: "Dr. Rashed",
      slots: [
        { day: "SUN", startTime: "09:30", endTime: "11:00", startMin: 570, endMin: 660, room: "302" },
      ],
    };

    const sec3: ParsedSection = {
      id: "sec3",
      courseCode: "CSE 103",
      section: "1",
      facultyInitials: "SFN",
      facultyName: "Dr. Farhana",
      slots: [
        { day: "MON", startTime: "09:00", endTime: "10:30", startMin: 540, endMin: 630, room: "301" },
      ],
    };

    expect(checkSectionsConflict(sec1, sec2).conflict).toBe(true);
    expect(checkSectionsConflict(sec1, sec3).conflict).toBe(false);
  });

  it("parses SEU portal routine text format into structured courses and sections", () => {
    const rawText = "CSE101.1 [TA] Dr. Tanvir SUN # 09:00 ~ 10:30 @ 301 TUE # 09:00 ~ 10:30 @ 301";
    const parsed = parseSEUData(rawText);

    expect(parsed.length).toBe(1);
    expect(parsed[0].courseCode).toBe("CSE101");
    expect(parsed[0].sections.length).toBe(1);
    expect(parsed[0].sections[0].section).toBe("1");
    expect(parsed[0].sections[0].slots.length).toBe(2);
    expect(parsed[0].sections[0].slots[0].day).toBe("SUN");
    expect(parsed[0].sections[0].slots[0].startMin).toBe(540);
  });

  it("backtracking solver respects user section locks (isLocked)", () => {
    const courses: ParsedCourse[] = [
      {
        courseCode: "CSE 101",
        sections: [
          {
            id: "s1",
            courseCode: "CSE 101",
            section: "1",
            facultyInitials: "FA",
            facultyName: "Fac A",
            isLocked: true, // User locked section 1
            slots: [
              { day: "SUN", startTime: "09:00", endTime: "10:30", startMin: 540, endMin: 630, room: "301" },
            ],
          },
          {
            id: "s2",
            courseCode: "CSE 101",
            section: "2",
            facultyInitials: "FB",
            facultyName: "Fac B",
            slots: [
              { day: "MON", startTime: "09:00", endTime: "10:30", startMin: 540, endMin: 630, room: "301" },
            ],
          },
        ],
      },
      {
        courseCode: "CSE 102",
        sections: [
          {
            id: "s3",
            courseCode: "CSE 102",
            section: "1",
            facultyInitials: "FC",
            facultyName: "Fac C",
            slots: [
              { day: "SUN", startTime: "11:00", endTime: "12:30", startMin: 660, endMin: 750, room: "302" },
            ],
          },
        ],
      },
    ];

    const routines = generateAllConflictFreeRoutines(courses);
    expect(routines.length).toBe(1);
    // Because section 1 was locked, section 2 should NEVER appear in the generated schedule
    expect(routines[0].some((s) => s.id === "s1")).toBe(true);
    expect(routines[0].some((s) => s.id === "s2")).toBe(false);
  });

  it("parses Friday (FRI) graduate slots and caps combinatorial solver results", () => {
    const raw = "MBA501.1 [OAT] Dr. Oli Ahad Thakur FRI # 15:00 ~ 18:00 @ SEU502";
    const parsed = parseSEUData(raw);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].sections[0].slots[0].day).toBe("FRI");

    // 3 courses x 4 non-conflicting sections = 64 combinations, capped at maxResults=5
    const synthetic: ParsedCourse[] = [0, 1, 2].map((ci) => ({
      courseCode: `CSE${100 + ci}`,
      sections: [0, 1, 2, 3].map((si) => ({
        id: `c${ci}_s${si}`,
        courseCode: `CSE${100 + ci}`,
        section: `${si + 1}`,
        facultyInitials: "FA",
        facultyName: "Faculty",
        slots: [
          {
            day: ["SUN", "MON", "TUE"][ci],
            startTime: `0${8 + si}:00`,
            endTime: `0${8 + si}:50`,
            startMin: (8 + si) * 60,
            endMin: (8 + si) * 60 + 50,
            room: "301",
          },
        ],
      })),
    }));

    const capped = generateAllConflictFreeRoutines(synthetic, 5);
    expect(capped).toHaveLength(5);
  });

  it("parses multi-line UMS advising tables with titles, credits, seats, 12h times, day aliases, and TBA faculty", () => {
    const umsTable = `Code
Title
Credits
Faculty
Available
Day # Time # Room
Advising Type
Note
CSE261.1
Numerical Methods
3
[FUZ] Farhad Uz Zaman
8
SUNDAY # 08:30 ~ 09:50 @ SEU333
TUESDAY # 08:30 ~ 09:50 @ SEU333
REGULAR
Preregistered Course.
CSE346.2
Algorithm Lab
1.5
TBA
0
THURS # 1.30 to 3.30 @ SEU804
REGULAR`;

    const parsed = parseSEUData(umsTable);
    expect(parsed).toHaveLength(2);

    const cse261 = parsed.find((c) => c.courseCode === "CSE261")!;
    expect(cse261.title).toBe("Numerical Methods");
    expect(cse261.credits).toBe(3);
    expect(cse261.sections).toHaveLength(1);
    expect(cse261.sections[0].facultyInitials).toBe("FUZ");
    expect(cse261.sections[0].facultyName).toBe("Farhad Uz Zaman");
    expect(cse261.sections[0].availableSeats).toBe(8);
    expect(cse261.sections[0].advisingType).toBe("REGULAR");
    expect(cse261.sections[0].slots.map((s) => s.day)).toEqual(["SUN", "TUE"]);

    const cse346 = parsed.find((c) => c.courseCode === "CSE346")!;
    expect(cse346.credits).toBe(1.5);
    expect(cse346.sections[0].facultyInitials).toBe("TBA");
    expect(cse346.sections[0].facultyName).toBe("To Be Announced");
    expect(cse346.sections[0].slots[0].day).toBe("THU");
    expect(cse346.sections[0].slots[0].startTime).toBe("13:30");
    expect(cse346.sections[0].slots[0].endTime).toBe("15:30");
  });

  it("parses tab-separated UMS rows and merges mixed compact + table inputs without duplicates", () => {
    const mixed = [
      "Code\tTitle\tCredits\tFaculty\tAvailable\tDay # Time # Room",
      "CSE101.1\tIntro to CS\t3\t[TA] Dr. Tanvir\t12\tSUN # 09:00 ~ 10:30 @ 301",
      "CSE101.1 [TA] Dr. Tanvir SUN # 09:00 ~ 10:30 @ 301",
      "CSE102.2 [MR] Dr. Rashed MON # 11:30 ~ 12:50 @ 405",
    ].join("\n");

    const parsed = parseSEUData(mixed);
    expect(parsed).toHaveLength(2);
    const cse101 = parsed.find((c) => c.courseCode === "CSE101")!;
    expect(cse101.sections).toHaveLength(1);
    expect(cse101.sections[0].id).toBe("CSE101.1");
  });
});
