import { unstable_cache } from "next/cache";
import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import { hasActiveMembership } from "@/lib/membership";
import { CACHE_TAGS } from "@/lib/cache-tags";
import {
  normalizeCourseCodeKey,
  normalizeFacultyNameKey,
  type CourseFacultyReviewDetail,
  type CourseFacultyReviewItem,
  type PublicCourseFacultyEntry,
  type PublicFacultyOption,
  type ViewerAccessLevel,
} from "@/lib/course-faculty-utils";

export {
  normalizeCourseCodeKey,
  normalizeFacultyNameKey,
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
    if (!user || user.isBanned) return "guest";
    return hasActiveMembership(user.role, user.membershipStatus, user.membershipExpiresAt)
      ? "active"
      : "unpaid";
  } catch {
    return "guest";
  }
}

export const getPublicFacultyPickerList = unstable_cache(
  async (): Promise<PublicFacultyOption[]> => {
    try {
      const rows = await prisma.faculty.findMany({
        select: {
          id: true,
          name: true,
          initials: true,
          designation: true,
          departments: { select: { code: true } },
        },
        orderBy: { name: "asc" },
        take: 700,
      });

      return rows.map((r) => ({
        id: r.id,
        name: r.name,
        initials: r.initials,
        designation: r.designation || "Faculty Member",
        departments: r.departments.map((d) => d.code),
      }));
    } catch {
      return [];
    }
  },
  ["public-faculty-picker-list-v1"],
  { tags: [CACHE_TAGS.faculty], revalidate: 300 }
);

/**
 * Public-safe crowdsourced course -> faculty mapping.
 * Intentionally omits star ratings and review text so paid Student Pass content
 * is never leaked in public HTML props.
 */
export const getPublicCourseFacultyMap = unstable_cache(
  async (): Promise<Record<string, PublicCourseFacultyEntry[]>> => {
    try {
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
        if (!key) continue;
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
    } catch {
      return {};
    }
  },
  ["public-course-faculty-map-v1"],
  { tags: [CACHE_TAGS.courseFaculty, CACHE_TAGS.faculty], revalidate: 300 }
);
