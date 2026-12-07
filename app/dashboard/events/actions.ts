"use server";

import prisma from "@/lib/prisma";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { formatDhakaDate, formatDhakaTime } from "@/lib/timezone";
import { unstable_cache } from "next/cache";
import { CACHE_TAGS } from "@/lib/cache-tags";

const getCachedEvents = unstable_cache(
  async () => {
    const events = await prisma.announcement.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    return events.map((e) => ({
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
    }));
  },
  ["campus-events-v1"],
  { tags: [CACHE_TAGS.events], revalidate: 120 }
);

export async function getEvents() {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };

    const data = await getCachedEvents();
    return { data };
  } catch (err) {
    console.error("Failed to fetch events", err);
    return { error: "Failed to fetch events" };
  }
}
