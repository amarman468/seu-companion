"use server";
import prisma from "@/lib/prisma";
import {  } from "next/cache";

const DRIVER_PIN = process.env.DRIVER_PIN || "1234";

export async function createBusSession(routeId: string, pin: string) {
  try {
    if (pin !== DRIVER_PIN) {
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
        driverPin: pin,
        isActive: true,
      }
    });

    return { success: true, sessionId: session.id };
  } catch (error) {
    console.error("Failed to create bus session:", error);
    return { success: false, error: "Database error" };
  }
}

export async function uploadValidationPhoto(sessionId: string, formData: FormData) {
  try {
    const file = formData.get("file") as File;
    if (!file) return { success: false, error: "No file provided" };

    // Enforce max 5MB file size
    if (file.size > 5 * 1024 * 1024) {
      return { success: false, error: "Photo must be less than 5MB" };
    }

    // In a real app, upload to a storage bucket (AWS S3, Supabase Storage, Vercel Blob)
    // For now, we simulate success and save a dummy URL since actual storage integration depends on the provider.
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

export async function broadcastLocation(sessionId: string, latitude: number, longitude: number, speed?: number | null, heading?: number | null) {
  try {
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

export async function endBusSession(sessionId: string) {
  try {
    await prisma.busSession.delete({
      where: { id: sessionId }
    });
    return { success: true };
  } catch (error) {
    console.error("Failed to delete session:", error);
    return { success: false, error: "Failed to end session" };
  }
}

export async function verifyBusSession(sessionId: string) {
  try {
    const session = await prisma.busSession.findUnique({
      where: { id: sessionId }
    });
    if (session && session.isActive) {
      return { success: true, routeId: session.routeId };
    }
    return { success: false };
  } catch {
    return { success: false };
  }
}
