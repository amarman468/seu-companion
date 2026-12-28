"use server";

import prisma from "@/lib/prisma";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { z } from "zod";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { SEU_BUS_SCHEDULES, type BusRoute } from "@/lib/bus-schedules";
import {
  getLiveBusRoutes,
  isFeatureEnabledForRole,
  assertPageWritable,
} from "@/lib/site-config";

async function resolveBusRoutes(): Promise<BusRoute[]> {
  try {
    if (typeof getLiveBusRoutes === "function") {
      const live = await getLiveBusRoutes();
      if (Array.isArray(live) && live.length > 0) return live;
    }
  } catch {
    // Fallback to built-in schedules if config lookup fails
  }
  return SEU_BUS_SCHEDULES;
}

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

    if (
      typeof isFeatureEnabledForRole === "function" &&
      !(await isFeatureEnabledForRole("busLiveTracking", authRes.user.role))
    ) {
      return { data: [], paused: true as const };
    }

    const updates = await prisma.busUpdate.findMany({
      where: {
        expiresAt: {
          gt: new Date(),
        },
        user: {
          isBanned: false,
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
  route: z.string().trim().min(1).max(160),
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

    if (
      typeof isFeatureEnabledForRole === "function" &&
      !(await isFeatureEnabledForRole("busLiveTracking", authRes.user.role))
    ) {
      return { error: "Live bus tracking and sightings are temporarily paused by Campus Admin." };
    }
    if (typeof assertPageWritable === "function") {
      const writeErr = await assertPageWritable("/dashboard/bus", authRes.user.role, "Bus Tracker");
      if (writeErr) return { error: writeErr };
    }

    const parsed = reportSchema.safeParse(raw);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message || "Invalid bus update" };
    }

    const routes = await resolveBusRoutes();
    const validRouteNames = new Set(routes.map((r) => r.name));
    if (!validRouteNames.has(parsed.data.route)) {
      return { error: "Invalid bus route selected" };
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

    if (
      typeof isFeatureEnabledForRole === "function" &&
      !(await isFeatureEnabledForRole("busLiveTracking", authRes.user.role))
    ) {
      return { success: true, data: [], paused: true as const };
    }

    const fifteenMinsAgo = new Date(Date.now() - 15 * 60 * 1000);
    const routes = await resolveBusRoutes();
    const routeNameById = new Map(routes.map((r) => [r.id, r.name]));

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
          routeId: s.routeId,
          routeName: routeNameById.get(s.routeId) || `Route ${s.routeId}`,
          latitude: loc.latitude,
          longitude: loc.longitude,
          speed: loc.speed,
        };
      });

    return { success: true, data: locations };
  } catch (err) {
    console.error("Failed to fetch live locations", err);
    return { success: false, error: "Failed to fetch live locations" };
  }
}
