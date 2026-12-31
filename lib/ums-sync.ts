import "server-only";

import crypto from "node:crypto";
import { Prisma } from "@prisma/client";
import { revalidatePath, updateTag } from "next/cache";
import prisma from "@/lib/prisma";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { getGradePoint, isNonGpaGrade } from "@/lib/constants";
import {
  ingestCourseFacultyFromSchedules,
  normalizeDisplayCourseCode,
} from "@/lib/course-faculty";
import { hasActiveMembership } from "@/lib/membership";
import { canRoleUseEmail, extractSeuStudentId } from "@/lib/seu-identity";
import { assertPageWritable, getLiveAppSettings } from "@/lib/site-config";
import {
  UMS_SYNC_MAX_CLASSES,
  UMS_SYNC_MAX_EXAMS,
  UMS_SYNC_MAX_SEMESTERS,
  UMS_SYNC_TOKEN_PREFIX,
  UMS_SYNC_TOKEN_TTL_MINUTES,
  umsInstallmentSchema,
  type UmsSyncCounts,
  type UmsSyncLogDTO,
  type UmsSyncPayload,
  type UmsSyncResultSummary,
  type UmsSyncSection,
  type UmsSyncSource,
  type UmsTuitionInstallment,
  type UmsTuitionSnapshotDTO,
} from "@/lib/ums-sync-types";

const MAX_SYNC_LOGS_PER_USER = 10;
const ROUTINE_PALETTE = [
  "#3b82f6",
  "#10b981",
  "#f59e0b",
  "#8b5cf6",
  "#ec4899",
  "#06b6d4",
  "#f97316",
  "#6366f1",
] as const;

export class UmsSyncError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "UmsSyncError";
    this.status = status;
  }
}

export function hashUmsSyncToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function isPlausibleUmsSyncToken(rawToken: string): boolean {
  return (
    rawToken.startsWith(UMS_SYNC_TOKEN_PREFIX) &&
    rawToken.length >= UMS_SYNC_TOKEN_PREFIX.length + 24 &&
    rawToken.length <= 160 &&
    /^[A-Za-z0-9_-]+$/.test(rawToken)
  );
}

/**
 * Generates a short-lived (10 min), single-use sync token for the authenticated user,
 * storing only its SHA-256 hash in PostgreSQL and invalidating prior unconsumed tokens.
 */
export async function generateUmsSyncToken(
  userId: string,
  source: Exclude<UmsSyncSource, "web_import"> = "extension"
): Promise<{ token: string; expiresAt: Date }> {
  const rawToken = `${UMS_SYNC_TOKEN_PREFIX}${crypto.randomBytes(32).toString("base64url")}`;
  const tokenHash = hashUmsSyncToken(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + UMS_SYNC_TOKEN_TTL_MINUTES * 60 * 1000);

  await prisma.$transaction(async (tx) => {
    await tx.umsSyncToken.updateMany({
      where: { userId, consumedAt: null },
      data: { consumedAt: now },
    });
    await tx.umsSyncToken.create({
      data: {
        userId,
        tokenHash,
        source,
        expiresAt,
      },
    });
  });

  return { token: rawToken, expiresAt };
}

export async function revokeActiveUmsSyncTokens(userId: string): Promise<number> {
  const res = await prisma.umsSyncToken.updateMany({
    where: { userId, consumedAt: null },
    data: { consumedAt: new Date() },
  });
  return res.count;
}

export interface VerifiedBearerSyncIdentity {
  tokenId: string;
  tokenSource: string;
  user: {
    id: string;
    role: string;
    name: string | null;
    email: string;
    studentId: string | null;
    batch: string | null;
    department: { code: string; name: string } | null;
    hasActiveMembership: boolean;
  };
}

/**
 * Validates a Bearer UMS sync token WITHOUT consuming it (used for GET /api/ums/sync
 * status checks and pre-validation before atomic consumption on POST).
 */
export async function verifyUmsSyncBearerToken(
  rawToken: string
): Promise<
  | { ok: true; data: VerifiedBearerSyncIdentity }
  | { ok: false; status: 401 | 402 | 403 | 503; error: string }
> {
  const trimmed = rawToken.trim();
  if (!isPlausibleUmsSyncToken(trimmed)) {
    return { ok: false, status: 401, error: "Invalid or malformed UMS sync token." };
  }

  const tokenHash = hashUmsSyncToken(trimmed);
  const tokenRow = await prisma.umsSyncToken.findUnique({
    where: { tokenHash },
    select: {
      id: true,
      source: true,
      expiresAt: true,
      consumedAt: true,
      user: {
        select: {
          id: true,
          role: true,
          name: true,
          email: true,
          studentId: true,
          batch: true,
          isBanned: true,
          membershipStatus: true,
          membershipExpiresAt: true,
          department: { select: { code: true, name: true } },
        },
      },
    },
  });

  if (!tokenRow || tokenRow.consumedAt || tokenRow.expiresAt.getTime() <= Date.now()) {
    return {
      ok: false,
      status: 401,
      error: "Sync token is expired or already used. Generate a fresh code in /dashboard/ums-sync.",
    };
  }

  const user = tokenRow.user;
  if (!user || user.isBanned) {
    return { ok: false, status: 403, error: "Account is unavailable or suspended." };
  }

  if (user.role === "DRIVER") {
    return {
      ok: false,
      status: 403,
      error: "Forbidden: Driver accounts cannot use UMS Student Sync.",
    };
  }

  if (!canRoleUseEmail(user.role, user.email)) {
    return {
      ok: false,
      status: 403,
      error: "Verified official SEU student email (id@seu.edu.bd) is required.",
    };
  }

  const appSettings = await getLiveAppSettings();
  if (user.role !== "ADMIN" && appSettings.maintenanceMode) {
    return {
      ok: false,
      status: 503,
      error:
        appSettings.maintenanceMessage ||
        "SEU Companion is undergoing scheduled maintenance. Please try again shortly.",
    };
  }
  if (user.role !== "ADMIN" && appSettings.features.umsSync === false) {
    return {
      ok: false,
      status: 503,
      error: "UMS 1-Click Sync is currently paused by Campus Admin.",
    };
  }

  const activePass = hasActiveMembership(
    user.role,
    user.membershipStatus,
    user.membershipExpiresAt
  );
  if (!activePass) {
    return {
      ok: false,
      status: 402,
      error: "An active SEU Companion Student Pass is required. Activate at /activate.",
    };
  }

  const readOnlyErr = await assertPageWritable("/dashboard/ums-sync", user.role, "UMS 1-Click Sync");
  if (readOnlyErr) {
    return { ok: false, status: 503, error: readOnlyErr };
  }

  return {
    ok: true,
    data: {
      tokenId: tokenRow.id,
      tokenSource: tokenRow.source,
      user: {
        id: user.id,
        role: user.role,
        name: user.name,
        email: user.email,
        studentId: user.studentId,
        batch: user.batch,
        department: user.department,
        hasActiveMembership: activePass,
      },
    },
  };
}

function normalizeDeptLookup(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^(b\.?sc\.?|b\.?a\.?|b\.?pharm\.?|ll\.?b\.?|m\.?sc\.?|m\.?a\.?|mba|bba)\s*(in|of)?\s*/i, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const DEPARTMENT_ALIASES: Record<string, string> = {
  cse: "CSE",
  "computer science and engineering": "CSE",
  "computer science engineering": "CSE",
  swe: "SWE",
  "software engineering": "SWE",
  ict: "ICT",
  "information and communication technology": "ICT",
  eee: "EEE",
  "electrical and electronic engineering": "EEE",
  textile: "TEX",
  tex: "TEX",
  "textile engineering": "TEX",
  arch: "ARCH",
  architecture: "ARCH",
  bba: "BBA",
  "business administration": "BBA",
  eco: "ECO",
  economics: "ECO",
  eng: "ENG",
  english: "ENG",
  ban: "BAN",
  bangla: "BAN",
  law: "LAW",
  "law and justice": "LAW",
  llb: "LAW",
  pharm: "PHARM",
  pharmacy: "PHARM",
  bpharm: "PHARM",
};

async function resolveDepartmentId(
  tx: Prisma.TransactionClient,
  rawDepartment: string
): Promise<string | null> {
  const cleaned = rawDepartment.trim();
  if (!cleaned) return null;

  const departments = await tx.department.findMany({
    select: { id: true, code: true, name: true },
  });
  if (departments.length === 0) return null;

  const upper = cleaned.toUpperCase();
  const normalized = normalizeDeptLookup(cleaned);
  const aliasCode = DEPARTMENT_ALIASES[normalized] || DEPARTMENT_ALIASES[cleaned.toLowerCase()];

  for (const dept of departments) {
    if (dept.code.toUpperCase() === upper || (aliasCode && dept.code.toUpperCase() === aliasCode)) {
      return dept.id;
    }
  }
  for (const dept of departments) {
    const deptNorm = normalizeDeptLookup(dept.name);
    if (deptNorm === normalized || (normalized.length >= 4 && deptNorm.includes(normalized))) {
      return dept.id;
    }
  }
  return null;
}

function formatTeacherLabel(teacher?: string | null, initials?: string | null): string | null {
  const cleanTeacher = (teacher || "").trim();
  const cleanInitials = (initials || "").trim().toUpperCase();
  if (!cleanTeacher && !cleanInitials) return null;
  if (cleanInitials && cleanTeacher && !/^\[/.test(cleanTeacher)) {
    return `[${cleanInitials}] ${cleanTeacher}`;
  }
  return cleanTeacher || (cleanInitials ? `[${cleanInitials}]` : null);
}

function normalizeInstallments(raw: unknown): UmsTuitionInstallment[] {
  if (!Array.isArray(raw)) return [];
  const out: UmsTuitionInstallment[] = [];
  for (const item of raw.slice(0, 12)) {
    const parsed = umsInstallmentSchema.safeParse(item);
    if (parsed.success) out.push(parsed.data);
  }
  return out;
}

/**
 * Atomically applies a validated UMS sync payload for `userId`.
 * Enforces `User FOR UPDATE`, strict `studentId` ownership lock against `id@seu.edu.bd`,
 * optional single-use token consumption inside the same transaction, and post-commit revalidation.
 */
export async function applyUmsSyncPayload(params: {
  userId: string;
  userRole: string;
  payload: UmsSyncPayload;
  consumeTokenId?: string;
}): Promise<UmsSyncResultSummary> {
  const { userId, userRole, payload, consumeTokenId } = params;
  const now = new Date();

  const facultySyncEntries: Array<{ courseCode: string; faculty?: string | null }> = [];
  const syncedSections: UmsSyncSection[] = [];
  const counts: UmsSyncCounts = {};

  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE`;

    if (consumeTokenId) {
      const consumed = await tx.umsSyncToken.updateMany({
        where: {
          id: consumeTokenId,
          userId,
          consumedAt: null,
          expiresAt: { gt: now },
        },
        data: { consumedAt: now },
      });
      if (consumed.count !== 1) {
        throw new UmsSyncError(
          401,
          "Sync token is expired or already consumed. Generate a fresh code in /dashboard/ums-sync."
        );
      }
    }

    const freshUser = await tx.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        studentId: true,
        role: true,
        isBanned: true,
        name: true,
        batch: true,
        departmentId: true,
      },
    });
    if (!freshUser || freshUser.isBanned) {
      throw new UmsSyncError(403, "Account is unavailable or suspended.");
    }

    // Anti-impersonation lock: verify incoming UMS studentId matches the verified id@seu.edu.bd account.
    const expectedStudentId =
      freshUser.studentId || extractSeuStudentId(freshUser.email);
    if (
      payload.profile?.studentId &&
      userRole !== "ADMIN" &&
      expectedStudentId &&
      payload.profile.studentId !== expectedStudentId
    ) {
      throw new UmsSyncError(
        403,
        `UMS Student ID (${payload.profile.studentId}) does not match your verified SEU account (${expectedStudentId}). Sign into your own UMS account before syncing.`
      );
    }

    // 1. Student Profile (strictly non-privileged fields only: name, batch, departmentId)
    if (payload.profile) {
      const updateData: { name?: string; batch?: string; departmentId?: string } = {};
      if (payload.profile.name && payload.profile.name.trim().length >= 2) {
        updateData.name = payload.profile.name.trim();
      }
      if (payload.profile.batch && payload.profile.batch.trim().length >= 1) {
        updateData.batch = payload.profile.batch.trim();
      }
      if (payload.profile.department) {
        const resolvedDeptId = await resolveDepartmentId(tx, payload.profile.department);
        if (resolvedDeptId) {
          updateData.departmentId = resolvedDeptId;
        }
      }

      if (Object.keys(updateData).length > 0) {
        await tx.user.update({
          where: { id: userId },
          data: updateData,
        });
        counts.profileUpdated = true;
        syncedSections.push("profile");
      }
    }

    // 2. Class Routine (preserves existing alarm preferences & colors per course code)
    if (payload.routine && payload.routine.length > 0) {
      const existingClasses = await tx.classSchedule.findMany({
        where: { userId },
        select: {
          courseCode: true,
          dayOfWeek: true,
          startTime: true,
          color: true,
          alarmEnabled: true,
          alarmMinutesBefore: true,
        },
        take: UMS_SYNC_MAX_CLASSES,
      });

      const prefsByCourse = new Map<
        string,
        { color: string; alarmEnabled: boolean; alarmMinutesBefore: number }
      >();
      const existingSlotKeys = new Set<string>();
      for (const cls of existingClasses) {
        const normCode = normalizeDisplayCourseCode(cls.courseCode || "").toUpperCase();
        if (normCode && !prefsByCourse.has(normCode)) {
          prefsByCourse.set(normCode, {
            color: cls.color,
            alarmEnabled: cls.alarmEnabled,
            alarmMinutesBefore: cls.alarmMinutesBefore,
          });
        }
        existingSlotKeys.add(`${normCode}|${cls.dayOfWeek}|${cls.startTime}`);
      }

      const mode = payload.mode?.routine ?? "replace";
      if (mode === "replace") {
        await tx.classSchedule.deleteMany({ where: { userId } });
        existingSlotKeys.clear();
      }

      const courseColorOrder = new Map<string, string>();
      const rowsToInsert: Prisma.ClassScheduleCreateManyInput[] = [];
      const availableBudget =
        mode === "replace"
          ? UMS_SYNC_MAX_CLASSES
          : Math.max(0, UMS_SYNC_MAX_CLASSES - existingClasses.length);

      for (const item of payload.routine) {
        if (rowsToInsert.length >= availableBudget) break;
        const normCode = normalizeDisplayCourseCode(item.courseCode);
        const key = `${normCode.toUpperCase()}|${item.dayOfWeek}|${item.startTime}`;
        if (existingSlotKeys.has(key)) continue;
        existingSlotKeys.add(key);

        const savedPref = prefsByCourse.get(normCode.toUpperCase());
        let color = savedPref?.color;
        if (!color) {
          color =
            courseColorOrder.get(normCode.toUpperCase()) ??
            ROUTINE_PALETTE[courseColorOrder.size % ROUTINE_PALETTE.length];
          courseColorOrder.set(normCode.toUpperCase(), color);
        }

        const formattedTeacher = formatTeacherLabel(item.teacher, item.facultyInitials);
        rowsToInsert.push({
          userId,
          courseCode: normCode,
          courseName: item.courseName.trim(),
          teacher: formattedTeacher,
          room: item.room?.trim() || null,
          dayOfWeek: item.dayOfWeek,
          startTime: item.startTime,
          endTime: item.endTime,
          color,
          alarmEnabled: savedPref?.alarmEnabled ?? true,
          alarmMinutesBefore: savedPref?.alarmMinutesBefore ?? 15,
        });
        if (formattedTeacher) {
          facultySyncEntries.push({ courseCode: normCode, faculty: formattedTeacher });
        }
      }

      if (rowsToInsert.length > 0) {
        await tx.classSchedule.createMany({ data: rowsToInsert });
      }
      counts.classes = rowsToInsert.length;
      syncedSections.push("routine");
    }

    // 3. CGPA Transcript (server-authoritative UGC grade points & semester GPA)
    if (payload.cgpa && payload.cgpa.length > 0) {
      const mode = payload.mode?.cgpa ?? "replace";
      let semestersToPersist = payload.cgpa;

      if (mode === "merge") {
        const existingSemesters = await tx.semesterRecord.findMany({
          where: { userId },
          orderBy: { semesterNumber: "asc" },
          include: { courseGrades: true },
          take: UMS_SYNC_MAX_SEMESTERS,
        });
        const byName = new Map<
          string,
          { name: string; courses: Array<{ courseName: string; credits: number; grade: string }> }
        >();
        for (const sem of existingSemesters) {
          byName.set(sem.semesterName.trim().toLowerCase(), {
            name: sem.semesterName,
            courses: sem.courseGrades.map((c) => ({
              courseName: c.courseName,
              credits: c.credits,
              grade: c.grade,
            })),
          });
        }
        for (const incoming of payload.cgpa) {
          byName.set(incoming.name.trim().toLowerCase(), incoming);
        }
        semestersToPersist = Array.from(byName.values()).slice(0, UMS_SYNC_MAX_SEMESTERS);
      }

      await tx.semesterRecord.deleteMany({ where: { userId } });

      const semesterRows: Prisma.SemesterRecordCreateManyInput[] = [];
      const courseRows: Prisma.CourseGradeCreateManyInput[] = [];

      semestersToPersist.forEach((sem, index) => {
        const semesterId = crypto.randomUUID();
        let gpaCredits = 0;
        let weightedPoints = 0;
        for (const course of sem.courses) {
          const gp = getGradePoint(course.grade);
          if (!isNonGpaGrade(course.grade)) {
            gpaCredits += course.credits;
            weightedPoints += course.credits * gp;
          }
          courseRows.push({
            semesterId,
            courseName: course.courseName.trim(),
            credits: course.credits,
            grade: course.grade,
            gradePoint: gp,
          });
        }

        semesterRows.push({
          id: semesterId,
          userId,
          semesterName: sem.name.trim(),
          semesterNumber: index + 1,
          gpa: gpaCredits > 0 ? Number((weightedPoints / gpaCredits).toFixed(2)) : 0,
          totalCredits: Number(gpaCredits.toFixed(2)),
        });
      });

      if (semesterRows.length > 0) {
        await tx.semesterRecord.createMany({ data: semesterRows });
      }
      if (courseRows.length > 0) {
        await tx.courseGrade.createMany({ data: courseRows });
      }

      counts.semesters = semesterRows.length;
      counts.courses = courseRows.length;
      syncedSections.push("cgpa");
    }

    // 4. Exam Routine / Admit Card
    if (payload.exams && payload.exams.length > 0) {
      const mode = payload.mode?.exams ?? "replace";
      const existingExams =
        mode === "merge"
          ? await tx.examSchedule.findMany({
              where: { userId },
              select: { courseCode: true, examType: true, date: true, startTime: true },
              take: UMS_SYNC_MAX_EXAMS,
            })
          : [];

      if (mode === "replace") {
        await tx.examSchedule.deleteMany({ where: { userId } });
      }

      const seenExamKeys = new Set<string>(
        existingExams.map(
          (e) =>
            `${normalizeDisplayCourseCode(e.courseCode).toUpperCase()}|${e.examType}|${e.date}|${e.startTime}`
        )
      );

      const budget =
        mode === "replace"
          ? UMS_SYNC_MAX_EXAMS
          : Math.max(0, UMS_SYNC_MAX_EXAMS - existingExams.length);

      const examsToInsert: Prisma.ExamScheduleCreateManyInput[] = [];
      for (const ex of payload.exams) {
        if (examsToInsert.length >= budget) break;
        const normCode = normalizeDisplayCourseCode(ex.courseCode);
        const key = `${normCode.toUpperCase()}|${ex.examType}|${ex.date}|${ex.startTime}`;
        if (seenExamKeys.has(key)) continue;
        seenExamKeys.add(key);

        const cleanFaculty = (ex.faculty || "TBA").trim() || "TBA";
        examsToInsert.push({
          userId,
          courseCode: normCode,
          courseTitle: (ex.courseTitle || "").trim(),
          examType: ex.examType,
          date: ex.date,
          startTime: ex.startTime,
          endTime: ex.endTime,
          room: (ex.room || "TBA").trim() || "TBA",
          seatNumber: (ex.seatNumber || "").trim() || null,
          faculty: cleanFaculty,
          notes: (ex.notes || "").trim() || null,
        });

        if (cleanFaculty !== "TBA") {
          facultySyncEntries.push({ courseCode: normCode, faculty: cleanFaculty });
        }
      }

      if (examsToInsert.length > 0) {
        await tx.examSchedule.createMany({ data: examsToInsert });
      }
      counts.exams = examsToInsert.length;
      syncedSections.push("exams");
    }

    // 5. Tuition Ledger Summary
    if (payload.tuition) {
      const t = payload.tuition;
      const installmentsJson = (t.installments ?? []) as unknown as Prisma.InputJsonValue;
      await tx.studentTuitionSnapshot.upsert({
        where: { userId },
        create: {
          userId,
          semesterLabel: t.semesterLabel?.trim() || null,
          totalPayableBdt: Number(t.totalPayableBdt.toFixed(2)),
          totalPaidBdt: Number(t.totalPaidBdt.toFixed(2)),
          totalDueBdt: Number(t.totalDueBdt.toFixed(2)),
          waiverPercent:
            typeof t.waiverPercent === "number" ? Number(t.waiverPercent.toFixed(2)) : null,
          installments: installmentsJson,
          syncedAt: now,
        },
        update: {
          semesterLabel: t.semesterLabel?.trim() || null,
          totalPayableBdt: Number(t.totalPayableBdt.toFixed(2)),
          totalPaidBdt: Number(t.totalPaidBdt.toFixed(2)),
          totalDueBdt: Number(t.totalDueBdt.toFixed(2)),
          waiverPercent:
            typeof t.waiverPercent === "number" ? Number(t.waiverPercent.toFixed(2)) : null,
          installments: installmentsJson,
          syncedAt: now,
        },
      });
      counts.tuitionUpdated = true;
      syncedSections.push("tuition");
    }

    // 6. Sync Log (capped to latest 10 per user)
    if (syncedSections.length > 0) {
      await tx.umsSyncLog.create({
        data: {
          userId,
          source: payload.source,
          sections: syncedSections as unknown as Prisma.InputJsonValue,
          counts: counts as unknown as Prisma.InputJsonValue,
        },
      });
      const olderLogs = await tx.umsSyncLog.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        skip: MAX_SYNC_LOGS_PER_USER,
        select: { id: true },
        take: 50,
      });
      if (olderLogs.length > 0) {
        await tx.umsSyncLog.deleteMany({
          where: { id: { in: olderLogs.map((l) => l.id) } },
        });
      }
    }
  });

  // Best-effort post-transaction course-faculty enrichment
  if (facultySyncEntries.length > 0) {
    try {
      const synced = await ingestCourseFacultyFromSchedules(userId, facultySyncEntries);
      if (synced.createdFaculty > 0 || synced.enrichedFaculty > 0) {
        updateTag(CACHE_TAGS.faculty);
        revalidatePath("/dashboard/faculty");
      }
      if (synced.createdFaculty > 0 || synced.enrichedFaculty > 0 || synced.mappingsAdded > 0) {
        updateTag(CACHE_TAGS.courseFaculty);
        revalidatePath("/tools/curriculum");
        revalidatePath("/tools/course-catalog");
      }
    } catch (err) {
      console.warn("Non-fatal UMS faculty sync enrichment error:", err);
    }
  }

  for (const path of [
    "/dashboard",
    "/dashboard/routine",
    "/dashboard/cgpa",
    "/dashboard/exams",
    "/dashboard/profile",
    "/dashboard/ums-sync",
  ]) {
    try {
      revalidatePath(path);
    } catch {
      // Ignore outside request context (e.g. unit tests)
    }
  }

  return {
    syncedSections,
    counts,
    syncedAt: now.toISOString(),
  };
}

export async function getUmsSyncSummaryForUser(userId: string): Promise<{
  studentId: string | null;
  name: string | null;
  department: string | null;
  batch: string | null;
  counts: { classes: number; semesters: number; courses: number; exams: number };
  tuitionSnapshot: UmsTuitionSnapshotDTO | null;
  recentLogs: UmsSyncLogDTO[];
  activeTokenExpiresAt: string | null;
}> {
  const now = new Date();
  const [user, classCount, semesters, examCount, tuitionRow, logs, activeToken] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        name: true,
        email: true,
        studentId: true,
        batch: true,
        department: { select: { code: true, name: true } },
      },
    }),
    prisma.classSchedule.count({ where: { userId } }),
    prisma.semesterRecord.findMany({
      where: { userId },
      select: { _count: { select: { courseGrades: true } } },
      take: UMS_SYNC_MAX_SEMESTERS,
    }),
    prisma.examSchedule.count({ where: { userId } }),
    prisma.studentTuitionSnapshot.findUnique({
      where: { userId },
    }),
    prisma.umsSyncLog.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: MAX_SYNC_LOGS_PER_USER,
    }),
    prisma.umsSyncToken.findFirst({
      where: { userId, consumedAt: null, expiresAt: { gt: now } },
      orderBy: { createdAt: "desc" },
      select: { expiresAt: true },
    }),
  ]);

  const totalCourses = semesters.reduce((sum, s) => sum + s._count.courseGrades, 0);

  return {
    studentId: user?.studentId || extractSeuStudentId(user?.email) || null,
    name: user?.name ?? null,
    department: user?.department ? `${user.department.code} — ${user.department.name}` : null,
    batch: user?.batch ?? null,
    counts: {
      classes: classCount,
      semesters: semesters.length,
      courses: totalCourses,
      exams: examCount,
    },
    tuitionSnapshot: tuitionRow
      ? {
          semesterLabel: tuitionRow.semesterLabel,
          totalPayableBdt: tuitionRow.totalPayableBdt,
          totalPaidBdt: tuitionRow.totalPaidBdt,
          totalDueBdt: tuitionRow.totalDueBdt,
          waiverPercent: tuitionRow.waiverPercent,
          installments: normalizeInstallments(tuitionRow.installments),
          syncedAt: tuitionRow.syncedAt.toISOString(),
        }
      : null,
    recentLogs: logs.map((l) => ({
      id: l.id,
      source: l.source,
      sections: Array.isArray(l.sections)
        ? l.sections.filter((s): s is string => typeof s === "string")
        : [],
      counts:
        l.counts && typeof l.counts === "object" && !Array.isArray(l.counts)
          ? (l.counts as UmsSyncCounts)
          : {},
      createdAt: l.createdAt.toISOString(),
    })),
    activeTokenExpiresAt: activeToken ? activeToken.expiresAt.toISOString() : null,
  };
}
