"use server";
import prisma from "@/lib/prisma";
import { signDriverToken, verifyDriverToken } from "@/lib/driver-auth";

const DRIVER_PIN = process.env.DRIVER_PIN || (process.env.NODE_ENV === "development" ? "1234" : "");

export async function createBusSession(routeId: string, pin: string) {
  try {
    if (!DRIVER_PIN || pin !== DRIVER_PIN) {
      return { success: false, error: "Invalid PIN" };
    }

    // Enforce 6 AM to 11 PM (23:00) restriction on server
    const currentHour = new Date().getHours();
    if (currentHour < 6 || currentHour >= 23) {
      return { success: false, error: "Driver portal is only available between 6:00 AM and 11:00 PM" };
    }

    // Enforce 1 active driver per route
    const existingSession = await prisma.busSession.findFirst({
      where: {
        routeId,
        isActive: true
      }
    });

    if (existingSession) {
      return { success: false, error: "Another driver is already active on this route" };
    }

    const session = await prisma.busSession.create({
      data: {
        routeId,
        isActive: true,
      }
    });

    const driverToken = signDriverToken(session.id, routeId);

    return { success: true, sessionId: session.id, driverToken };
  } catch (error) {
    console.error("Failed to create bus session:", error);
    return { success: false, error: "Database error" };
  }
}

export async function uploadValidationPhoto(sessionId: string, driverToken: string, formData: FormData) {
  try {
    const session = await prisma.busSession.findUnique({
      where: { id: sessionId }
    });

    if (!session || !session.isActive) {
      return { success: false, error: "Invalid or inactive session" };
    }

    if (!verifyDriverToken(session.id, session.routeId, driverToken)) {
      return { success: false, error: "Unauthorized driver token" };
    }

    const file = formData.get("file") as File;
    if (!file) return { success: false, error: "No file provided" };

    // Enforce max 5MB file size
    if (file.size > 5 * 1024 * 1024) {
      return { success: false, error: "Photo must be less than 5MB" };
    }

    const mockUrl = `/uploads/${file.name}`;

    await prisma.busSession.update({
      where: { id: sessionId },
      data: { validationPhotoUrl: mockUrl }
    });

    return { success: true, url: mockUrl };
  } catch (error) {
    console.error("Failed to upload photo:", error);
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
    const session = await prisma.busSession.findUnique({
      where: { id: sessionId }
    });

    if (!session || !session.isActive) {
      return { success: false, error: "Invalid or inactive session" };
    }

    if (!verifyDriverToken(session.id, session.routeId, driverToken)) {
      return { success: false, error: "Unauthorized driver token" };
    }

    await prisma.busLocation.create({
      data: {
        sessionId,
        latitude,
        longitude,
        speed: speed ?? null,
        heading: heading ?? null,
      }
    });

    return { success: true };
  } catch (error) {
    console.error("Failed to broadcast location:", error);
    return { success: false, error: "Failed to save location" };
  }
}

export async function endBusSession(sessionId: string, driverToken: string) {
  try {
    const session = await prisma.busSession.findUnique({
      where: { id: sessionId }
    });

    if (!session) {
      return { success: false, error: "Session not found" };
    }

    if (!verifyDriverToken(session.id, session.routeId, driverToken)) {
      return { success: false, error: "Unauthorized driver token" };
    }

    await prisma.busSession.delete({
      where: { id: sessionId }
    });
    return { success: true };
  } catch (error) {
    console.error("Failed to delete session:", error);
    return { success: false, error: "Failed to end session" };
  }
}

export async function verifyBusSession(sessionId: string, driverToken?: string) {
  try {
    const session = await prisma.busSession.findUnique({
      where: { id: sessionId }
    });
    if (!session || !session.isActive) {
      return { success: false };
    }

    if (driverToken && !verifyDriverToken(session.id, session.routeId, driverToken)) {
      return { success: false };
    }

    return { success: true, routeId: session.routeId };
  } catch {
    return { success: false };
  }
}
