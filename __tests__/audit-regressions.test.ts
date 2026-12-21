import fs from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";
import { PUBLIC_TOOLS } from "@/lib/seo";
import { SEU_CAMPUS_PLACES, SEU_CLUBS, SEU_POLICY_FAQ } from "@/lib/campus-guide-data";
import {
  ensureValidExamTimeRange,
  normalizeClockTo24h,
  normalizeCourseRoot,
  parseBulkExamText,
} from "@/lib/exam-utils";
import { parseOfficialCalendarDateRange } from "@/lib/seu-live-sync";
import { parseSEUData } from "@/lib/routine-parser";
import { calculateAttendance } from "@/lib/academic-tools";
import { normalizeTranscriptGrade } from "@/lib/constants";
import { extractPrereqCodes } from "@/lib/curriculum-data";
import { isPlaceholderCourse } from "@/lib/course-faculty-utils";
import { generatePhoneChallenge, verifyPhoneChallenge } from "@/lib/phone-challenge";

describe("Audit Regression Suite", () => {
  it("keeps 13 unique public tools with merged SEU Quick Hub & Campus Guide", () => {
    expect(PUBLIC_TOOLS).toHaveLength(13);
    const slugs = new Set(PUBLIC_TOOLS.map((t) => t.slug));
    expect(slugs.size).toBe(13);
    expect(slugs.has("seu-hub")).toBe(true);
    expect(slugs.has("campus-guide")).toBe(false);

    expect(SEU_CAMPUS_PLACES.length).toBeGreaterThanOrEqual(8);
    expect(SEU_CLUBS.length).toBe(12);
    const clubBadges = new Set(SEU_CLUBS.map((c) => c.badge));
    expect(clubBadges.size).toBe(SEU_CLUBS.length);
    expect(SEU_POLICY_FAQ.length).toBeGreaterThanOrEqual(8);
  });

  it("parses cross-meridiem exam ranges, lab courses, and edge times accurately", () => {
    const cross = parseBulkExamText("CSE261 2026-12-18 11:00 - 1:00 PM Room 401", "Final");
    expect(cross).toHaveLength(1);
    expect(cross[0].startTime).toBe("11:00");
    expect(cross[0].endTime).toBe("13:00");

    const afternoon = parseBulkExamText("CSE261 2026-12-18 2:00 - 4:00 PM Room 401", "Final");
    expect(afternoon[0].startTime).toBe("14:00");
    expect(afternoon[0].endTime).toBe("16:00");

    const labCourseFinal = parseBulkExamText(
      "CSE262.1 2026-12-20 09:00 - 11:00 AM Data Structures Lab Room 804",
      "Final"
    );
    expect(labCourseFinal[0].examType).toBe("Final");

    expect(normalizeCourseRoot("CSE-261.2")).toBe("CSE261");
    expect(normalizeClockTo24h("14.30")).toBe("14:30");
    expect(normalizeClockTo24h("2026", "09:00")).toBe("09:00");

    const lateRange = ensureValidExamTimeRange("23:55", "23:50");
    expect(lateRange.endTime > lateRange.startTime).toBe(true);
  });

  it("preserves cross-year calendar ranges regardless of which side holds the year", () => {
    const startYearSide = parseOfficialCalendarDateRange("Dec 28, 2025 - Jan 02", 2026, "Fall");
    expect(startYearSide).toEqual({ isoDate: "2025-12-28", isoEndDate: "2026-01-02" });

    const endYearSide = parseOfficialCalendarDateRange("Dec 28 - Jan 02, 2026", 2026, "Fall");
    expect(endYearSide).toEqual({ isoDate: "2025-12-28", isoEndDate: "2026-01-02" });
  });

  it("handles 0-credit UMS rows and full day names in routine parser", () => {
    const zeroCredit = `Code\tTitle\tCredits\tFaculty\tAvailable\tDay # Time # Room\tAdvising Type\tNote
ENG099.1\tFoundation English\t0\t[FA] Farzana Akter\t12\tSUN # 08:30 ~ 09:50 @ SEU205\tREGULAR\t`;
    const parsedZero = parseSEUData(zeroCredit);
    expect(parsedZero).toHaveLength(1);
    expect(parsedZero[0].credits).toBe(0);
    expect(parsedZero[0].sections[0].availableSeats).toBe(12);

    const compactFullDay = parseSEUData(
      "CSE261.1 [FUZ] Farhad Uz Zaman SUNDAY # 08:30 ~ 09:50 @ SEU333"
    );
    expect(compactFullDay).toHaveLength(1);
    expect(compactFullDay[0].sections[0].slots[0].day).toBe("SUN");
  });

  it("prevents failing attendance from rounding up to 75.00% and handles spaced transcript grades", () => {
    const att = calculateAttendance(14999, 20000, 75);
    expect(att.isSafe).toBe(false);
    expect(att.percentage).toBeLessThan(75);

    expect(normalizeTranscriptGrade("A +")).toBe("A+");
    expect(normalizeTranscriptGrade(" b - ")).toBe("B-");
  });

  it("filters single-X placeholder courses and ignores English stopwords in prerequisites", () => {
    expect(isPlaceholderCourse("SWE441X", "Elective Course")).toBe(true);
    expect(isPlaceholderCourse("SWE442X", "Elective Course")).toBe(true);
    expect(isPlaceholderCourse("CSE261", "Numerical Methods")).toBe(false);
    expect(extractPrereqCodes("After completion of 110 credit hours")).toEqual([]);
    expect(extractPrereqCodes("CSE161 and MAT141")).toEqual(["CSE161", "MAT141"]);
  });

  it("binds math answer inside HMAC without exposing it in base64 payload", () => {
    const ch = generatePhoneChallenge("donor-cuid-123");
    const [payloadB64] = ch.token.split(".");
    const decoded = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
    expect(decoded.a).toBeUndefined();
    expect(typeof decoded.n).toBe("string");

    const parts = ch.question.match(/^(\d+)\s*([+-])\s*(\d+)$/);
    expect(parts).not.toBeNull();
    const expectedAnswer =
      parts![2] === "+" ? Number(parts![1]) + Number(parts![3]) : Number(parts![1]) - Number(parts![3]);
    const ok = verifyPhoneChallenge("donor-cuid-123", ch.token, expectedAnswer);
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(ok.nonce).toBe(decoded.n);

    expect(verifyPhoneChallenge("donor-cuid-123", ch.token, expectedAnswer + 1).ok).toBe(false);
    expect(verifyPhoneChallenge("donor-cuid-123", ch.token, NaN).ok).toBe(false);
  });

  it("verifies records/seu-live-snapshot.json & records/seu-programs-curriculum.json integrity", () => {
    const snap = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), "records/seu-live-snapshot.json"), "utf8")
    );
    const tuitionIds = snap.tuition.programs.map((p: { id: string }) => p.id);
    expect(new Set(tuitionIds).size).toBe(tuitionIds.length);
    expect(tuitionIds).toContain("llm");
    expect(tuitionIds).toContain("ma-eng");
    expect(tuitionIds).toContain("ma-ban");
    expect(
      snap.tuition.admissionFees.some((f: { label: string }) => /^total\b/i.test(f.label))
    ).toBe(false);

    const cur = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), "records/seu-programs-curriculum.json"), "utf8")
    );
    for (const prog of cur.programs) {
      expect(
        (prog.creditBreakdown || []).some((b: { category: string }) =>
          /^total\b/i.test(String(b.category || "").trim())
        )
      ).toBe(false);
    }
    const eng = cur.programs.find((p: { id: string }) => p.id === "eng");
    const earlyEngCodes = eng.semesters
      .filter((s: { semester: number }) => s.semester <= 3)
      .flatMap((s: { courses: Array<{ code: string }> }) => s.courses.map((c) => c.code));
    expect(earlyEngCodes).not.toContain("ELL 4216");
    expect(earlyEngCodes).not.toContain("ELL4216");
  });
});
