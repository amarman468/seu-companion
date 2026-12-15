import { describe, it, expect } from "vitest";
import {
  buildExamIcs,
  detectExamConflicts,
  normalizeClockTo24h,
  normalizeCourseRoot,
  normalizeDateToIso,
  parseBulkExamText,
  type ExamItem,
} from "@/lib/exam-utils";

const baseExam = (overrides: Partial<ExamItem>): ExamItem => ({
  id: "e1",
  courseCode: "CSE261.1",
  courseTitle: "Numerical Methods",
  examType: "Final",
  date: "2026-12-18",
  startTime: "09:00",
  endTime: "11:00",
  room: "SEU502",
  seatNumber: "B-14",
  faculty: "MMH",
  notes: "",
  ...overrides,
});

describe("exam-utils", () => {
  it("normalizes course roots by stripping section suffix and whitespace", () => {
    expect(normalizeCourseRoot("CSE 261.1")).toBe("CSE261");
    expect(normalizeCourseRoot("CSE359.1")).toBe("CSE359");
    expect(normalizeCourseRoot("cse261L.3")).toBe("CSE261L");
    expect(normalizeCourseRoot("MAT141")).toBe("MAT141");
  });

  it("normalizes 12-hour and 24-hour clock strings into HH:mm", () => {
    expect(normalizeClockTo24h("9:00 AM")).toBe("09:00");
    expect(normalizeClockTo24h("2:30 PM")).toBe("14:30");
    expect(normalizeClockTo24h("12:00 PM")).toBe("12:00");
    expect(normalizeClockTo24h("12:15 AM")).toBe("00:15");
    expect(normalizeClockTo24h("15:45")).toBe("15:45");
    expect(normalizeClockTo24h("invalid", "10:00")).toBe("10:00");
  });

  it("normalizes ISO, DD/MM/YYYY, and natural English dates to YYYY-MM-DD and rejects impossible calendar dates", () => {
    expect(normalizeDateToIso("2026-12-18")).toBe("2026-12-18");
    expect(normalizeDateToIso("14.12.2026")).toBe("2026-12-14");
    expect(normalizeDateToIso("14.12.26")).toBe("2026-12-14");
    expect(normalizeDateToIso("2026.12.14")).toBe("2026-12-14");
    expect(normalizeDateToIso("18/12/2026")).toBe("2026-12-18");
    expect(normalizeDateToIso("18/12/26")).toBe("2026-12-18");
    expect(normalizeDateToIso("18 Dec 2026")).toBe("2026-12-18");
    expect(normalizeDateToIso("18-Dec-2026")).toBe("2026-12-18");
    expect(normalizeDateToIso("18th Dec 2026")).toBe("2026-12-18");
    expect(normalizeDateToIso("Dec 18, 2026")).toBe("2026-12-18");
    expect(normalizeDateToIso("5 January 2027")).toBe("2027-01-05");
    expect(normalizeDateToIso("2026-02-31")).toBeNull();
    expect(normalizeDateToIso("31/04/2026")).toBeNull();
    expect(normalizeDateToIso("30 Feb 2026")).toBeNull();
    expect(normalizeDateToIso("no date here")).toBeNull();
  });

  it("detects overlapping exams and same-day clusters accurately", () => {
    const exams: ExamItem[] = [
      baseExam({ id: "a", courseCode: "CSE261", date: "2026-12-18", startTime: "09:00", endTime: "11:00" }),
      baseExam({ id: "b", courseCode: "CSE281", date: "2026-12-18", startTime: "10:30", endTime: "12:30" }),
      baseExam({ id: "c", courseCode: "EEE181", date: "2026-12-18", startTime: "14:00", endTime: "16:00" }),
      baseExam({ id: "d", courseCode: "ENG101", date: "2026-12-20", startTime: "09:00", endTime: "11:00" }),
    ];

    const { overlaps, sameDayClusters } = detectExamConflicts(exams);
    expect(overlaps).toHaveLength(1);
    expect(overlaps[0].examA.id).toBe("a");
    expect(overlaps[0].examB.id).toBe("b");
    expect(sameDayClusters).toHaveLength(1);
    expect(sameDayClusters[0].date).toBe("2026-12-18");
    expect(sameDayClusters[0].exams).toHaveLength(3);
  });

  it("treats back-to-back non-overlapping exams as same-day cluster without overlap", () => {
    const exams: ExamItem[] = [
      baseExam({ id: "a", startTime: "09:00", endTime: "11:00" }),
      baseExam({ id: "b", courseCode: "MAT141", startTime: "11:00", endTime: "13:00" }),
    ];
    const { overlaps, sameDayClusters } = detectExamConflicts(exams);
    expect(overlaps).toHaveLength(0);
    expect(sameDayClusters).toHaveLength(1);
  });

  it("parses multi-line bulk exam text with natural dates, 12h times, and exam types", () => {
    const raw = `
      CSE261.1 | Numerical Methods | 18 Dec 2026 | 09:00 AM - 11:00 AM | Room SEU502 | Midterm
      CSE281 | Algorithms | 20/12/2026 | 2:00 PM - 4:00 PM | Lab 402
    `;
    const parsed = parseBulkExamText(raw, "Final");
    expect(parsed).toHaveLength(2);
    expect(parsed[0]).toMatchObject({
      courseCode: "CSE261",
      examType: "Midterm",
      date: "2026-12-18",
      startTime: "09:00",
      endTime: "11:00",
      room: "SEU502",
    });
    expect(parsed[1]).toMatchObject({
      courseCode: "CSE281",
      examType: "Lab Exam",
      date: "2026-12-20",
      startTime: "14:00",
      endTime: "16:00",
    });
  });

  it("parses bulk text without misclassifying lab titles or years as rooms and propagates trailing AM/PM", () => {
    const raw = `
      CSE346.1, Algorithm Lab, Dec 18, 2026, 2:00 - 4:00 PM
      CSE261.2 | Numerical Methods | 19-Dec-2026 | 9:30 - 11:30 AM | Room 502
    `;
    const parsed = parseBulkExamText(raw, "Final");
    expect(parsed).toHaveLength(2);
    expect(parsed[0]).toMatchObject({
      courseCode: "CSE346",
      courseTitle: "Algorithm Lab",
      date: "2026-12-18",
      startTime: "14:00",
      endTime: "16:00",
      room: "TBA",
    });
    expect(parsed[1]).toMatchObject({
      courseCode: "CSE261",
      courseTitle: "Numerical Methods",
      date: "2026-12-19",
      startTime: "09:30",
      endTime: "11:30",
      room: "502",
    });
  });

  it("parses real SEU UMS exam routine rows with Slot-XX, DD.MM.YYYY dates, space-separated 24h times, and [INITIALS] faculty", () => {
    const raw = `
      Slot-15 14.12.2026   14:30  16:00   CSE443.2   Computer Graphics & Animation   [GMRN] Gazi Maliha Raisa Noor
      Slot-21 17.12.2026   14:30  16:00   ECO461.6   Introduction to Economics   [SKDA] Snigdha Krishna Das   SEU611
    `;
    const parsed = parseBulkExamText(raw, "Final");
    expect(parsed).toHaveLength(2);
    expect(parsed[0]).toMatchObject({
      courseCode: "CSE443",
      courseTitle: "Computer Graphics & Animation",
      examType: "Final",
      date: "2026-12-14",
      startTime: "14:30",
      endTime: "16:00",
      room: "TBA",
      faculty: "[GMRN] Gazi Maliha Raisa Noor",
      notes: "Slot-15",
    });
    expect(parsed[1]).toMatchObject({
      courseCode: "ECO461",
      courseTitle: "Introduction to Economics",
      examType: "Final",
      date: "2026-12-17",
      startTime: "14:30",
      endTime: "16:00",
      room: "SEU611",
      faculty: "[SKDA] Snigdha Krishna Das",
      notes: "Slot-21",
    });
  });

  it("parses vertically wrapped SEU UMS table pastes (one cell per line)", () => {
    const raw = `
      Slot-15
      14.12.2026
      14:30
      16:00
      CSE443.2
      Computer Graphics & Animation
      [GMRN] Gazi Maliha Raisa Noor
      Slot-21
      17.12.2026
      14:30
      16:00
      ECO461.6
      Introduction to Economics
      [SKDA] Snigdha Krishna Das
    `;
    const parsed = parseBulkExamText(raw, "Midterm");
    expect(parsed).toHaveLength(2);
    expect(parsed[0]).toMatchObject({
      courseCode: "CSE443",
      courseTitle: "Computer Graphics & Animation",
      examType: "Midterm",
      date: "2026-12-14",
      startTime: "14:30",
      endTime: "16:00",
      faculty: "[GMRN] Gazi Maliha Raisa Noor",
      notes: "Slot-15",
    });
    expect(parsed[1]).toMatchObject({
      courseCode: "ECO461",
      courseTitle: "Introduction to Economics",
      date: "2026-12-17",
      faculty: "[SKDA] Snigdha Krishna Das",
      notes: "Slot-21",
    });
  });

  it("exports valid RFC-5545 .ics calendar payload with VTIMEZONE, DTSTAMP, and 1h VALARM", () => {
    const ics = buildExamIcs([baseExam({ notes: "Bring calculator\r\nID card" })]);
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("BEGIN:VTIMEZONE");
    expect(ics).toContain("TZID:Asia/Dhaka");
    expect(ics).toContain("END:VTIMEZONE");
    expect(ics).toContain("X-WR-TIMEZONE:Asia/Dhaka");
    expect(ics).toMatch(/DTSTAMP:\d{8}T\d{6}Z/);
    expect(ics).toContain("DTSTART;TZID=Asia/Dhaka:20261218T090000");
    expect(ics).toContain("DTEND;TZID=Asia/Dhaka:20261218T110000");
    expect(ics).toContain("SUMMARY:[Final] CSE261.1 — Numerical Methods");
    expect(ics).toContain("TRIGGER:-PT1H");
    expect(ics).toContain("END:VCALENDAR");
    expect(ics).not.toContain("calculator\r\\n");
  });
});
