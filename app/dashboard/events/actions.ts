"use server";

import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import { formatDhakaDate, formatDhakaTime } from "@/lib/timezone";

export async function getEvents() {
  try {
    const session = await auth();
    if (!session?.user?.id || session.user.role === "DRIVER") return { error: "Unauthorized" };

    const events = await prisma.announcement.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    return {
      data: events.map((e) => ({
        id: e.id,
        title: e.title,
        description: e.content,
        date: formatDhakaDate(e.eventDate ?? e.createdAt),
        time: e.eventDate
          ? formatDhakaTime(e.eventDate)
          : undefined,
        location: "SEU Permanent Campus",
        type: e.type,
      })),
    };
  } catch (err) {
    console.error("Failed to fetch events", err);
    return { error: "Failed to fetch events" };
  }
}
