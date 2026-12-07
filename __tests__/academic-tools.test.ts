import { describe, it, expect } from "vitest";
import {
  calculateAttendance,
  calculateSeuTuition,
  calculateMarksTarget,
  DEFAULT_MARKS_COMPONENTS,
  getCgpaRemark,
} from "@/lib/academic-tools";
import { calculateGPA, calculateEarnedCredits } from "@/lib/constants";
import { SEU_BUS_SCHEDULES } from "@/lib/bus-schedules";

describe("SEU Academic Calculators", () => {
  it("calculates 75% attendance eligibility, safe skips, and consecutive classes needed", () => {
    // 18 / 20 = 90% -> can miss 4 classes (18 / 24 = 75%)
    const safe = calculateAttendance(18, 20, 75);
    expect(safe.percentage).toBe(90);
    expect(safe.isSafe).toBe(true);
    expect(safe.safeSkips).toBe(4);
    expect(safe.classesNeeded).toBe(0);

    // 10 / 20 = 50% -> needs 20 consecutive classes (30 / 40 = 75%)
    const low = calculateAttendance(10, 20, 75);
    expect(low.percentage).toBe(50);
    expect(low.isSafe).toBe(false);
    expect(low.safeSkips).toBe(0);
    expect(low.classesNeeded).toBe(20);
  });

  it("calculates SEU tuition with waivers on base tuition only and pre-waiver 40/30/30 installments", () => {
    // 12 cr * 4500 = 54,000 base tuition; 25% waiver -> -13,500; + 2,000 lab = 42,500 net; 56,000 gross
    // 1st ceiling = 40% of 56,000 = 22,400
    // 2nd ceiling = 30% of 56,000 = 16,800
    // 3rd = 42,500 - 22,400 - 16,800 = 3,300
    const res = calculateSeuTuition({
      perCreditFee: 4500,
      totalCredits: 12,
      labFee: 2000,
      waiverPercent: 25,
      busFee: 0,
    });

    expect(res.baseTuition).toBe(54000);
    expect(res.waiverDiscount).toBe(13500);
    expect(res.netTotal).toBe(42500);
    expect(res.waiverEligible).toBe(true);
    expect(res.installments).toEqual({
      first: 22400,
      second: 16800,
      third: 3300,
    });

    // Under 12 credits with waiver triggers waiver eligibility warning
    const lowCredits = calculateSeuTuition({
      perCreditFee: 4500,
      totalCredits: 9,
      labFee: 0,
      waiverPercent: 25,
      busFee: 0,
    });
    expect(lowCredits.waiverEligible).toBe(false);
  });

  it("calculates required final exam marks cleanly with 70-mark default sum", () => {
    const defaultSum = Object.values(DEFAULT_MARKS_COMPONENTS).reduce((s, c) => s + c.total, 0);
    expect(defaultSum).toBe(70);

    const targetAPlus = calculateMarksTarget(
      {
        midterm: { total: 20, obtained: 17 },
        ct: { total: 15, obtained: 13 },
        attendance: { total: 10, obtained: 9 },
        assignment: { total: 10, obtained: 9 },
        presentation: { total: 15, obtained: 12 },
        classPerformance: { total: 0, obtained: 0 },
      },
      "A+",
      30
    );
    // Obtained = 60, A+ needs 80 -> requires 20 / 30 in final
    expect(targetAPlus.nonFinalObtained).toBe(60);
    expect(targetAPlus.requiredFinalMarks).toBe(20);
    expect(targetAPlus.achievable).toBe(true);
    expect(targetAPlus.bestPossibleGrade).toBe("A+");

    const impossibleAPlus = calculateMarksTarget(
      {
        ...DEFAULT_MARKS_COMPONENTS,
        midterm: { total: 20, obtained: 10 },
      },
      "A+",
      30
    );
    expect(impossibleAPlus.achievable).toBe(false);
    expect(impossibleAPlus.bestPossibleGrade).toBe("D");
  });

  it("maps qualitative CGPA remarks accurately", () => {
    expect(getCgpaRemark(4.0)).toEqual({ letter: "A+", remark: "Outstanding" });
    expect(getCgpaRemark(3.78)).toEqual({ letter: "A", remark: "Excellent" });
    expect(getCgpaRemark(3.25)).toEqual({ letter: "B+", remark: "Very Good" });
    expect(getCgpaRemark(1.85).letter).toBe("F");
  });

  it("handles borderline attendance thresholds and non-finite inputs safely", () => {
    // 15000 / 20001 = 74.99625% (rounds to 75.00% display, but strictly below 75%!)
    const borderline = calculateAttendance(15000, 20001, 75);
    expect(borderline.isSafe).toBe(false);
    expect(borderline.classesNeeded).toBe(3);

    // Non-finite numbers in marks and GPA must never poison outputs
    const guardedMarks = calculateMarksTarget(
      {
        ...DEFAULT_MARKS_COMPONENTS,
        midterm: { total: Number.POSITIVE_INFINITY, obtained: Number.NaN },
      },
      "A+",
      30
    );
    expect(Number.isFinite(guardedMarks.nonFinalObtained)).toBe(true);
    expect(guardedMarks.nonFinalObtained).toBe(0);

    const safeGpa = calculateGPA([
      { credits: 3, gradePoint: 3.75, grade: "A" },
      { credits: Number.POSITIVE_INFINITY, gradePoint: 4.0, grade: "A+" },
      { credits: 3, gradePoint: Number.NaN, grade: "B" },
    ]);
    expect(safeGpa).toBe(3.75);

    const safeCredits = calculateEarnedCredits([
      {
        courses: [
          { courseName: "CSE101", credits: 3, grade: "A", gradePoint: 3.75 },
          { courseName: "CSE102", credits: Number.POSITIVE_INFINITY, grade: "A", gradePoint: 3.75 },
        ],
      },
    ]);
    expect(safeCredits).toBe(3);
  });

  it("provides 8 geocoded Dhaka bus routes with valid coordinates", () => {
    expect(SEU_BUS_SCHEDULES.length).toBe(8);
    for (const route of SEU_BUS_SCHEDULES) {
      expect(route.stops.length).toBeGreaterThanOrEqual(6);
      for (const stop of route.stops) {
        expect(stop.lat).toBeGreaterThan(23.5);
        expect(stop.lat).toBeLessThan(24.1);
        expect(stop.lng).toBeGreaterThan(90.2);
        expect(stop.lng).toBeLessThan(90.6);
      }
    }
  });
});
