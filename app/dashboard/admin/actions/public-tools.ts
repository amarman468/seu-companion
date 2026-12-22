"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth-guards";
import { recordAdminAudit } from "@/lib/admin-audit";
import { CACHE_TAGS } from "@/lib/cache-tags";
import {
  getLiveBusRoutes,
  getLiveCampusGuide,
  getLiveHackathons,
  getLiveUniChatConfig,
  writeSiteConfig,
} from "@/lib/site-config";
import {
  SITE_CONFIG_KEYS,
  busRoutesArraySchema,
  campusGuideDataSchema,
  hackathonsArraySchema,
  uniChatConfigSchema,
  type CampusGuideConfig,
  type UniChatConfig,
} from "@/lib/site-config-types";
import type { BusRoute } from "@/lib/bus-schedules";
import type { HackathonEvent } from "@/lib/hackathons-data";
import { formatDhakaDate, formatDhakaTime } from "@/lib/timezone";

const cuidSchema = z.string().cuid();

function safeRevalidateTag(tag: string) {
  try {
    revalidateTag(tag, { expire: 0 });
  } catch {
    // Ignore outside request context
  }
}

export async function getAdminPublicToolsData(): Promise<{
  success: boolean;
  error?: string;
  data?: {
    busRoutes: BusRoute[];
    hackathons: HackathonEvent[];
    campusGuide: CampusGuideConfig;
    unichatConfig: UniChatConfig;
    busUpdates: Array<{
      id: string;
      routeName: string;
      status: string;
      message: string;
      author: string;
      createdAt: string;
    }>;
    bloodDonors: Array<{
      id: string;
      name: string;
      bloodGroup: string;
      phone: string;
      department: string | null;
      batch: string | null;
      isAvailable: boolean;
      lastDonateDate: string | null;
    }>;
    cpProfiles: Array<{
      id: string;
      handle: string;
      displayName: string | null;
      batch: string | null;
      rating: number;
      maxRating: number;
      cfRank: string;
      recentSolved: number;
      userName: string;
    }>;
    customFlags: {
      busRoutes: boolean;
      hackathons: boolean;
      campusGuide: boolean;
      unichatConfig: boolean;
    };
  };
}> {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };

  try {
    const [
      busRoutes,
      hackathons,
      campusGuide,
      unichatConfig,
      busUpdates,
      bloodDonors,
      cpProfiles,
      cfgKeys,
    ] = await Promise.all([
      getLiveBusRoutes(),
      getLiveHackathons(),
      getLiveCampusGuide(),
      getLiveUniChatConfig(),
      prisma.busUpdate.findMany({
        include: { user: { select: { name: true } } },
        orderBy: { reportedAt: "desc" },
        take: 40,
      }),
      prisma.bloodDonor.findMany({
        orderBy: [{ isAvailable: "desc" }, { updatedAt: "desc" }],
        take: 150,
      }),
      prisma.cpProfile.findMany({
        include: { user: { select: { name: true } } },
        orderBy: { maxRating: "desc" },
        take: 150,
      }),
      prisma.siteConfig.findMany({
        where: {
          key: {
            in: [
              SITE_CONFIG_KEYS.busRoutes,
              SITE_CONFIG_KEYS.hackathons,
              SITE_CONFIG_KEYS.campusGuide,
              SITE_CONFIG_KEYS.unichatConfig,
            ],
          },
        },
        select: { key: true },
      }),
    ]);

    const keySet = new Set(cfgKeys.map((k) => k.key));

    return {
      success: true,
      data: {
        busRoutes,
        hackathons,
        campusGuide,
        unichatConfig,
        busUpdates: busUpdates.map((u) => ({
          id: u.id,
          routeName: u.routeName,
          status: u.location,
          message: u.note || u.location,
          author: u.user.name || "Admin",
          createdAt: `${formatDhakaDate(u.reportedAt)} ${formatDhakaTime(u.reportedAt)}`,
        })),
        bloodDonors: bloodDonors.map((d) => ({
          id: d.id,
          name: d.name,
          bloodGroup: d.bloodGroup,
          phone: d.phone,
          department: d.department,
          batch: d.batch,
          isAvailable: d.isAvailable,
          lastDonateDate: d.lastDonateDate ? d.lastDonateDate.toISOString().slice(0, 10) : null,
        })),
        cpProfiles: cpProfiles.map((p) => ({
          id: p.id,
          handle: p.handle,
          displayName: p.displayName,
          batch: p.batch,
          rating: p.rating,
          maxRating: p.maxRating,
          cfRank: p.cfRank,
          recentSolved: p.recentSolved,
          userName: p.user.name || "Student",
        })),
        customFlags: {
          busRoutes: keySet.has(SITE_CONFIG_KEYS.busRoutes),
          hackathons: keySet.has(SITE_CONFIG_KEYS.hackathons),
          campusGuide: keySet.has(SITE_CONFIG_KEYS.campusGuide),
          unichatConfig: keySet.has(SITE_CONFIG_KEYS.unichatConfig),
        },
      },
    };
  } catch (err) {
    console.error("Failed to load public tools admin data:", err);
    return { success: false, error: "Failed to load public tools data." };
  }
}

export async function saveAdminBusRoutes(raw: unknown) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };

  const parsed = busRoutesArraySchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || "Invalid bus routes data" };
  }

  try {
    await writeSiteConfig(SITE_CONFIG_KEYS.busRoutes, parsed.data, authCheck.user.id);
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "public_tools.bus_routes.save",
      targetType: "SiteConfig",
      targetId: SITE_CONFIG_KEYS.busRoutes,
      summary: `Saved ${parsed.data.length} SEU shuttle bus routes`,
    });
    return { success: true, data: parsed.data };
  } catch (err) {
    console.error("Failed to save bus routes:", err);
    return { success: false, error: "Failed to save bus routes." };
  }
}

export async function deleteAdminBusUpdate(id: string) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };
  if (!cuidSchema.safeParse(id).success) return { success: false, error: "Invalid alert ID" };

  try {
    await prisma.busUpdate.delete({ where: { id } });
    revalidatePath("/dashboard/bus");
    revalidatePath("/dashboard/admin");
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "bus.alert.delete",
      targetType: "BusUpdate",
      targetId: id,
      summary: `Deleted bus alert ${id}`,
    });
    return { success: true };
  } catch {
    return { success: false, error: "Failed to delete bus alert." };
  }
}

export async function saveAdminHackathons(raw: unknown) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };

  const parsed = hackathonsArraySchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || "Invalid hackathon data" };
  }

  try {
    await writeSiteConfig(SITE_CONFIG_KEYS.hackathons, parsed.data, authCheck.user.id);
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "public_tools.hackathons.save",
      targetType: "SiteConfig",
      targetId: SITE_CONFIG_KEYS.hackathons,
      summary: `Saved ${parsed.data.length} Hackathons BD listings`,
    });
    return { success: true, data: parsed.data };
  } catch (err) {
    console.error("Failed to save hackathons:", err);
    return { success: false, error: "Failed to save hackathons." };
  }
}

export async function saveAdminCampusGuide(raw: unknown) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };

  const parsed = campusGuideDataSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid campus guide data",
    };
  }

  try {
    await writeSiteConfig(SITE_CONFIG_KEYS.campusGuide, parsed.data, authCheck.user.id);
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "public_tools.campus_guide.save",
      targetType: "SiteConfig",
      targetId: SITE_CONFIG_KEYS.campusGuide,
      summary: `Saved Campus Guide (${parsed.data.places.length} places, ${parsed.data.clubs.length} clubs, ${parsed.data.faqs.length} FAQs)`,
    });
    return { success: true, data: parsed.data };
  } catch (err) {
    console.error("Failed to save campus guide:", err);
    return { success: false, error: "Failed to save campus guide." };
  }
}

export async function updateAdminBloodDonor(
  id: string,
  raw: { isAvailable?: boolean; bloodGroup?: string; department?: string | null; batch?: string | null }
) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };
  if (!cuidSchema.safeParse(id).success) return { success: false, error: "Invalid donor ID" };

  const parsed = z
    .object({
      isAvailable: z.boolean().optional(),
      bloodGroup: z.enum(["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]).optional(),
      department: z.string().trim().max(20).nullable().optional(),
      batch: z.string().trim().max(20).nullable().optional(),
    })
    .safeParse(raw);
  if (!parsed.success) return { success: false, error: "Invalid donor update" };

  try {
    await prisma.bloodDonor.update({ where: { id }, data: parsed.data });
    safeRevalidateTag(CACHE_TAGS.bloodDonors);
    revalidatePath("/tools/blood-donors");
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "public_tools.blood_donor.update",
      targetType: "BloodDonor",
      targetId: id,
      summary: `Updated blood donor ${id} (${JSON.stringify(parsed.data)})`,
    });
    return { success: true };
  } catch {
    return { success: false, error: "Failed to update blood donor." };
  }
}

export async function deleteAdminBloodDonor(id: string) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };
  if (!cuidSchema.safeParse(id).success) return { success: false, error: "Invalid donor ID" };

  try {
    const existing = await prisma.bloodDonor.findUnique({ where: { id }, select: { name: true } });
    if (!existing) return { success: false, error: "Donor not found" };
    await prisma.bloodDonor.delete({ where: { id } });
    safeRevalidateTag(CACHE_TAGS.bloodDonors);
    revalidatePath("/tools/blood-donors");
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "public_tools.blood_donor.delete",
      targetType: "BloodDonor",
      targetId: id,
      summary: `Removed blood donor ${existing.name}`,
    });
    return { success: true };
  } catch {
    return { success: false, error: "Failed to remove blood donor." };
  }
}

export async function deleteAdminCpProfile(id: string) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };
  if (!cuidSchema.safeParse(id).success) return { success: false, error: "Invalid CP profile ID" };

  try {
    const existing = await prisma.cpProfile.findUnique({ where: { id }, select: { handle: true } });
    if (!existing) return { success: false, error: "CP profile not found" };
    await prisma.cpProfile.delete({ where: { id } });
    safeRevalidateTag(CACHE_TAGS.cpLeaderboard);
    revalidatePath("/tools/cp-leaderboard");
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "public_tools.cp_profile.delete",
      targetType: "CpProfile",
      targetId: id,
      summary: `Removed Codeforces handle ${existing.handle} from leaderboard`,
    });
    return { success: true };
  } catch {
    return { success: false, error: "Failed to remove CP profile." };
  }
}

// ─── UniChat Channels, Policy, Broadcast & Clear Controls ───────────────────

export async function saveAdminUniChatConfig(raw: unknown) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };

  const parsed = uniChatConfigSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid UniChat configuration",
    };
  }

  try {
    await writeSiteConfig(SITE_CONFIG_KEYS.unichatConfig, parsed.data, authCheck.user.id);
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "public_tools.unichat_config.save",
      targetType: "SiteConfig",
      targetId: SITE_CONFIG_KEYS.unichatConfig,
      summary: `Updated UniChat (${parsed.data.rooms.length} rooms, slowMode=${parsed.data.slowModeSeconds}s, maxLen=${parsed.data.maxMessageLength}, poll=${parsed.data.pollIntervalSeconds}s)`,
    });
    return { success: true, data: parsed.data };
  } catch (err) {
    console.error("Failed to save UniChat config:", err);
    return { success: false, error: "Failed to save UniChat configuration." };
  }
}

export async function broadcastAdminUniChatMessage(raw: {
  roomId: string;
  content: string;
  pin?: boolean;
}) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };

  const parsed = z
    .object({
      roomId: z.string().trim().toLowerCase().min(2).max(24).regex(/^[a-z0-9-]+$/),
      content: z.string().trim().min(1, "Enter a message").max(2000),
      pin: z.boolean().optional(),
    })
    .safeParse(raw);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || "Invalid broadcast" };
  }

  try {
    const cfg = await getLiveUniChatConfig();
    if (!cfg.rooms.some((r) => r.id === parsed.data.roomId)) {
      return { success: false, error: "Selected room does not exist in UniChat config." };
    }

    const created = await prisma.$transaction(async (tx) => {
      if (parsed.data.pin) {
        await tx.campusChatMessage.updateMany({
          where: { room: parsed.data.roomId, isPinned: true },
          data: { isPinned: false },
        });
      }
      return tx.campusChatMessage.create({
        data: {
          userId: authCheck.user.id,
          room: parsed.data.roomId,
          content: parsed.data.content,
          isPinned: Boolean(parsed.data.pin),
        },
        select: { id: true },
      });
    });

    revalidatePath("/dashboard/chat");
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "unichat.broadcast",
      targetType: "CampusChatMessage",
      targetId: created.id,
      summary: `Broadcasted admin message to #${parsed.data.roomId}${parsed.data.pin ? " (pinned)" : ""}`,
    });
    return { success: true, id: created.id };
  } catch (err) {
    console.error("Failed to broadcast UniChat message:", err);
    return { success: false, error: "Failed to send broadcast." };
  }
}

export async function clearAdminUniChatRoom(roomId: string) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };

  const cleanRoom = roomId.trim().toLowerCase();
  if (!/^[a-z0-9-]{2,24}$/.test(cleanRoom)) {
    return { success: false, error: "Invalid room ID." };
  }

  try {
    const res = await prisma.campusChatMessage.updateMany({
      where: { room: cleanRoom, isDeleted: false },
      data: { isDeleted: true, isPinned: false },
    });
    revalidatePath("/dashboard/chat");
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "unichat.room.clear",
      targetType: "CampusChatMessage",
      targetId: cleanRoom,
      summary: `Cleared ${res.count} messages from UniChat #${cleanRoom}`,
    });
    return { success: true, count: res.count };
  } catch (err) {
    console.error("Failed to clear UniChat room:", err);
    return { success: false, error: "Failed to clear room." };
  }
}
