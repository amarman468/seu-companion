"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import {
  assertPageWritable,
  getLiveUiConfig,
  isFeatureEnabledForRole,
} from "@/lib/site-config";
import { DEFAULT_UI_CONFIG, type UiConfig } from "@/lib/site-config-types";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { formatDhakaDate } from "@/lib/timezone";
import { deleteStoredFile } from "@/lib/storage";
import { recordAdminAudit } from "@/lib/admin-audit";

const cuidSchema = z.string().cuid();

async function safeGetLiveUiConfig(): Promise<UiConfig> {
  try {
    if (typeof getLiveUiConfig === "function") {
      const cfg = await getLiveUiConfig();
      if (cfg?.modules?.toLet && cfg?.pageOverrides) return cfg;
    }
  } catch {
    // Fallback cleanly if site-config is mocked or unavailable
  }
  return DEFAULT_UI_CONFIG;
}

function safeRevalidateTag(tag: string) {
  try {
    revalidateTag(tag, { expire: 0 });
  } catch {
    // Ignore outside request context
  }
}

export interface ToLetPhotoDto {
  id: string;
  fileName: string;
  url: string;
  sortOrder: number;
}

export interface ToLetListingDto {
  id: string;
  posterId: string;
  listingMode: "OFFERING" | "WANTED";
  propertyType: string;
  genderPreference: string;
  title: string;
  description: string;
  area: string;
  addressHint: string | null;
  distanceToCampus: string | null;
  rentBdt: number;
  advanceBdt: number | null;
  utilitiesIncluded: boolean;
  availableFrom: string;
  seatsCount: number;
  amenities: string[];
  contactInfo: string;
  isBooked: boolean;
  isApproved: boolean;
  isMine: boolean;
  flaggedByMe: boolean;
  posterName: string;
  posterDept: string | null;
  posterBatch: string | null;
  photos: ToLetPhotoDto[];
  createdAt: string;
}

export async function getToLetListings() {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };

    const userId = authRes.user.id;
    const isAdmin = authRes.user.role === "ADMIN";

    const rows = await prisma.toLetListing.findMany({
      where: isAdmin
        ? {}
        : {
            OR: [{ isApproved: true }, { posterId: userId }],
          },
      orderBy: [{ isBooked: "asc" }, { createdAt: "desc" }],
      take: 200,
      include: {
        poster: {
          select: {
            name: true,
            batch: true,
            department: { select: { code: true } },
          },
        },
        photos: {
          orderBy: { sortOrder: "asc" },
          select: {
            id: true,
            fileName: true,
            sortOrder: true,
          },
        },
        flags: {
          where: { userId },
          select: { id: true },
        },
      },
    });

    const data: ToLetListingDto[] = rows.map((row) => ({
      id: row.id,
      posterId: row.posterId,
      listingMode: row.listingMode === "WANTED" ? "WANTED" : "OFFERING",
      propertyType: row.propertyType,
      genderPreference: row.genderPreference,
      title: row.title,
      description: row.description,
      area: row.area,
      addressHint: row.addressHint,
      distanceToCampus: row.distanceToCampus,
      rentBdt: row.rentBdt,
      advanceBdt: row.advanceBdt,
      utilitiesIncluded: row.utilitiesIncluded,
      availableFrom: row.availableFrom,
      seatsCount: row.seatsCount,
      amenities: row.amenities,
      contactInfo: row.contactInfo,
      isBooked: row.isBooked,
      isApproved: row.isApproved,
      isMine: isAdmin || row.posterId === userId,
      flaggedByMe: row.flags.length > 0,
      posterName: row.poster?.name || "SEU Student",
      posterDept: row.poster?.department?.code || null,
      posterBatch: row.poster?.batch || null,
      photos: row.photos.map((p) => ({
        id: p.id,
        fileName: p.fileName,
        url: `/api/to-let/photo/${p.id}`,
        sortOrder: p.sortOrder,
      })),
      createdAt: formatDhakaDate(row.createdAt),
    }));

    return { data };
  } catch (err) {
    console.error("Failed to fetch To-Let listings:", err);
    return { error: "Failed to load Campus To-Let listings." };
  }
}

export async function toggleToLetBooked(id: string, nextBooked?: boolean) {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };

    const isAdmin = authRes.user.role === "ADMIN";
    if (
      typeof isFeatureEnabledForRole === "function" &&
      !(await isFeatureEnabledForRole("toLet", authRes.user.role))
    ) {
      return { error: "Campus To-Let updates are temporarily paused by Campus Admin." };
    }
    if (typeof assertPageWritable === "function") {
      const readOnlyErr = await assertPageWritable(
        "/dashboard/to-let",
        authRes.user.role,
        "Campus To-Let"
      );
      if (readOnlyErr) return { error: readOnlyErr };
    }

    const ui = await safeGetLiveUiConfig();
    if (!isAdmin && ui.pageOverrides["/dashboard/to-let"]?.isReadOnly) {
      return { error: "Campus To-Let is currently set to read-only by Campus Admin." };
    }

    const parsedId = cuidSchema.safeParse(id);
    if (!parsedId.success) return { error: "Invalid listing ID." };

    const rl = await checkPersistentRateLimit(`tolet-update:${authRes.user.id}`, {
      maxRequests: 60,
      windowSeconds: 3600,
    });
    if (!rl.success) return { error: "Too many updates. Try again shortly." };

    const maxActive = ui.modules.toLet.maxActiveListingsPerUser;

    if (typeof prisma.$transaction === "function") {
      const txRes = await prisma.$transaction(async (tx) => {
        if (!isAdmin) {
          await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${authRes.user.id} FOR UPDATE`;
        }
        const existing = await tx.toLetListing.findUnique({
          where: { id: parsedId.data },
          select: { id: true, posterId: true, isBooked: true },
        });
        if (!existing) return { error: "Listing not found." };
        if (existing.posterId !== authRes.user.id && !isAdmin) {
          return { error: "You can only update your own listings." };
        }
        const targetBooked = typeof nextBooked === "boolean" ? nextBooked : !existing.isBooked;
        if (!isAdmin && existing.isBooked && !targetBooked) {
          const activeCount = await tx.toLetListing.count({
            where: { posterId: authRes.user.id, isBooked: false },
          });
          if (activeCount >= maxActive) {
            return {
              error: `You can have up to ${maxActive} active To-Let listings at a time. Mark another listing as booked first.`,
            };
          }
        }
        const updated = await tx.toLetListing.update({
          where: { id: existing.id },
          data: { isBooked: targetBooked },
          select: { isBooked: true },
        });
        return { isBooked: updated.isBooked, posterId: existing.posterId };
      });
      if ("error" in txRes && txRes.error) return { error: txRes.error };
      if (isAdmin && txRes.posterId !== authRes.user.id) {
        await recordAdminAudit({
          adminId: authRes.user.id,
          action: "TOLET_ADMIN_TOGGLE_BOOKED",
          targetType: "ToLetListing",
          targetId: parsedId.data,
          summary: `Marked To-Let listing ${txRes.isBooked ? "booked" : "available"}`,
          metadata: { posterId: txRes.posterId, isBooked: txRes.isBooked },
        });
      }
      safeRevalidateTag(CACHE_TAGS.toLet);
      revalidatePath("/dashboard/to-let");
      return { success: true, isBooked: txRes.isBooked };
    }

    const existing = await prisma.toLetListing.findUnique({
      where: { id: parsedId.data },
      select: { id: true, posterId: true, isBooked: true },
    });
    if (!existing) return { error: "Listing not found." };
    if (existing.posterId !== authRes.user.id && !isAdmin) {
      return { error: "You can only update your own listings." };
    }

    const targetBooked = typeof nextBooked === "boolean" ? nextBooked : !existing.isBooked;
    const updated = await prisma.toLetListing.update({
      where: { id: existing.id },
      data: { isBooked: targetBooked },
      select: { isBooked: true },
    });

    if (isAdmin && existing.posterId !== authRes.user.id) {
      await recordAdminAudit({
        adminId: authRes.user.id,
        action: "TOLET_ADMIN_TOGGLE_BOOKED",
        targetType: "ToLetListing",
        targetId: existing.id,
        summary: `Marked To-Let listing ${updated.isBooked ? "booked" : "available"}`,
        metadata: { posterId: existing.posterId, isBooked: updated.isBooked },
      });
    }

    safeRevalidateTag(CACHE_TAGS.toLet);
    revalidatePath("/dashboard/to-let");
    return { success: true, isBooked: updated.isBooked };
  } catch (err) {
    console.error("Failed to toggle To-Let booked status:", err);
    return { error: "Failed to update listing status." };
  }
}

export async function deleteToLetListing(id: string) {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };

    const isAdmin = authRes.user.role === "ADMIN";
    if (
      typeof isFeatureEnabledForRole === "function" &&
      !(await isFeatureEnabledForRole("toLet", authRes.user.role))
    ) {
      return { error: "Campus To-Let updates are temporarily paused by Campus Admin." };
    }
    if (typeof assertPageWritable === "function") {
      const readOnlyErr = await assertPageWritable(
        "/dashboard/to-let",
        authRes.user.role,
        "Campus To-Let"
      );
      if (readOnlyErr) return { error: readOnlyErr };
    }

    const ui = await safeGetLiveUiConfig();
    if (!isAdmin && ui.pageOverrides["/dashboard/to-let"]?.isReadOnly) {
      return { error: "Campus To-Let is currently set to read-only by Campus Admin." };
    }

    const parsedId = cuidSchema.safeParse(id);
    if (!parsedId.success) return { error: "Invalid listing ID." };

    const rl = await checkPersistentRateLimit(`tolet-delete:${authRes.user.id}`, {
      maxRequests: 30,
      windowSeconds: 3600,
    });
    if (!rl.success) return { error: "Too many delete requests. Try again shortly." };

    const existing = await prisma.toLetListing.findUnique({
      where: { id: parsedId.data },
      select: {
        id: true,
        posterId: true,
        photos: { select: { storageKey: true } },
      },
    });
    if (!existing) return { error: "Listing not found." };
    if (existing.posterId !== authRes.user.id && !isAdmin) {
      return { error: "You can only delete your own listings." };
    }

    await prisma.toLetListing.delete({ where: { id: existing.id } });

    if (isAdmin && existing.posterId !== authRes.user.id) {
      await recordAdminAudit({
        adminId: authRes.user.id,
        action: "TOLET_ADMIN_DELETE_LISTING",
        targetType: "ToLetListing",
        targetId: existing.id,
        summary: `Deleted To-Let listing by user ${existing.posterId}`,
        metadata: { posterId: existing.posterId },
      });
    }

    const keys = existing.photos
      .map((p) => p.storageKey)
      .filter((k): k is string => Boolean(k));
    if (keys.length > 0) {
      await Promise.allSettled(keys.map((key) => deleteStoredFile(key)));
    }

    safeRevalidateTag(CACHE_TAGS.toLet);
    revalidatePath("/dashboard/to-let");
    revalidatePath("/dashboard/admin");
    return { success: true };
  } catch (err) {
    console.error("Failed to delete To-Let listing:", err);
    return { error: "Failed to delete listing." };
  }
}

export async function flagToLetListing(id: string, rawReason?: string) {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };

    if (
      typeof isFeatureEnabledForRole === "function" &&
      !(await isFeatureEnabledForRole("toLet", authRes.user.role))
    ) {
      return { error: "Campus To-Let is temporarily paused by Campus Admin." };
    }
    if (typeof assertPageWritable === "function") {
      const readOnlyErr = await assertPageWritable(
        "/dashboard/to-let",
        authRes.user.role,
        "Campus To-Let"
      );
      if (readOnlyErr) return { error: readOnlyErr };
    }

    const parsedId = cuidSchema.safeParse(id);
    if (!parsedId.success) return { error: "Invalid listing ID." };

    const reason =
      typeof rawReason === "string" ? rawReason.trim().slice(0, 240) || null : null;

    const rl = await checkPersistentRateLimit(`tolet-flag:${authRes.user.id}`, {
      maxRequests: 20,
      windowSeconds: 3600,
    });
    if (!rl.success) return { error: "Report limit reached. Try again later." };

    const listing = await prisma.toLetListing.findUnique({
      where: { id: parsedId.data },
      select: { id: true, posterId: true, isApproved: true },
    });
    if (!listing || !listing.isApproved) return { error: "Listing not found." };
    if (listing.posterId === authRes.user.id) {
      return { error: "You cannot report your own listing." };
    }

    const existingFlag = await prisma.toLetFlag.findUnique({
      where: {
        listingId_userId: { listingId: listing.id, userId: authRes.user.id },
      },
      select: { id: true },
    });
    if (existingFlag) {
      return { error: "You have already reported this listing." };
    }

    await prisma.toLetFlag.create({
      data: {
        listingId: listing.id,
        userId: authRes.user.id,
        reason,
      },
    });
    await prisma.toLetListing.update({
      where: { id: listing.id },
      data: { isFlagged: true },
    });

    revalidatePath("/dashboard/admin");
    return { success: true };
  } catch (err) {
    console.error("Failed to flag To-Let listing:", err);
    return { error: "Failed to submit report." };
  }
}
