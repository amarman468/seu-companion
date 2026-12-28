import "server-only";
import { unstable_cache } from "next/cache";
import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import { hasActiveMembership } from "@/lib/membership";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { SEU_DEPARTMENTS } from "@/lib/constants";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import {
  canSafelyUpgradeInitials,
  extractCanonicalCourseCode,
  inferDepartmentCodeFromCourseCode,
  isEligibleForAutoCreateFaculty,
  isPlaceholderCourse,
  normalizeCourseCodeKey,
  normalizeDisplayCourseCode,
  normalizeFacultyNameKey,
  parseFacultyLabel,
  resolveProgramDepartmentCode,
  stripCourseSectionSuffix,
  type CourseFacultyReviewDetail,
  type CourseFacultyReviewItem,
  type ParsedFacultyLabel,
  type PublicCourseFacultyEntry,
  type PublicFacultyOption,
  type ViewerAccessLevel,
} from "@/lib/course-faculty-utils";

export {
  canSafelyUpgradeInitials,
  extractCanonicalCourseCode,
  inferDepartmentCodeFromCourseCode,
  isEligibleForAutoCreateFaculty,
  isPlaceholderCourse,
  normalizeCourseCodeKey,
  normalizeDisplayCourseCode,
  normalizeFacultyNameKey,
  parseFacultyLabel,
  resolveProgramDepartmentCode,
  stripCourseSectionSuffix,
  type CourseFacultyReviewDetail,
  type CourseFacultyReviewItem,
  type ParsedFacultyLabel,
  type PublicCourseFacultyEntry,
  type PublicFacultyOption,
  type ViewerAccessLevel,
};

export async function getViewerAccessLevel(): Promise<ViewerAccessLevel> {
  try {
    const session = await auth();
    if (!session?.user?.id) return "guest";
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { role: true, isBanned: true, membershipStatus: true, membershipExpiresAt: true },
    });
    if (!user || user.isBanned || user.role === "DRIVER") return "guest";
    return hasActiveMembership(user.role, user.membershipStatus, user.membershipExpiresAt)
      ? "active"
      : "unpaid";
  } catch {
    return "guest";
  }
}

const getCachedPublicFacultyPickerList = unstable_cache(
  async (): Promise<PublicFacultyOption[]> => {
    const rows = await prisma.faculty.findMany({
      select: {
        id: true,
        name: true,
        initials: true,
        designation: true,
        departments: { select: { code: true } },
      },
      orderBy: { name: "asc" },
      take: 2000,
    });

    if (rows.length === 0) {
      throw new Error("Empty faculty directory — avoid caching empty result");
    }

    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      initials: r.initials,
      designation: r.designation || "Faculty Member",
      departments: r.departments.map((d) => d.code),
    }));
  },
  ["public-faculty-picker-list-v2"],
  { tags: [CACHE_TAGS.faculty], revalidate: 300 }
);

export async function getPublicFacultyPickerList(): Promise<PublicFacultyOption[]> {
  try {
    return await getCachedPublicFacultyPickerList();
  } catch {
    return [];
  }
}

/**
 * Public-safe crowdsourced course -> faculty mapping.
 * Intentionally omits star ratings and review text so paid Student Pass content
 * is never leaked in public HTML props.
 */
const getCachedPublicCourseFacultyMap = unstable_cache(
  async (): Promise<Record<string, PublicCourseFacultyEntry[]>> => {
    const mappings = await prisma.courseFacultyMapping.findMany({
      include: {
        faculty: {
          select: {
            id: true,
            name: true,
            initials: true,
            designation: true,
            totalReviews: true,
            departments: { select: { code: true } },
          },
        },
      },
      orderBy: [{ reportCount: "desc" }, { lastReportedAt: "desc" }],
      take: 5000,
    });

    const out: Record<string, PublicCourseFacultyEntry[]> = {};
    for (const m of mappings) {
      const key = normalizeCourseCodeKey(m.courseCode);
      if (!key || isPlaceholderCourse(key)) continue;
      const list = out[key] ?? [];
      if (list.length >= 10) continue;
      list.push({
        facultyId: m.faculty.id,
        name: m.faculty.name,
        initials: m.faculty.initials,
        designation: m.faculty.designation || "Faculty Member",
        department: m.faculty.departments.map((d) => d.code).join(", ") || "SEU",
        reportCount: m.reportCount,
        totalReviews: m.faculty.totalReviews,
      });
      out[key] = list;
    }

    return out;
  },
  ["public-course-faculty-map-v2"],
  { tags: [CACHE_TAGS.courseFaculty, CACHE_TAGS.faculty], revalidate: 300 }
);

export async function getPublicCourseFacultyMap(): Promise<
  Record<string, PublicCourseFacultyEntry[]>
> {
  try {
    return await getCachedPublicCourseFacultyMap();
  } catch {
    return {};
  }
}

export interface ScheduleFacultySyncInput {
  courseCode: string;
  faculty?: string | null;
}

export interface ScheduleFacultySyncResult {
  createdFaculty: number;
  enrichedFaculty: number;
  mappingsAdded: number;
}

type FacultyIndexRow = {
  id: string;
  name: string;
  initials: string | null;
  departments: Array<{ id: string; code: string }>;
};

const BANNED_AUTO_CREATE_WORDS = new Set([
  "admin",
  "administrator",
  "adjunct",
  "anonymous",
  "class",
  "course",
  "demo",
  "dummy",
  "exam",
  "faculty",
  "fake",
  "final",
  "guest",
  "http",
  "https",
  "instructor",
  "lab",
  "lecturer",
  "midterm",
  "none",
  "null",
  "professor",
  "quiz",
  "room",
  "sample",
  "schedule",
  "section",
  "seu",
  "spam",
  "staff",
  "student",
  "tba",
  "tbd",
  "teacher",
  "test",
  "testing",
  "undefined",
  "unknown",
  "visiting",
  "www",
]);

function isPlausibleAutoCreateFacultyName(name: string): boolean {
  const trimmed = String(name || "").trim();
  if (!trimmed || trimmed.length < 7 || trimmed.length > 80) return false;
  if (/\d/.test(trimmed)) return false;
  if (
    /https?:\/\/|www\.|[@/\\<>{};=]|\b[a-z0-9-]+\.(?:com|net|org|edu|bd|io|gov|xyz|info)\b/i.test(
      trimmed
    )
  ) {
    return false;
  }
  const normalized = normalizeFacultyNameKey(trimmed);
  const words = normalized.split(/\s+/).filter(Boolean);
  if (words.some((w) => BANNED_AUTO_CREATE_WORDS.has(w))) return false;
  const realAlphaWords = words.filter((w) => /^[a-z]{3,}$/.test(w));
  return realAlphaWords.length >= 2;
}

/**
 * Ingests real SEU faculty details (`[GMRN] Gazi Maliha Raisa Noor`, `Dr. Name (MAI)`,
 * or full names / unambiguous initials) and course-faculty pairs discovered when students
 * import or save Exam Routine or Class Routine schedules.
 *
 * - Matches existing Faculty rows by normalized full name (or unambiguous initials).
 * - Backfills missing initials and safely upgrades naive seeded initials (e.g. SKD -> SKDA)
 *   when explicit UMS bracketed initials accompany a matching full name.
 * - Creates missing Faculty entries (rate-limited per user, requiring a verified full name)
 *   linked to the course's inferred SEU department.
 * - Upserts CourseFacultyMapping deduplicated per user + course + faculty per 30 days.
 */
export async function ingestCourseFacultyFromSchedules(
  userId: string,
  entries: ScheduleFacultySyncInput[]
): Promise<ScheduleFacultySyncResult> {
  const empty: ScheduleFacultySyncResult = {
    createdFaculty: 0,
    enrichedFaculty: 0,
    mappingsAdded: 0,
  };
  if (!userId || !Array.isArray(entries) || entries.length === 0) {
    return empty;
  }

  // Parse & deduplicate batch before touching the database
  const uniquePairs: Array<{
    rootCode: string;
    deptCode: string | null;
    parsed: ParsedFacultyLabel;
  }> = [];
  const seenKeys = new Set<string>();

  for (const entry of entries.slice(0, 60)) {
    const rootCode = extractCanonicalCourseCode(entry.courseCode);
    if (!rootCode) continue;
    const parsed = parseFacultyLabel(entry.faculty);
    if (!parsed) continue;
    const nameKey = parsed.name ? normalizeFacultyNameKey(parsed.name) : "";
    const pairKey = `${rootCode}|${nameKey}|${parsed.initials || ""}`;
    if (seenKeys.has(pairKey)) continue;
    seenKeys.add(pairKey);
    uniquePairs.push({
      rootCode,
      deptCode: inferDepartmentCodeFromCourseCode(rootCode),
      parsed,
    });
  }

  if (uniquePairs.length === 0) {
    return empty;
  }

  const existingFaculty = await prisma.faculty.findMany({
    select: {
      id: true,
      name: true,
      initials: true,
      departments: { select: { id: true, code: true } },
    },
    orderBy: { name: "asc" },
    take: 2000,
  });

  const byNormName = new Map<string, FacultyIndexRow>();
  const byInitials = new Map<string, FacultyIndexRow[]>();

  const indexRow = (row: FacultyIndexRow) => {
    const norm = normalizeFacultyNameKey(row.name);
    if (norm.length >= 3 && !byNormName.has(norm)) {
      byNormName.set(norm, row);
    }
    if (row.initials) {
      const code = row.initials.trim().toUpperCase();
      if (code) {
        const list = byInitials.get(code) ?? [];
        if (!list.some((r) => r.id === row.id)) {
          list.push(row);
          byInitials.set(code, list);
        }
      }
    }
  };

  for (const row of existingFaculty) {
    indexRow(row);
  }

  const deptIdCache = new Map<string, string>();
  const resolveDepartmentId = async (deptCode: string | null): Promise<string | null> => {
    if (!deptCode) return null;
    const cached = deptIdCache.get(deptCode);
    if (cached) return cached;
    const meta = SEU_DEPARTMENTS.find((d) => d.code === deptCode);
    if (!meta) return null;
    const deptRow = await prisma.department.upsert({
      where: { code: meta.code },
      update: {},
      create: { code: meta.code, name: meta.name, school: meta.school },
      select: { id: true },
    });
    deptIdCache.set(deptCode, deptRow.id);
    return deptRow.id;
  };

  let createdFaculty = 0;
  let enrichedFaculty = 0;
  let mappingsAdded = 0;
  const actorKey = `u:${userId}`;

  for (const { rootCode, deptCode, parsed } of uniquePairs) {
    let target: FacultyIndexRow | undefined;

    if (parsed.name) {
      const targetNorm = normalizeFacultyNameKey(parsed.name);
      target = byNormName.get(targetNorm);
    } else if (parsed.initials) {
      const candidates = byInitials.get(parsed.initials) ?? [];
      if (candidates.length === 1) {
        target = candidates[0];
      } else if (candidates.length > 1 && deptCode) {
        const deptFiltered = candidates.filter((f) =>
          f.departments.some((d) => d.code === deptCode)
        );
        if (deptFiltered.length === 1) {
          target = deptFiltered[0];
        }
      }
    }

    if (target) {
      // Enrich missing or naive seeded initials when explicit UMS initials match the full name
      const shouldUpdateInitials = Boolean(
        parsed.name &&
          parsed.initials &&
          (parsed.hasExplicitInitials || !target.initials) &&
          canSafelyUpgradeInitials(target.name, target.initials, parsed.initials)
      );
      const shouldConnectDept = Boolean(deptCode && target.departments.length === 0);

      if (shouldUpdateInitials || shouldConnectDept) {
        const deptId = shouldConnectDept ? await resolveDepartmentId(deptCode) : null;
        if (shouldUpdateInitials || deptId) {
          const updated = await prisma.faculty.update({
            where: { id: target.id },
            data: {
              ...(shouldUpdateInitials && parsed.initials ? { initials: parsed.initials } : {}),
              ...(deptId ? { departments: { connect: { id: deptId } } } : {}),
            },
            select: {
              id: true,
              name: true,
              initials: true,
              departments: { select: { id: true, code: true } },
            },
          });
          target.initials = updated.initials;
          target.departments = updated.departments;
          indexRow(target);
          enrichedFaculty++;
        }
      }
    } else if (
      parsed.name &&
      isEligibleForAutoCreateFaculty(parsed.name) &&
      isPlausibleAutoCreateFacultyName(parsed.name)
    ) {
      const createRate = await checkPersistentRateLimit(`cf-auto-fac:${actorKey}`, {
        maxRequests: 5,
        windowSeconds: 24 * 60 * 60,
      });
      if (createRate.success) {
        const deptId = await resolveDepartmentId(deptCode);
        const safeInitials =
          parsed.initials && canSafelyUpgradeInitials(parsed.name, null, parsed.initials)
            ? parsed.initials
            : null;
        const created = await prisma.faculty.create({
          data: {
            name: parsed.name,
            initials: safeInitials,
            designation: "Faculty Member",
            ...(deptId ? { departments: { connect: { id: deptId } } } : {}),
          },
          select: {
            id: true,
            name: true,
            initials: true,
            departments: { select: { id: true, code: true } },
          },
        });
        target = created;
        indexRow(created);
        createdFaculty++;
      }
    }

    if (!target) continue;

    // Record crowdsourced CourseFacultyMapping (deduped 1 per user + course + faculty per 30 days)
    const dedupe = await checkPersistentRateLimit(
      `cf-dedupe:${actorKey}:${rootCode}:${target.id}`,
      { maxRequests: 1, windowSeconds: 30 * 24 * 60 * 60 }
    );
    if (!dedupe.success) continue;

    await prisma.courseFacultyMapping.upsert({
      where: {
        courseCode_facultyId: {
          courseCode: rootCode,
          facultyId: target.id,
        },
      },
      update: {
        reportCount: { increment: 1 },
        lastReportedAt: new Date(),
      },
      create: {
        courseCode: rootCode,
        facultyId: target.id,
        reportCount: 1,
      },
    });
    mappingsAdded++;
  }

  return { createdFaculty, enrichedFaculty, mappingsAdded };
}

export function isValidRealCourseCode(raw: string): boolean {
  const norm = normalizeCourseCodeKey(raw);
  if (norm.length < 4 || norm.length > 16) return false;
  if (isPlaceholderCourse(raw)) return false;
  // Real SEU course codes always contain letters + digits (e.g. CSE2101, BPH1102L, MAT101)
  return /^[A-Z]{2,6}\d{2,4}[A-Z]?$/.test(norm);
}

/**
 * Server-only helper (NEVER export from a "use server" module) that upserts a
 * CourseFacultyMapping deduplicated per (actorKey, courseCode, facultyId) for 30 days.
 */
export async function recordMappingWithDedupe(
  actorKey: string,
  courseCode: string,
  facultyId: string,
  programId?: string
): Promise<{ counted: boolean }> {
  const normalizedCode = normalizeCourseCodeKey(courseCode);
  if (!normalizedCode || !isValidRealCourseCode(normalizedCode)) return { counted: false };

  const dedupe = await checkPersistentRateLimit(
    `cf-dedupe:${actorKey}:${normalizedCode}:${facultyId}`,
    { maxRequests: 1, windowSeconds: 30 * 24 * 60 * 60 }
  );
  if (!dedupe.success) {
    return { counted: false };
  }

  await prisma.courseFacultyMapping.upsert({
    where: {
      courseCode_facultyId: {
        courseCode: normalizedCode,
        facultyId,
      },
    },
    update: {
      reportCount: { increment: 1 },
      lastReportedAt: new Date(),
      ...(programId ? { programId } : {}),
    },
    create: {
      courseCode: normalizedCode,
      facultyId,
      programId: programId || null,
      reportCount: 1,
    },
  });

  return { counted: true };
}
