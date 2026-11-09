"use server";

import prisma from "@/lib/prisma";
import { auth } from "@/auth";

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
    // Only fetch updates that haven't expired
    const updates = await prisma.busUpdate.findMany({
      where: {
        expiresAt: {
          gt: new Date()
        }
      },
      include: {
        user: { select: { name: true } }
      },
      orderBy: { reportedAt: "desc" }
    });

    return {
      data: updates.map(u => ({
        id: u.id,
        route: u.routeName,
        location: u.location,
        reporter: u.user.name || "Student",
        time: formatRelativeTime(u.reportedAt),
        direction: u.direction || "Towards Campus",
        note: u.note || undefined
      }))
    };
  } catch (err) {
    console.error("Failed to fetch bus updates", err);
    return { error: "Failed to fetch updates" };
  }
}

export async function reportBusLocation({ route, location, direction, note }: { route: string, location: string, direction: string, note?: string }) {
  try {
    const session = await auth();
    if (!session?.user?.id) return { error: "Unauthorized" };

    // Set expiration to 2 hours from now
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 2);

    await prisma.busUpdate.create({
      data: {
        userId: session.user.id,
        routeName: route,
        location,
        direction,
        note,
        expiresAt,
      }
    });

    return { success: true };
  } catch (err) {
    console.error("Failed to report location", err);
    return { error: "Failed to report location" };
  }
}

export async function getLiveBusLocations() {
  try {
    // Find active sessions that have had a location update in the last 15 minutes
    const fifteenMinsAgo = new Date(Date.now() - 15 * 60 * 1000);
    
    const activeSessions = await prisma.busSession.findMany({
      where: {
        isActive: true,
        locations: {
          some: { timestamp: { gte: fifteenMinsAgo } }
        }
      },
      include: {
        locations: {
          orderBy: { timestamp: 'desc' },
          take: 1
        }
      }
    });

    const locations = activeSessions
      .filter(s => s.locations.length > 0)
      .map(s => {
        const loc = s.locations[0];
        return {
          id: s.routeId,
          routeId: s.routeId,
          latitude: loc.latitude,
          longitude: loc.longitude,
          speed: loc.speed,
          heading: loc.heading,
          timestamp: loc.timestamp
        };
      });

    return { success: true, data: locations };
  } catch (err) {
    console.error("Failed to fetch live locations", err);
    return { success: false, error: "Failed to fetch live locations" };
  }
}
