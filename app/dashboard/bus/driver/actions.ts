"use server";

import prisma from "@/lib/prisma";
import { requireDriverOrAdmin } from "@/lib/auth-guards";
import { signDriverToken, verifyDriverToken } from "@/lib/driver-auth";
import {
  validateImageBuffer,
  stripImageMetadata,
  MAX_VALIDATION_PHOTO_BYTES,
} from "@/lib/image";
import { putPrivateImage, deleteStoredFile } from "@/lib/storage";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { SEU_BUS_SCHEDULES } from "@/lib/bus-schedules";
import { getLiveBusRoutes, isFeatureEnabledForRole } from "@/lib/site-config";
import { getDhakaIsoDate, getDhakaNow } from "@/lib/timezone";
import { z } from "zod";

async function resolveValidRouteIds(): Promise<Set<string>> {
  try {
    if (typeof getLiveBusRoutes === "function") {
      const routes = await getLiveBusRoutes();
      if (Array.isArray(routes) && routes.length > 0) {
        return new Set(routes.map((r) => r.id));
      }
    }
  } catch {
    // Fallback to built-in schedules if config lookup fails
  }
  return new Set(SEU_BUS_SCHEDULES.map((r) => r.id));
}

async function isBusTrackingEnabled(role: string): Promise<boolean> {
  if (typeof isFeatureEnabledForRole !== "function") return true;
  return isFeatureEnabledForRole("busLiveTracking", role);
}
const UNVERIFIED_SESSION_TTL_MS = 10 * 60 * 1000; // 10 minutes to upload photo
const STALE_BROADCAST_TTL_MS = 15 * 60 * 1000; // 15 minutes without GPS ping
const MAX_LOCATIONS_RETAINED_PER_SESSION = 50;
const DHAKA_LAT_MIN = 23.45;
const DHAKA_LAT_MAX = 24.15;
const DHAKA_LNG_MIN = 90.1;
const DHAKA_LNG_MAX = 90.7;
const MAX_BUS_SPEED_MPS = 35; // ~126 km/h
const cuidSchema = z.string().cuid();

function isWithinCampusHours(): boolean {
  const { hour } = getDhakaNow();
  return hour >= 6 && hour < 23;
}

function isSessionExpiredOrStale(session: {
  isActive: boolean;
  createdAt: Date;
  locations: Array<{ timestamp: Date }>;
}): boolean {
  const now = Date.now();
  // Overnight sessions from a previous Dhaka calendar day must never resume without fresh photo verification
  if (getDhakaIsoDate(session.createdAt) !== getDhakaIsoDate()) {
    return true;
  }
  if (!session.isActive) {
    return session.createdAt.getTime() < now - UNVERIFIED_SESSION_TTL_MS;
  }
  const latestActivityMs = (session.locations[0]?.timestamp ?? session.createdAt).getTime();
  return latestActivityMs < now - STALE_BROADCAST_TTL_MS;
}

async function expireBusSession(session: { id: string; validationPhotoUrl: string | null }) {
  await prisma.busSession.delete({ where: { id: session.id } }).catch(() => {});
  if (session.validationPhotoUrl) {
    await deleteStoredFile(session.validationPhotoUrl).catch(() => {});
  }
}

function canControlSession(
  session: { driverId: string | null },
  user: { id: string; role: string }
): boolean {
  if (user.role === "ADMIN") return true;
  if (!session.driverId) return false;
  return session.driverId === user.id;
}

async function cleanupStaleSessionsForRoute(routeId: string) {
  const sessions = await prisma.busSession.findMany({
    where: { routeId },
    include: {
      locations: {
        orderBy: { timestamp: "desc" },
        take: 1,
        select: { timestamp: true },
      },
    },
    take: 50,
  });

  for (const s of sessions) {
    if (isSessionExpiredOrStale(s)) {
      // Delete DB row first so we never leave a live row pointing to a deleted photo.
      const deleted = await prisma.busSession
        .delete({ where: { id: s.id } })
        .then(() => true)
        .catch(() => false);
      if (deleted && s.validationPhotoUrl) {
        await deleteStoredFile(s.validationPhotoUrl).catch(() => {});
      }
    }
  }
}

async function hasActiveTripOnAnotherRoute(
  driverId: string,
  routeId: string,
  excludeSessionId?: string
): Promise<boolean> {
  const activeTrips = await prisma.busSession.findMany({
    where: {
      driverId,
      isActive: true,
      routeId: { not: routeId },
      ...(excludeSessionId ? { id: { not: excludeSessionId } } : {}),
    },
    include: {
      locations: {
        orderBy: { timestamp: "desc" },
        take: 1,
        select: { timestamp: true },
      },
    },
    take: 20,
  });

  for (const s of activeTrips) {
    if (isSessionExpiredOrStale(s)) {
      await expireBusSession(s);
      continue;
    }
    return true;
  }
  return false;
}

export async function createBusSession(routeId: string) {
  try {
    const authRes = await requireDriverOrAdmin();
    if (!authRes.ok) {
      return { success: false, error: authRes.error };
    }

    if (!(await isBusTrackingEnabled(authRes.user.role))) {
      return {
        success: false,
        error: "Live bus tracking is temporarily paused by Campus Admin.",
      };
    }

    const validRouteIds = await resolveValidRouteIds();
    if (typeof routeId !== "string" || !validRouteIds.has(routeId)) {
      return { success: false, error: "Invalid bus route selected" };
    }

    const rl = await checkPersistentRateLimit(`driver-start:${authRes.user.id}`, {
      maxRequests: 10,
      windowSeconds: 300,
    });
    if (!rl.success) {
      return {
        success: false,
        error: `Too many trip start attempts. Try again in ${rl.resetInSeconds}s.`,
      };
    }

    // Enforce 6 AM to 11 PM (23:00) restriction in Dhaka time
    if (!isWithinCampusHours()) {
      return {
        success: false,
        error: "Driver portal is only available between 6:00 AM and 11:00 PM (BST)",
      };
    }

    if (
      authRes.user.role === "DRIVER" &&
      (await hasActiveTripOnAnotherRoute(authRes.user.id, routeId))
    ) {
      return {
        success: false,
        error: "You already have an active trip on another route. Please end your current trip first.",
      };
    }

    await cleanupStaleSessionsForRoute(routeId);

    // Enforce 1 verified active driver per route
    const existingSession = await prisma.busSession.findFirst({
      where: {
        routeId,
        isActive: true,
      },
    });

    if (existingSession) {
      return { success: false, error: "Another driver is already active on this route" };
    }

    // Session starts inactive until validation photo is uploaded
    const session = await prisma.busSession.create({
      data: {
        routeId,
        driverId: authRes.user.id,
        isActive: false,
      },
    });

    const driverToken = signDriverToken(session.id, routeId, undefined, authRes.user.id);

    return { success: true, sessionId: session.id, driverToken };
  } catch (error) {
    console.error("Failed to create bus session:", error);
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return { success: false, error: "Another driver is already active on this route" };
    }
    return { success: false, error: "Database error" };
  }
}

export async function uploadValidationPhoto(
  sessionId: string,
  driverToken: string,
  formData: FormData
) {
  try {
    const authRes = await requireDriverOrAdmin();
    if (!authRes.ok) {
      return { success: false, error: authRes.error };
    }

    if (!(await isBusTrackingEnabled(authRes.user.role))) {
      return {
        success: false,
        error: "Live bus tracking is temporarily paused by Campus Admin.",
      };
    }

    const photoRl = await checkPersistentRateLimit(`driver-photo:${authRes.user.id}`, {
      maxRequests: 15,
      windowSeconds: 300,
    });
    if (!photoRl.success) {
      return {
        success: false,
        error: `Too many photo upload attempts. Try again in ${photoRl.resetInSeconds}s.`,
      };
    }

    if (!cuidSchema.safeParse(sessionId).success || typeof driverToken !== "string") {
      return { success: false, error: "Invalid session parameters" };
    }

    if (!isWithinCampusHours()) {
      return {
        success: false,
        error: "Driver portal is only available between 6:00 AM and 11:00 PM (BST)",
      };
    }

    const session = await prisma.busSession.findUnique({
      where: { id: sessionId },
    });

    if (!session) {
      return { success: false, error: "Invalid or expired session" };
    }

    if (!canControlSession(session, authRes.user)) {
      return { success: false, error: "Unauthorized session owner" };
    }

    if (!verifyDriverToken(session.id, session.routeId, driverToken, session.driverId ?? "")) {
      return { success: false, error: "Unauthorized driver token" };
    }

    if (session.isActive || session.validationPhotoUrl) {
      return { success: false, error: "Trip photo has already been verified for this session" };
    }

    if (
      authRes.user.role === "DRIVER" &&
      (await hasActiveTripOnAnotherRoute(authRes.user.id, session.routeId, session.id))
    ) {
      return {
        success: false,
        error: "You already have an active trip on another route. Please end your current trip first.",
      };
    }

    await cleanupStaleSessionsForRoute(session.routeId);

    // Re-confirm session wasn't cleaned up for expiration
    const stillExists = await prisma.busSession.findUnique({
      where: { id: sessionId },
      select: { id: true },
    });
    if (!stillExists) {
      return { success: false, error: "Session expired. Please start the trip again." };
    }

    const conflictingActive = await prisma.busSession.findFirst({
      where: {
        routeId: session.routeId,
        isActive: true,
        id: { not: sessionId },
      },
    });
    if (conflictingActive) {
      return { success: false, error: "Another driver already started this route" };
    }

    const file = formData.get("file");
    if (!(file instanceof File)) {
      return { success: false, error: "No file provided" };
    }
    if (file.size === 0 || file.size > MAX_VALIDATION_PHOTO_BYTES) {
      return {
        success: false,
        error: "Invalid image file. Allowed types: JPEG, PNG, WebP (max 3MB)",
      };
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const parsed = validateImageBuffer(buffer, MAX_VALIDATION_PHOTO_BYTES);
    if (!parsed || parsed.contentType === "image/gif") {
      return {
        success: false,
        error: "Invalid image file. Allowed types: JPEG, PNG, WebP (max 3MB)",
      };
    }

    const sanitizedBuffer = stripImageMetadata(parsed.buffer, parsed.contentType);
    const stored = await putPrivateImage(sanitizedBuffer, parsed.contentType, "driver-photos");

    try {
      // Atomic conditional update prevents concurrent duplicate uploads for the same session from orphaning files
      const updated = await prisma.busSession.updateMany({
        where: {
          id: sessionId,
          isActive: false,
          validationPhotoUrl: null,
        },
        data: {
          validationPhotoUrl: stored.key,
          isActive: true,
        },
      });
      if (updated.count === 0) {
        await deleteStoredFile(stored.key).catch(() => {});
        return { success: false, error: "Trip photo has already been verified for this session" };
      }
    } catch (dbErr) {
      await deleteStoredFile(stored.key).catch(() => {});
      throw dbErr;
    }

    return { success: true };
  } catch (error) {
    console.error("Failed to upload photo:", error);
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return { success: false, error: "Another driver is already active on this route" };
    }
    return { success: false, error: "Upload failed" };
  }
}

export async function broadcastLocation(
  sessionId: string,
  driverToken: string,
  latitude: number,
  longitude: number,
  speed?: number | null,
  heading?: number | null
) {
  try {
    const authRes = await requireDriverOrAdmin();
    if (!authRes.ok) {
      return { success: false, error: authRes.error };
    }

    if (!(await isBusTrackingEnabled(authRes.user.role))) {
      return {
        success: false,
        error: "Live bus tracking is temporarily paused by Campus Admin.",
      };
    }

    if (
      !cuidSchema.safeParse(sessionId).success ||
      typeof driverToken !== "string" ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      (latitude === 0 && longitude === 0) ||
      latitude < DHAKA_LAT_MIN ||
      latitude > DHAKA_LAT_MAX ||
      longitude < DHAKA_LNG_MIN ||
      longitude > DHAKA_LNG_MAX
    ) {
      return { success: false, error: "Invalid GPS coordinates (must be within Greater Dhaka)" };
    }

    if (!isWithinCampusHours()) {
      return {
        success: false,
        error: "Driver portal is only available between 6:00 AM and 11:00 PM (BST)",
      };
    }

    const session = await prisma.busSession.findUnique({
      where: { id: sessionId },
      include: {
        locations: {
          orderBy: { timestamp: "desc" },
          take: 1,
          select: { timestamp: true },
        },
      },
    });

    if (!session) {
      return { success: false, error: "Session is inactive or unverified" };
    }

    if (!canControlSession(session, authRes.user)) {
      return { success: false, error: "Unauthorized session owner" };
    }

    if (!verifyDriverToken(session.id, session.routeId, driverToken, session.driverId ?? "")) {
      return { success: false, error: "Unauthorized driver token" };
    }

    if (!session.isActive || !session.validationPhotoUrl) {
      return { success: false, error: "Session is inactive or unverified" };
    }

    if (isSessionExpiredOrStale(session)) {
      await expireBusSession(session);
      return { success: false, error: "Session expired due to inactivity. Please start a new trip." };
    }

    // Rate-limit only after session + HMAC verification succeeds
    const rl = await checkPersistentRateLimit(`driver-gps:${sessionId}`, {
      maxRequests: 30,
      windowSeconds: 60,
    });
    if (!rl.success) {
      return { success: true }; // Silently drop excess high-frequency ticks
    }

    const safeSpeed =
      speed != null && Number.isFinite(speed) && speed >= 0 && speed <= MAX_BUS_SPEED_MPS
        ? speed
        : null;
    const safeHeading =
      heading != null && Number.isFinite(heading) && heading >= 0 && heading <= 360
        ? heading
        : null;

    await prisma.busLocation.create({
      data: {
        sessionId,
        latitude,
        longitude,
        speed: safeSpeed,
        heading: safeHeading,
      },
    });

    // Opportunistically prune old GPS points so BusLocation stays bounded per session
    if (Math.random() < 0.05) {
      try {
        const keepRows = await prisma.busLocation.findMany({
          where: { sessionId },
          orderBy: { timestamp: "desc" },
          take: MAX_LOCATIONS_RETAINED_PER_SESSION,
          select: { id: true },
        });
        if (keepRows.length === MAX_LOCATIONS_RETAINED_PER_SESSION) {
          await prisma.busLocation.deleteMany({
            where: {
              sessionId,
              id: { notIn: keepRows.map((r) => r.id) },
            },
          });
        }
      } catch {
        // Non-fatal pruning error
      }
    }

    return { success: true };
  } catch (error) {
    console.error("Failed to broadcast location:", error);
    return { success: false, error: "Failed to save location" };
  }
}

export async function endBusSession(sessionId: string, driverToken: string) {
  try {
    const authRes = await requireDriverOrAdmin();
    if (!authRes.ok) {
      return { success: false, error: authRes.error };
    }

    if (!cuidSchema.safeParse(sessionId).success || typeof driverToken !== "string") {
      return { success: false, error: "Invalid session parameters" };
    }

    const session = await prisma.busSession.findUnique({
      where: { id: sessionId },
    });

    if (!session) {
      return { success: false, error: "Session not found" };
    }

    if (!canControlSession(session, authRes.user)) {
      return { success: false, error: "Unauthorized session owner" };
    }

    if (!verifyDriverToken(session.id, session.routeId, driverToken, session.driverId ?? "")) {
      return { success: false, error: "Unauthorized driver token" };
    }

    await prisma.busSession.delete({
      where: { id: sessionId },
    });

    if (session.validationPhotoUrl) {
      await deleteStoredFile(session.validationPhotoUrl).catch(() => {});
    }

    return { success: true };
  } catch (error) {
    console.error("Failed to delete session:", error);
    return { success: false, error: "Failed to end session" };
  }
}

export async function verifyBusSession(sessionId: string, driverToken: string) {
  try {
    const authRes = await requireDriverOrAdmin();
    if (!authRes.ok) return { success: false };

    if (!(await isBusTrackingEnabled(authRes.user.role))) {
      return { success: false };
    }

    if (!cuidSchema.safeParse(sessionId).success || typeof driverToken !== "string" || !driverToken) {
      return { success: false };
    }

    const session = await prisma.busSession.findUnique({
      where: { id: sessionId },
      include: {
        locations: {
          orderBy: { timestamp: "desc" },
          take: 1,
          select: { timestamp: true },
        },
      },
    });
    if (!session) {
      return { success: false };
    }

    if (!canControlSession(session, authRes.user)) {
      return { success: false };
    }

    if (!verifyDriverToken(session.id, session.routeId, driverToken, session.driverId ?? "")) {
      return { success: false };
    }

    if (isSessionExpiredOrStale(session)) {
      await expireBusSession(session);
      return { success: false };
    }

    return {
      success: true,
      routeId: session.routeId,
      isVerified: Boolean(session.isActive && session.validationPhotoUrl),
    };
  } catch {
    return { success: false };
  }
}
