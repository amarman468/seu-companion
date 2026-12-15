import { unstable_cache } from "next/cache";
import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import { hasActiveMembership } from "@/lib/membership";
import { CACHE_TAGS } from "@/lib/cache-tags";
import {
  isPlaceholderCourse,
  normalizeCourseCodeKey,
  normalizeFacultyNameKey,
  resolveProgramDepartmentCode,
  type CourseFacultyReviewDetail,
  type CourseFacultyReviewItem,
  type PublicCourseFacultyEntry,
  type PublicFacultyOption,
  type ViewerAccessLevel,
} from "@/lib/course-faculty-utils";

export {
  isPlaceholderCourse,
  normalizeCourseCodeKey,
  normalizeFacultyNameKey,
  resolveProgramDepartmentCode,
  type CourseFacultyReviewDetail,
  type CourseFacultyReviewItem,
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
