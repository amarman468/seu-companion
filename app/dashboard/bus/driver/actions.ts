"use server";

import prisma from "@/lib/prisma";
import { requireDriverOrAdmin } from "@/lib/auth-guards";
import { signDriverToken, verifyDriverToken } from "@/lib/driver-auth";
import { validateImageBuffer, MAX_VALIDATION_PHOTO_BYTES } from "@/lib/image";
import { putPrivateImage, deleteStoredFile } from "@/lib/storage";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { SEU_BUS_SCHEDULES } from "@/lib/bus-schedules";
import { getDhakaNow } from "@/lib/timezone";

const VALID_ROUTE_IDS = new Set(SEU_BUS_SCHEDULES.map((r) => r.id));
const UNVERIFIED_SESSION_TTL_MS = 10 * 60 * 1000; // 10 minutes to upload photo
const STALE_BROADCAST_TTL_MS = 30 * 60 * 1000; // 30 minutes without GPS ping

async function cleanupStaleSessionsForRoute(routeId: string) {
  const now = Date.now();
  const unverifiedCutoff = new Date(now - UNVERIFIED_SESSION_TTL_MS);
  const staleCutoff = new Date(now - STALE_BROADCAST_TTL_MS);

  const sessions = await prisma.busSession.findMany({
    where: { routeId },
    include: {
      locations: {
        orderBy: { timestamp: "desc" },
        take: 1,
      },
    },
  });

  for (const s of sessions) {
    const isUnverifiedExpired = !s.isActive && s.createdAt < unverifiedCutoff;
    const lastActivity = s.locations[0]?.timestamp ?? s.createdAt;
    const isStaleActive = s.isActive && lastActivity < staleCutoff;

    if (isUnverifiedExpired || isStaleActive) {
      if (s.validationPhotoUrl) {
        await deleteStoredFile(s.validationPhotoUrl).catch(() => {});
      }
      await prisma.busSession.delete({ where: { id: s.id } }).catch(() => {});
    }
  }
}

export async function createBusSession(routeId: string) {
  try {
    const authRes = await requireDriverOrAdmin();
    if (!authRes.ok) {
      return { success: false, error: authRes.error };
    }

    if (typeof routeId !== "string" || !VALID_ROUTE_IDS.has(routeId)) {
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
    const { hour: currentHour } = getDhakaNow();
    if (currentHour < 6 || currentHour >= 23) {
      return {
        success: false,
        error: "Driver portal is only available between 6:00 AM and 11:00 PM (BST)",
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
        isActive: false,
      },
    });

    const driverToken = signDriverToken(session.id, routeId);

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

    if (typeof sessionId !== "string" || typeof driverToken !== "string") {
      return { success: false, error: "Invalid session parameters" };
    }

    const session = await prisma.busSession.findUnique({
      where: { id: sessionId },
    });

    if (!session) {
      return { success: false, error: "Invalid or expired session" };
    }

    if (!verifyDriverToken(session.id, session.routeId, driverToken)) {
      return { success: false, error: "Unauthorized driver token" };
    }

    if (session.isActive || session.validationPhotoUrl) {
      return { success: false, error: "Trip photo has already been verified for this session" };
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
    if (!parsed) {
      return {
        success: false,
        error: "Invalid image file. Allowed types: JPEG, PNG, WebP (max 3MB)",
      };
    }

    const stored = await putPrivateImage(parsed.buffer, parsed.contentType, "driver-photos");

    try {
      await prisma.busSession.update({
        where: { id: sessionId },
        data: {
          validationPhotoUrl: stored.key,
          isActive: true,
        },
      });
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

    if (
      typeof sessionId !== "string" ||
      typeof driverToken !== "string" ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      return { success: false, error: "Invalid GPS coordinates" };
    }

    const session = await prisma.busSession.findUnique({
      where: { id: sessionId },
    });

    if (!session || !session.isActive || !session.validationPhotoUrl) {
      return { success: false, error: "Session is inactive or unverified" };
    }

    if (!verifyDriverToken(session.id, session.routeId, driverToken)) {
      return { success: false, error: "Unauthorized driver token" };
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
      speed != null && Number.isFinite(speed) && speed >= 0 && speed <= 250 ? speed : null;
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

    if (typeof sessionId !== "string" || typeof driverToken !== "string") {
      return { success: false, error: "Invalid session parameters" };
    }

    const session = await prisma.busSession.findUnique({
      where: { id: sessionId },
    });

    if (!session) {
      return { success: false, error: "Session not found" };
    }

    if (!verifyDriverToken(session.id, session.routeId, driverToken)) {
      return { success: false, error: "Unauthorized driver token" };
    }

    if (session.validationPhotoUrl) {
      await deleteStoredFile(session.validationPhotoUrl).catch(() => {});
    }

    await prisma.busSession.delete({
      where: { id: sessionId },
    });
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

    if (!sessionId || !driverToken) return { success: false };

    const session = await prisma.busSession.findUnique({
      where: { id: sessionId },
    });
    if (!session) {
      return { success: false };
    }

    if (!verifyDriverToken(session.id, session.routeId, driverToken)) {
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
