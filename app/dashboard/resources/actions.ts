"use server";

import type { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { z } from "zod";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { assertPageWritable, isFeatureEnabledForRole } from "@/lib/site-config";
import { revalidatePath } from "next/cache";
import { normalizeDisplayCourseCode } from "@/lib/course-faculty-utils";

const cuidSchema = z.string().cuid();
const deptFilterSchema = z.string().trim().max(20).optional();
const fileTypeFilterSchema = z.enum(["all", "pdf", "doc", "video", "link"]).optional();

function isPrivateOrLoopbackHost(host: string): boolean {
  const h = host.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    !h ||
    h === "localhost" ||
    h.endsWith(".localhost") ||
    h.endsWith(".local") ||
    h.endsWith(".internal") ||
    !h.includes(".") ||
    h.includes(":")
  ) {
    return true;
  }
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(h)) {
    return true;
  }
  return false;
}

function isSafeSubmittedHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    if (isPrivateOrLoopbackHost(parsed.hostname)) return false;
    return true;
  } catch {
    return false;
  }
}

function isSafeReadResourceUrl(rawUrl: string): boolean {
  if (/^\/uploads\/[a-zA-Z0-9/_.-]+$/.test(rawUrl) && !rawUrl.includes("..")) {
    return true;
  }
  return isSafeSubmittedHttpsUrl(rawUrl);
}

export interface GetResourcesParams {
  departmentCode?: string;
  query?: string;
  fileType?: string;
  cursor?: string;
  limit?: number;
}

export async function getResources(
  departmentOrParams?: string | GetResourcesParams,
  extraOptions?: Omit<GetResourcesParams, "departmentCode">
) {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };

    if (
      typeof isFeatureEnabledForRole === "function" &&
      !(await isFeatureEnabledForRole("resources", authRes.user.role))
    ) {
      return { error: "Study Resources is temporarily paused by the administrator." };
    }

    const params: GetResourcesParams =
      typeof departmentOrParams === "string"
        ? { departmentCode: departmentOrParams, ...extraOptions }
        : { ...(departmentOrParams ?? {}), ...extraOptions };

    const parsedDept = deptFilterSchema.safeParse(params.departmentCode);
    if (!parsedDept.success) return { error: "Invalid department filter" };

    const parsedType = fileTypeFilterSchema.safeParse(params.fileType?.trim().toLowerCase());
    if (params.fileType && !parsedType.success) {
      return { error: "Invalid file type filter" };
    }

    const rawLimit = params.limit ?? 40;
    const take = Math.max(1, Math.min(100, Number.isFinite(rawLimit) ? Math.floor(rawLimit) : 40));

    const whereClause: Prisma.ResourceWhereInput = {
      isApproved: true,
    };

    if (parsedDept.data && parsedDept.data !== "ALL" && parsedDept.data !== "all") {
      whereClause.department = { code: parsedDept.data };
    }

    if (parsedType.data && parsedType.data !== "all") {
      whereClause.fileType = parsedType.data;
    }

    const rawQuery = params.query?.trim().slice(0, 100);
    if (rawQuery) {
      const searchRl = await checkPersistentRateLimit(`resources-search:${authRes.user.id}`, {
        maxRequests: 60,
        windowSeconds: 60,
      });
      if (!searchRl.success) {
        return { error: "Too many search requests. Please try again shortly." };
      }
      whereClause.OR = [
        { title: { contains: rawQuery, mode: "insensitive" } },
        { courseCode: { contains: rawQuery, mode: "insensitive" } },
        { description: { contains: rawQuery, mode: "insensitive" } },
      ];
    }

    const parsedCursor = params.cursor ? cuidSchema.safeParse(params.cursor) : null;
    const validCursor = parsedCursor?.success ? parsedCursor.data : undefined;

    const [resources, totalCount] = await Promise.all([
      prisma.resource.findMany({
        where: whereClause,
        include: {
          department: { select: { code: true } },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: take + 1,
        ...(validCursor ? { cursor: { id: validCursor }, skip: 1 } : {}),
      }),
      typeof prisma.resource.count === "function"
        ? prisma.resource.count({ where: whereClause })
        : Promise.resolve(-1),
    ]);

    const hasMore = resources.length > take;
    const pageRows = hasMore ? resources.slice(0, take) : resources;
    const nextCursor = hasMore ? (pageRows[pageRows.length - 1]?.id ?? null) : null;

    const safeData = pageRows
      .filter((r) => isSafeReadResourceUrl(r.fileUrl))
      .map((r) => ({
        id: r.id,
        title: r.title,
        description: r.description || "",
        course: r.courseCode || "General",
        department: r.department?.code || "General",
        type: r.fileType as "pdf" | "doc" | "video" | "link",
        url: r.fileUrl,
        downloads: r.downloadCount,
        rating: r.rating,
      }));

    return {
      data: safeData,
      nextCursor,
      totalCount: totalCount >= 0 ? totalCount : safeData.length,
    };
  } catch (err) {
    console.error("Failed to fetch resources:", err);
    return { error: "Failed to fetch resources" };
  }
}

const createResourceSchema = z.object({
  title: z.string().trim().min(3, "Title must be at least 3 characters").max(150),
  description: z.string().trim().max(1000).optional(),
  courseCode: z.string().trim().max(20).optional(),
  departmentCode: z.string().trim().max(20).optional(),
  fileType: z.enum(["pdf", "doc", "video", "link"]).default("link"),
  fileUrl: z
    .string()
    .trim()
    .max(2000)
    .refine(isSafeSubmittedHttpsUrl, { message: "Please enter a valid https:// resource URL" }),
});

export async function createResource(rawData: z.infer<typeof createResourceSchema>) {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };

    if (
      typeof isFeatureEnabledForRole === "function" &&
      !(await isFeatureEnabledForRole("resources", authRes.user.role))
    ) {
      return { error: "Resource uploads are temporarily paused by the administrator." };
    }

    if (typeof assertPageWritable === "function") {
      const readOnlyErr = await assertPageWritable(
        "/dashboard/resources",
        authRes.user.role,
        "Study Resources"
      );
      if (readOnlyErr) return { error: readOnlyErr };
    }

    const parsed = createResourceSchema.safeParse(rawData);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message || "Invalid resource details" };
    }

    const rl = await checkPersistentRateLimit(`create-resource:${authRes.user.id}`, {
      maxRequests: 10,
      windowSeconds: 3600,
    });
    if (!rl.success) {
      return { error: "Too many submissions. Please try again later." };
    }

    let departmentId: string | null = null;
    if (parsed.data.departmentCode && parsed.data.departmentCode !== "all") {
      const dept = await prisma.department.findUnique({
        where: { code: parsed.data.departmentCode },
      });
      if (dept) departmentId = dept.id;
    }

    // Live DB-verified role prevents stale JWT admin auto-approval bypass
    const isAdmin = authRes.user.role === "ADMIN";

    await prisma.resource.create({
      data: {
        userId: authRes.user.id,
        title: parsed.data.title,
        description: parsed.data.description || null,
        courseCode: parsed.data.courseCode
          ? normalizeDisplayCourseCode(parsed.data.courseCode).slice(0, 20)
          : null,
        departmentId,
        fileUrl: parsed.data.fileUrl,
        fileType: parsed.data.fileType,
        isApproved: isAdmin,
      },
    });

    revalidatePath("/dashboard/resources");
    revalidatePath("/dashboard/admin");
    return { success: true, pendingModeration: !isAdmin };
  } catch (err) {
    console.error("Failed to create resource:", err);
    return { error: "Failed to share resource" };
  }
}

export async function downloadResource(id: string) {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };

    if (
      typeof isFeatureEnabledForRole === "function" &&
      !(await isFeatureEnabledForRole("resources", authRes.user.role))
    ) {
      return { error: "Study Resources is temporarily paused by the administrator." };
    }

    const parsedId = cuidSchema.safeParse(id);
    if (!parsedId.success) return { error: "Resource not found" };

    const existing = await prisma.resource.findUnique({
      where: { id: parsedId.data },
      select: { isApproved: true, fileUrl: true },
    });

    if (!existing || !existing.isApproved || !isSafeReadResourceUrl(existing.fileUrl)) {
      return { error: "Resource not found" };
    }

    // Deduplicate download counter increments per user/resource per hour
    const rl = await checkPersistentRateLimit(`dl:${authRes.user.id}:${parsedId.data}`, {
      maxRequests: 1,
      windowSeconds: 3600,
    });

    if (rl.success) {
      await prisma.resource.update({
        where: { id: parsedId.data },
        data: { downloadCount: { increment: 1 } },
      });
      revalidatePath("/dashboard/resources");
    }

    return { success: true, counted: rl.success };
  } catch {
    return { error: "Failed to process download" };
  }
}
