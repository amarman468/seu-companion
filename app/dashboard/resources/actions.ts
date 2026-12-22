"use server";

import prisma from "@/lib/prisma";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { z } from "zod";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { isFeatureEnabledForRole } from "@/lib/site-config";
import { revalidatePath } from "next/cache";
import { normalizeDisplayCourseCode } from "@/lib/course-faculty-utils";

const cuidSchema = z.string().cuid();
const deptFilterSchema = z.string().trim().max(20).optional();

function isSafeReadResourceUrl(rawUrl: string): boolean {
  if (/^\/uploads\/[a-zA-Z0-9/_.-]+$/.test(rawUrl) && !rawUrl.includes("..")) {
    return true;
  }
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function isSafeSubmittedHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export async function getResources(departmentCode?: string) {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };

    const parsedDept = deptFilterSchema.safeParse(departmentCode);
    if (!parsedDept.success) return { error: "Invalid department filter" };

    const whereClause: { isApproved: boolean; department?: { code: string } } = {
      isApproved: true,
    };

    if (parsedDept.data && parsedDept.data !== "ALL" && parsedDept.data !== "all") {
      whereClause.department = { code: parsedDept.data };
    }

    const resources = await prisma.resource.findMany({
      where: whereClause,
      include: {
        department: { select: { code: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    return {
      data: resources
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
        })),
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

    if (!(await isFeatureEnabledForRole("resources", authRes.user.role))) {
      return { error: "Resource uploads are temporarily paused by the administrator." };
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

    return { success: true };
  } catch {
    return { error: "Failed to process download" };
  }
}
