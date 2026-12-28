"use server";

import prisma from "@/lib/prisma";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { isFeatureEnabledForRole, getLiveUiConfig } from "@/lib/site-config";
import { DEFAULT_UI_CONFIG, type UiConfig } from "@/lib/site-config-types";
import { formatDhakaDate } from "@/lib/timezone";
import { recordAdminAudit } from "@/lib/admin-audit";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";

async function safeGetLiveUiConfig(): Promise<UiConfig> {
  try {
    if (typeof getLiveUiConfig === "function") {
      const cfg = await getLiveUiConfig();
      if (cfg?.modules && cfg?.pageOverrides) return cfg;
    }
  } catch {
    // Fallback gracefully if site-config is mocked or temporarily unavailable
  }
  return DEFAULT_UI_CONFIG;
}

const CATEGORIES = [
  "Books & Notes",
  "Electronics & Lab Gear",
  "Digital Services",
  "Room & Hostel",
  "Other",
] as const;

const CONDITIONS = ["New", "Like New", "Used", "Service"] as const;

const cuidSchema = z.string().cuid();

function isSafePublicHttpsUrl(val: string): boolean {
  try {
    const parsed = new URL(val);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === "localhost" ||
      host.endsWith(".local") ||
      host.endsWith(".internal") ||
      host.endsWith(".localhost") ||
      !host.includes(".") ||
      host.startsWith("[") ||
      /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

const createItemSchema = z.object({
  title: z.string().trim().min(3, "Title must be at least 3 characters.").max(100),
  description: z.string().trim().min(10, "Add a short description (at least 10 chars).").max(1200),
  priceBdt: z.coerce
    .number()
    .int("Price must be a whole number in BDT.")
    .min(0, "Price cannot be negative.")
    .max(500_000, "Price cannot exceed ৳500,000."),
  category: z.enum(CATEGORIES),
  condition: z.enum(CONDITIONS),
  shopName: z.string().trim().max(60).optional().default(""),
  contactInfo: z
    .string()
    .trim()
    .min(5, "Add phone, WhatsApp, or Messenger contact info.")
    .max(120),
  imageUrl: z
    .string()
    .trim()
    .max(600)
    .optional()
    .default("")
    .refine((val) => !val || isSafePublicHttpsUrl(val), {
      message: "Image URL must be a valid public https:// domain link",
    }),
});

export interface MarketplaceItemDto {
  id: string;
  sellerId: string;
  title: string;
  description: string;
  priceBdt: number;
  category: string;
  condition: string;
  shopName: string | null;
  contactInfo: string;
  imageUrl: string | null;
  isSold: boolean;
  isMine: boolean;
  sellerName: string;
  sellerDept: string | null;
  sellerBatch: string | null;
  createdAt: string;
}

export async function getMarketplaceItems() {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };

    if (
      typeof isFeatureEnabledForRole === "function" &&
      !(await isFeatureEnabledForRole("campusMart", authRes.user.role))
    ) {
      return { error: "Campus Mart is temporarily paused by the administrator." };
    }

    const userId = authRes.user.id;
    const isAdmin = authRes.user.role === "ADMIN";

    const items = await prisma.marketplaceItem.findMany({
      where: { isApproved: true, seller: { isBanned: false } },
      orderBy: [{ isSold: "asc" }, { createdAt: "desc" }],
      take: 200,
      include: {
        seller: {
          select: {
            name: true,
            batch: true,
            department: { select: { code: true } },
          },
        },
      },
    });

    const data: MarketplaceItemDto[] = items.map((item) => ({
      id: item.id,
      sellerId: item.sellerId,
      title: item.title,
      description: item.description,
      priceBdt: item.priceBdt,
      category: item.category,
      condition: item.condition,
      shopName: item.shopName,
      contactInfo: item.contactInfo,
      imageUrl: item.imageUrl,
      isSold: item.isSold,
      isMine: isAdmin || item.sellerId === userId,
      sellerName: item.seller?.name || "SEU Student",
      sellerDept: item.seller?.department?.code || null,
      sellerBatch: item.seller?.batch || null,
      createdAt: formatDhakaDate(item.createdAt),
    }));

    return { data };
  } catch (err) {
    console.error("Failed to fetch marketplace items:", err);
    return { error: "Failed to load SEU Campus Mart listings." };
  }
}

export async function createMarketplaceItem(raw: unknown) {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };

    const isAdmin = authRes.user.role === "ADMIN";

    if (
      typeof isFeatureEnabledForRole === "function" &&
      !(await isFeatureEnabledForRole("campusMart", authRes.user.role))
    ) {
      return { error: "Campus Mart listings are temporarily paused by the administrator." };
    }

    const ui = await safeGetLiveUiConfig();
    if (!isAdmin && ui.pageOverrides["/dashboard/mart"]?.isReadOnly) {
      return { error: "Campus Mart is currently set to read-only by Campus Admin." };
    }

    const parsed = createItemSchema.safeParse(raw);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message || "Invalid listing details." };
    }

    const rl = await checkPersistentRateLimit(`mart-post:${authRes.user.id}`, {
      maxRequests: 10,
      windowSeconds: 86_400,
    });
    if (!rl.success) {
      return { error: "Daily listing limit reached (10/day). Try again tomorrow." };
    }

    const maxActive = ui.modules.mart.maxActiveListingsPerUser;
    if (typeof prisma.$transaction === "function") {
      const txRes = await prisma.$transaction(async (tx) => {
        if (!isAdmin) {
          await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${authRes.user.id} FOR UPDATE`;
          const activeCount = await tx.marketplaceItem.count({
            where: { sellerId: authRes.user.id, isSold: false },
          });
          if (activeCount >= maxActive) {
            return {
              error: `You can have up to ${maxActive} active listings at a time. Mark older listings as sold or delete them first.`,
            };
          }
        }
        await tx.marketplaceItem.create({
          data: {
            sellerId: authRes.user.id,
            title: parsed.data.title,
            description: parsed.data.description,
            priceBdt: parsed.data.priceBdt,
            category: parsed.data.category,
            condition: parsed.data.condition,
            shopName: parsed.data.shopName || null,
            contactInfo: parsed.data.contactInfo,
            imageUrl: parsed.data.imageUrl || null,
          },
        });
        return { ok: true as const };
      });
      if ("error" in txRes && txRes.error) return { error: txRes.error };
    } else {
      if (!isAdmin && typeof prisma.marketplaceItem.count === "function") {
        const activeCount = await prisma.marketplaceItem.count({
          where: { sellerId: authRes.user.id, isSold: false },
        });
        if (activeCount >= maxActive) {
          return {
            error: `You can have up to ${maxActive} active listings at a time. Mark older listings as sold or delete them first.`,
          };
        }
      }
      await prisma.marketplaceItem.create({
        data: {
          sellerId: authRes.user.id,
          title: parsed.data.title,
          description: parsed.data.description,
          priceBdt: parsed.data.priceBdt,
          category: parsed.data.category,
          condition: parsed.data.condition,
          shopName: parsed.data.shopName || null,
          contactInfo: parsed.data.contactInfo,
          imageUrl: parsed.data.imageUrl || null,
        },
      });
    }

    updateTag(CACHE_TAGS.campusMart);
    revalidatePath("/dashboard/mart");
    return { success: true };
  } catch (err) {
    console.error("Failed to create marketplace listing:", err);
    return { error: "Failed to publish listing." };
  }
}

export async function toggleMarketplaceSold(id: string, nextSold?: boolean) {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };

    const isAdmin = authRes.user.role === "ADMIN";
    if (
      typeof isFeatureEnabledForRole === "function" &&
      !(await isFeatureEnabledForRole("campusMart", authRes.user.role))
    ) {
      return { error: "Campus Mart updates are temporarily paused by the administrator." };
    }
    const ui = await safeGetLiveUiConfig();
    if (!isAdmin && ui.pageOverrides["/dashboard/mart"]?.isReadOnly) {
      return { error: "Campus Mart is currently set to read-only by Campus Admin." };
    }

    const parsedId = cuidSchema.safeParse(id);
    if (!parsedId.success) return { error: "Invalid listing ID." };

    const rl = await checkPersistentRateLimit(`mart-update:${authRes.user.id}`, {
      maxRequests: 60,
      windowSeconds: 3600,
    });
    if (!rl.success) return { error: "Too many updates. Try again shortly." };

    const maxActive = ui.modules.mart.maxActiveListingsPerUser;

    if (typeof prisma.$transaction === "function") {
      const txRes = await prisma.$transaction(async (tx) => {
        if (!isAdmin) {
          await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${authRes.user.id} FOR UPDATE`;
        }
        const existing = await tx.marketplaceItem.findUnique({
          where: { id: parsedId.data },
          select: { id: true, sellerId: true, isSold: true },
        });
        if (!existing) return { error: "Listing not found." };
        if (existing.sellerId !== authRes.user.id && !isAdmin) {
          return { error: "You can only update your own listings." };
        }
        const targetSold = typeof nextSold === "boolean" ? nextSold : !existing.isSold;
        if (!isAdmin && existing.isSold && !targetSold) {
          const activeCount = await tx.marketplaceItem.count({
            where: { sellerId: authRes.user.id, isSold: false },
          });
          if (activeCount >= maxActive) {
            return {
              error: `You can have up to ${maxActive} active listings at a time. Mark another listing as sold first.`,
            };
          }
        }
        const updated = await tx.marketplaceItem.update({
          where: { id: existing.id },
          data: { isSold: targetSold },
          select: { isSold: true },
        });
        return { isSold: updated.isSold, sellerId: existing.sellerId };
      });
      if ("error" in txRes && txRes.error) return { error: txRes.error };
      if (isAdmin && txRes.sellerId !== authRes.user.id) {
        await recordAdminAudit({
          adminId: authRes.user.id,
          action: "MART_ADMIN_TOGGLE_SOLD",
          targetType: "MarketplaceItem",
          targetId: parsedId.data,
          summary: `Marked Campus Mart listing ${txRes.isSold ? "sold" : "available"}`,
          metadata: { sellerId: txRes.sellerId, isSold: txRes.isSold },
        });
      }
      updateTag(CACHE_TAGS.campusMart);
      revalidatePath("/dashboard/mart");
      return { success: true, isSold: txRes.isSold };
    }

    const existing = await prisma.marketplaceItem.findUnique({
      where: { id: parsedId.data },
      select: { id: true, sellerId: true, isSold: true },
    });
    if (!existing) return { error: "Listing not found." };
    if (existing.sellerId !== authRes.user.id && !isAdmin) {
      return { error: "You can only update your own listings." };
    }

    const targetSold = typeof nextSold === "boolean" ? nextSold : !existing.isSold;
    const updated = await prisma.marketplaceItem.update({
      where: { id: existing.id },
      data: { isSold: targetSold },
      select: { isSold: true },
    });

    if (isAdmin && existing.sellerId !== authRes.user.id) {
      await recordAdminAudit({
        adminId: authRes.user.id,
        action: "MART_ADMIN_TOGGLE_SOLD",
        targetType: "MarketplaceItem",
        targetId: existing.id,
        summary: `Marked Campus Mart listing ${updated.isSold ? "sold" : "available"}`,
        metadata: { sellerId: existing.sellerId, isSold: updated.isSold },
      });
    }

    updateTag(CACHE_TAGS.campusMart);
    revalidatePath("/dashboard/mart");
    return { success: true, isSold: updated.isSold };
  } catch (err) {
    console.error("Failed to toggle sold status:", err);
    return { error: "Failed to update listing status." };
  }
}

export async function deleteMarketplaceItem(id: string) {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };

    const isAdmin = authRes.user.role === "ADMIN";
    if (
      typeof isFeatureEnabledForRole === "function" &&
      !(await isFeatureEnabledForRole("campusMart", authRes.user.role))
    ) {
      return { error: "Campus Mart updates are temporarily paused by the administrator." };
    }
    const ui = await safeGetLiveUiConfig();
    if (!isAdmin && ui.pageOverrides["/dashboard/mart"]?.isReadOnly) {
      return { error: "Campus Mart is currently set to read-only by Campus Admin." };
    }

    const parsedId = cuidSchema.safeParse(id);
    if (!parsedId.success) return { error: "Invalid listing ID." };

    const rl = await checkPersistentRateLimit(`mart-delete:${authRes.user.id}`, {
      maxRequests: 30,
      windowSeconds: 3600,
    });
    if (!rl.success) return { error: "Too many delete requests. Try again shortly." };

    const existing = await prisma.marketplaceItem.findUnique({
      where: { id: parsedId.data },
      select: { id: true, sellerId: true },
    });
    if (!existing) return { error: "Listing not found." };
    if (existing.sellerId !== authRes.user.id && authRes.user.role !== "ADMIN") {
      return { error: "You can only delete your own listings." };
    }

    await prisma.marketplaceItem.delete({ where: { id: existing.id } });
    if (isAdmin && existing.sellerId !== authRes.user.id) {
      await recordAdminAudit({
        adminId: authRes.user.id,
        action: "MART_ADMIN_DELETE_ITEM",
        targetType: "MarketplaceItem",
        targetId: existing.id,
        summary: `Deleted Campus Mart listing by user ${existing.sellerId}`,
        metadata: { sellerId: existing.sellerId },
      });
    }
    updateTag(CACHE_TAGS.campusMart);
    revalidatePath("/dashboard/mart");
    return { success: true };
  } catch (err) {
    console.error("Failed to delete listing:", err);
    return { error: "Failed to delete listing." };
  }
}
