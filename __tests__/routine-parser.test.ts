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
});
