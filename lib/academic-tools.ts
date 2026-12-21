import { GRADING_SCALE } from "@/lib/constants";

/* ─── Attendance Calculator (SEU 75% Requirement) ───────────────────────── */

export interface AttendanceResult {
  attended: number;
  total: number;
  targetPercent: number;
  percentage: number;
  isSafe: boolean;
  safeSkips: number;
  classesNeeded: number;
}

export function calculateAttendance(
  attendedRaw: number,
  totalRaw: number,
  targetPercent = 75
): AttendanceResult {
  const total = Math.max(0, Math.floor(Number.isFinite(totalRaw) ? totalRaw : 0));
  const attended = Math.max(0, Math.min(total, Math.floor(Number.isFinite(attendedRaw) ? attendedRaw : 0)));
  const clampedTarget = Math.max(1, Math.min(99, Number.isFinite(targetPercent) ? targetPercent : 75));
  const targetRatio = clampedTarget / 100;

  if (total === 0) {
    return {
      attended: 0,
      total: 0,
      targetPercent: clampedTarget,
      percentage: 100,
      isSafe: true,
      safeSkips: 0,
      classesNeeded: 0,
    };
  }

  const isSafe = attended * 100 >= clampedTarget * total - 1e-9;
  const rawPct = (attended / total) * 100;
  // Never round a failing attendance (e.g. 74.995%) up to targetPercent (75.00%) inside a red badge
  const percentage = isSafe
    ? Number(rawPct.toFixed(2))
    : Math.min(Number((Math.floor(rawPct * 100) / 100).toFixed(2)), Number((clampedTarget - 0.01).toFixed(2)));

  // Max future absences k such that attended / (total + k) >= targetRatio
  const safeSkips = isSafe
    ? Math.max(0, Math.floor(attended / targetRatio - total + 1e-9))
    : 0;

  // Min consecutive future attendances n such that (attended + n) / (total + n) >= targetRatio
  const classesNeeded = isSafe
    ? 0
    : Math.max(0, Math.ceil((targetRatio * total - attended) / (1 - targetRatio) - 1e-9));

  return {
    attended,
    total,
    targetPercent: clampedTarget,
    percentage,
    isSafe,
    safeSkips,
    classesNeeded,
  };
}

/* ─── SEU Tuition & Waiver Calculator (40% / 30% / Remaining) ───────────── */

export interface TuitionInput {
  perCreditFee: number;
  totalCredits: number;
  labFee: number;
  waiverPercent: number;
  busFee: number;
  minCreditsForWaiver?: number;
}

export interface TuitionBreakdown {
  baseTuition: number;
  waiverDiscount: number;
  netTuition: number;
  grossTotal: number;
  netTotal: number;
  waiverEligible: boolean;
  installments: {
    first: number;
    second: number;
    third: number;
  };
}

function round2(n: number): number {
  return Math.max(0, Math.round((n + Number.EPSILON) * 100) / 100);
}

export function calculateSeuTuition(input: TuitionInput): TuitionBreakdown {
  const perCredit = Math.max(0, Number.isFinite(input.perCreditFee) ? input.perCreditFee : 0);
  const credits = Math.max(0, Number.isFinite(input.totalCredits) ? input.totalCredits : 0);
  const labFee = Math.max(0, Number.isFinite(input.labFee) ? input.labFee : 0);
  const busFee = Math.max(0, Number.isFinite(input.busFee) ? input.busFee : 0);
  const waiver = Math.max(0, Math.min(100, Number.isFinite(input.waiverPercent) ? input.waiverPercent : 0));

  const baseTuition = round2(perCredit * credits);
  const waiverDiscount = round2((baseTuition * waiver) / 100);
  const netTuition = round2(baseTuition - waiverDiscount);
  const grossTotal = round2(baseTuition + labFee + busFee);
  const netTotal = round2(netTuition + labFee + busFee);

  // SEU computes 40% and 30% installment ceilings on the GROSS bill before waiver.
  // Waivers reduce the 3rd installment first, then 2nd, then 1st.
  const threshold40 = round2(grossTotal * 0.4);
  const threshold30 = round2(grossTotal * 0.3);

  const first = round2(Math.min(netTotal, threshold40));
  const afterFirst = round2(netTotal - first);
  const second = netTotal > threshold40 ? round2(Math.min(afterFirst, threshold30)) : 0;
  const third = round2(netTotal - first - second);

  const minCredits =
    typeof input.minCreditsForWaiver === "number" && Number.isFinite(input.minCreditsForWaiver)
      ? Math.max(0, input.minCreditsForWaiver)
      : 12;

  return {
    baseTuition,
    waiverDiscount,
    netTuition,
    grossTotal,
    netTotal,
    waiverEligible: waiver === 0 || credits >= minCredits,
    installments: { first, second, third },
  };
}

/* ─── Semester Marks & Final-Grade Target Tracker ───────────────────────── */

export type SeuGradeLetter = (typeof GRADING_SCALE)[number]["grade"];

export interface MarkComponent {
  total: number;
  obtained: number;
}

export interface CourseMarksComponents {
  midterm: MarkComponent;
  ct: MarkComponent;
  attendance: MarkComponent;
  assignment: MarkComponent;
  presentation: MarkComponent;
  classPerformance: MarkComponent;
}

export const DEFAULT_MARKS_COMPONENTS: CourseMarksComponents = {
  midterm: { total: 20, obtained: 0 },
  ct: { total: 15, obtained: 0 },
  attendance: { total: 10, obtained: 0 },
  assignment: { total: 10, obtained: 0 },
  presentation: { total: 15, obtained: 0 },
  classPerformance: { total: 0, obtained: 0 },
};

export interface MarksTargetResult {
  nonFinalTotal: number;
  nonFinalObtained: number;
  finalMax: number;
  targetMinMarks: number;
  requiredFinalMarks: number;
  achievable: boolean;
  alreadySecured: boolean;
  maxPossibleTotal: number;
  bestPossibleGrade: SeuGradeLetter;
}

export function getGradeThreshold(grade: SeuGradeLetter): number {
  return GRADING_SCALE.find((g) => g.grade === grade)?.minMarks ?? 0;
}

export function getGradeForMarks(marks: number): SeuGradeLetter {
  const found = GRADING_SCALE.find((g) => marks >= g.minMarks);
  return found ? found.grade : "F";
}

export function calculateMarksTarget(
  components: CourseMarksComponents,
  targetGrade: SeuGradeLetter,
  finalMax = 30
): MarksTargetResult {
  const safeFinalMax = Math.max(10, Math.min(60, Number.isFinite(finalMax) ? finalMax : 30));
  const list = Object.values(components);
  const safeTotal = (v: number) => (Number.isFinite(v) ? Math.max(0, v) : 0);
  const safeObtained = (v: number, cap: number) =>
    Number.isFinite(v) ? Math.max(0, Math.min(v, cap)) : 0;

  const nonFinalTotal = round2(list.reduce((sum, c) => sum + safeTotal(c.total), 0));
  const nonFinalObtained = round2(
    list.reduce((sum, c) => {
      const cap = safeTotal(c.total);
      return sum + safeObtained(c.obtained, cap);
    }, 0)
  );

  const targetMinMarks = getGradeThreshold(targetGrade);
  const requiredFinalMarks = round2(Math.max(0, targetMinMarks - nonFinalObtained));
  const achievable = requiredFinalMarks <= safeFinalMax;
  const alreadySecured = nonFinalObtained >= targetMinMarks;
  const maxPossibleTotal = round2(Math.min(100, nonFinalObtained + safeFinalMax));
  const bestPossibleGrade = getGradeForMarks(maxPossibleTotal);

  return {
    nonFinalTotal,
    nonFinalObtained,
    finalMax: safeFinalMax,
    targetMinMarks,
    requiredFinalMarks,
    achievable,
    alreadySecured,
    maxPossibleTotal,
    bestPossibleGrade,
  };
}

/* ─── Qualitative CGPA Remarks ──────────────────────────────────────────── */

export function getCgpaRemark(cgpa: number): { letter: string; remark: string } {
  if (cgpa >= 4.0) return { letter: "A+", remark: "Outstanding" };
  if (cgpa >= 3.75) return { letter: "A", remark: "Excellent" };
  if (cgpa >= 3.5) return { letter: "A-", remark: "Quite Excellent" };
  if (cgpa >= 3.25) return { letter: "B+", remark: "Very Good" };
  if (cgpa >= 3.0) return { letter: "B", remark: "Good" };
  if (cgpa >= 2.75) return { letter: "B-", remark: "Quite Good" };
  if (cgpa >= 2.5) return { letter: "C+", remark: "Above Average" };
  if (cgpa >= 2.25) return { letter: "C", remark: "Average" };
  if (cgpa >= 2.0) return { letter: "D", remark: "Below Average" };
  return { letter: "F", remark: "Academic Probation Risk" };
}
