"use server";

import prisma from "@/lib/prisma";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { z } from "zod";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { SEU_BUS_SCHEDULES } from "@/lib/bus-schedules";

const VALID_ROUTE_NAMES = new Set(SEU_BUS_SCHEDULES.map((r) => r.name));

function formatRelativeTime(date: Date): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

export async function getBusUpdates() {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };

    const updates = await prisma.busUpdate.findMany({
      where: {
        expiresAt: {
          gt: new Date(),
        },
      },
      include: {
        user: { select: { name: true } },
      },
      orderBy: { reportedAt: "desc" },
      take: 30,
    });

    return {
      data: updates.map((u) => ({
        id: u.id,
        route: u.routeName,
        location: u.location,
        reporter: u.user.name || "Student",
        time: formatRelativeTime(u.reportedAt),
        direction: u.direction || "Towards Campus",
        note: u.note || undefined,
      })),
    };
  } catch (err) {
    console.error("Failed to fetch bus updates", err);
    return { error: "Failed to fetch updates" };
  }
}

const reportSchema = z.object({
  route: z
    .string()
    .trim()
    .refine((val) => VALID_ROUTE_NAMES.has(val), { message: "Invalid bus route selected" }),
  location: z.string().trim().min(2).max(120),
  direction: z.enum(["Towards Campus", "Return Trip"]).default("Towards Campus"),
  note: z.string().trim().max(300).optional(),
});

export async function reportBusLocation(raw: {
  route: string;
  location: string;
  direction: string;
  note?: string;
}) {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };

    const parsed = reportSchema.safeParse(raw);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message || "Invalid bus update" };
    }

    const rl = await checkPersistentRateLimit(`bus-report:${authRes.user.id}`, {
      maxRequests: 6,
      windowSeconds: 300,
    });
    if (!rl.success) {
      return { error: `Please wait ${rl.resetInSeconds}s before posting another update.` };
    }

    const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000);

    await prisma.busUpdate.create({
      data: {
        userId: authRes.user.id,
        routeName: parsed.data.route,
        location: parsed.data.location,
        direction: parsed.data.direction,
        note: parsed.data.note || null,
        expiresAt,
      },
    });

    return { success: true };
  } catch (err) {
    console.error("Failed to report location", err);
    return { error: "Failed to report location" };
  }
}

export async function getLiveBusLocations() {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { success: false, error: authRes.error };

    const fifteenMinsAgo = new Date(Date.now() - 15 * 60 * 1000);
    const routeNameById = new Map(SEU_BUS_SCHEDULES.map((r) => [r.id, r.name]));

    const activeSessions = await prisma.busSession.findMany({
      where: {
        isActive: true,
        locations: {
          some: { timestamp: { gte: fifteenMinsAgo } },
        },
      },
      include: {
        locations: {
          orderBy: { timestamp: "desc" },
          take: 1,
        },
      },
      take: 30,
    });

    const locations = activeSessions
      .filter((s) => s.locations.length > 0)
      .map((s) => {
        const loc = s.locations[0];
        return {
          id: s.id,
          routeId: s.routeId,
          routeName: routeNameById.get(s.routeId) || `Route ${s.routeId}`,
          latitude: loc.latitude,
          longitude: loc.longitude,
          speed: loc.speed,
          heading: loc.heading,
          timestamp: loc.timestamp.toISOString(),
        };
      });

    return { success: true, data: locations };
  } catch (err) {
    console.error("Failed to fetch live locations", err);
    return { success: false, error: "Failed to fetch live locations" };
  }
}
