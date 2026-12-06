"use server";

import prisma from "@/lib/prisma";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { formatDhakaDate, formatDhakaTime } from "@/lib/timezone";

export async function getEvents() {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };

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
        time: e.eventDate ? formatDhakaTime(e.eventDate) : undefined,
        location:
          e.type === "URGENT"
            ? "Campus-wide Notice"
            : e.type === "GENERAL"
              ? "SEU Administration"
              : "SEU Permanent Campus",
        type: e.type,
      })),
    };
  } catch (err) {
    console.error("Failed to fetch events", err);
    return { error: "Failed to fetch events" };
  }
}
