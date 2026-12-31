import { z } from "zod";
import { VALID_TRANSCRIPT_GRADES } from "@/lib/constants";
import { isValidIsoDate } from "@/lib/exam-utils";

export const UMS_SYNC_TOKEN_PREFIX = "seu_sync_";
export const UMS_SYNC_TOKEN_TTL_MINUTES = 10;
export const UMS_SYNC_MAX_CLASSES = 100;
export const UMS_SYNC_MAX_SEMESTERS = 30;
export const UMS_SYNC_MAX_COURSES_PER_SEMESTER = 30;
export const UMS_SYNC_MAX_EXAMS = 100;
export const UMS_SYNC_MAX_INSTALLMENTS = 12;

export const UMS_SYNC_SOURCES = ["extension", "web_import", "mobile_webview"] as const;
export type UmsSyncSource = (typeof UMS_SYNC_SOURCES)[number];

export const UMS_SYNC_SECTIONS = ["profile", "routine", "cgpa", "exams", "tuition"] as const;
export type UmsSyncSection = (typeof UMS_SYNC_SECTIONS)[number];

export const UMS_EXAM_TYPES = ["Midterm", "Final", "Lab Exam", "Quiz"] as const;
export const UMS_INSTALLMENT_STATUSES = ["PAID", "DUE", "PARTIAL", "UPCOMING"] as const;

export const umsProfileSchema = z.object({
  studentId: z
    .string()
    .trim()
    .regex(/^\d{9,16}$/, "SEU Student ID must be 9–16 digits")
    .optional(),
  name: z.string().trim().min(2).max(120).optional(),
  department: z.string().trim().min(1).max(100).optional(),
  batch: z.string().trim().min(1).max(24).optional(),
});

export const umsRoutineItemSchema = z
  .object({
    courseCode: z.string().trim().min(1, "Course code is required").max(20),
    courseName: z.string().trim().min(1, "Course name is required").max(120),
    teacher: z.string().trim().max(100).optional().nullable(),
    facultyInitials: z.string().trim().max(12).optional().nullable(),
    room: z.string().trim().max(50).optional().nullable(),
    dayOfWeek: z.number().int().min(0).max(6),
    startTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Invalid start time (HH:MM)"),
    endTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Invalid end time (HH:MM)"),
  })
  .refine((d) => d.endTime > d.startTime, {
    message: "Class end time must be later than start time",
  });

export const umsCourseGradeSchema = z.object({
  courseName: z.string().trim().min(1, "Course name cannot be empty").max(100),
  credits: z.number().finite().min(0).max(12),
  grade: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .refine((v) => (VALID_TRANSCRIPT_GRADES as readonly string[]).includes(v), {
      message: "Invalid SEU grade",
    }),
});

export const umsSemesterSchema = z.object({
  name: z.string().trim().min(1, "Semester name cannot be empty").max(60),
  courses: z.array(umsCourseGradeSchema).max(UMS_SYNC_MAX_COURSES_PER_SEMESTER),
});

export const umsExamItemSchema = z
  .object({
    courseCode: z.string().trim().min(1, "Course code is required").max(40),
    courseTitle: z.string().trim().max(140).optional().default(""),
    examType: z.enum(UMS_EXAM_TYPES).optional().default("Final"),
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Exam date must be YYYY-MM-DD")
      .refine((v) => isValidIsoDate(v), "Invalid calendar date"),
    startTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Invalid start time"),
    endTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Invalid end time"),
    room: z.string().trim().max(60).optional().default("TBA"),
    seatNumber: z.string().trim().max(40).optional().default(""),
    faculty: z.string().trim().max(100).optional().default("TBA"),
    notes: z.string().trim().max(500).optional().default(""),
  })
  .refine((d) => d.endTime > d.startTime, {
    message: "Exam end time must be after start time",
  });

export const umsInstallmentSchema = z.object({
  label: z.string().trim().min(1).max(60),
  dueDate: z
    .string()
    .trim()
    .max(30)
    .optional()
    .nullable(),
  amountBdt: z.number().finite().min(0).max(5_000_000),
  paidBdt: z.number().finite().min(0).max(5_000_000).optional().nullable(),
  status: z.enum(UMS_INSTALLMENT_STATUSES).default("UPCOMING"),
});

export type UmsTuitionInstallment = z.infer<typeof umsInstallmentSchema>;

export const umsTuitionSchema = z.object({
  semesterLabel: z.string().trim().max(60).optional().nullable(),
  totalPayableBdt: z.number().finite().min(0).max(5_000_000),
  totalPaidBdt: z.number().finite().min(0).max(5_000_000),
  totalDueBdt: z.number().finite().min(-500_000).max(5_000_000),
  waiverPercent: z.number().finite().min(0).max(100).optional().nullable(),
  installments: z.array(umsInstallmentSchema).max(UMS_SYNC_MAX_INSTALLMENTS).optional(),
});

export type UmsTuitionPayload = z.infer<typeof umsTuitionSchema>;

export const umsSyncModeSchema = z
  .object({
    routine: z.enum(["replace", "merge"]).optional().default("replace"),
    cgpa: z.enum(["replace", "merge"]).optional().default("replace"),
    exams: z.enum(["replace", "merge"]).optional().default("replace"),
  })
  .optional()
  .default({ routine: "replace", cgpa: "replace", exams: "replace" });

export const umsSyncPayloadSchema = z
  .object({
    source: z.enum(UMS_SYNC_SOURCES).default("extension"),
    mode: umsSyncModeSchema,
    profile: umsProfileSchema.optional(),
    routine: z.array(umsRoutineItemSchema).max(UMS_SYNC_MAX_CLASSES).optional(),
    cgpa: z.array(umsSemesterSchema).max(UMS_SYNC_MAX_SEMESTERS).optional(),
    exams: z.array(umsExamItemSchema).max(UMS_SYNC_MAX_EXAMS).optional(),
    tuition: umsTuitionSchema.optional(),
  })
  .superRefine((data, ctx) => {
    const hasAnySection =
      Boolean(data.profile) ||
      Boolean(data.routine && data.routine.length > 0) ||
      Boolean(data.cgpa && data.cgpa.length > 0) ||
      Boolean(data.exams && data.exams.length > 0) ||
      Boolean(data.tuition);

    if (!hasAnySection) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Select at least one UMS section with data to sync.",
      });
    }

    if (
      (data.source === "extension" || data.source === "mobile_webview") &&
      !data.profile?.studentId
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["profile", "studentId"],
        message:
          "Your SEU Student ID from UMS is required to verify account ownership before syncing.",
      });
    }
  });

export type UmsSyncPayload = z.infer<typeof umsSyncPayloadSchema>;

export interface UmsSyncCounts {
  profileUpdated?: boolean;
  classes?: number;
  semesters?: number;
  courses?: number;
  exams?: number;
  tuitionUpdated?: boolean;
}

export interface UmsSyncResultSummary {
  syncedSections: UmsSyncSection[];
  counts: UmsSyncCounts;
  syncedAt: string;
}

export interface UmsTuitionSnapshotDTO {
  semesterLabel: string | null;
  totalPayableBdt: number;
  totalPaidBdt: number;
  totalDueBdt: number;
  waiverPercent: number | null;
  installments: UmsTuitionInstallment[];
  syncedAt: string;
}

export interface UmsSyncLogDTO {
  id: string;
  source: string;
  sections: string[];
  counts: UmsSyncCounts;
  createdAt: string;
}
