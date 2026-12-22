"use server";

import prisma from "@/lib/prisma";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { formatDhakaDate, formatDhakaTime } from "@/lib/timezone";
import { unstable_cache } from "next/cache";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { getOfficialSeuNotices } from "@/lib/seu-live-sync";

export interface UnifiedCampusEvent {
  id: string;
  title: string;
  description: string;
  date: string;
  time?: string;
  location?: string;
  type: string;
  source: "CAMPUS_ADMIN" | "OFFICIAL_SEU";
  externalUrl?: string;
  sortTs: number;
}

const getCachedAdminEvents = unstable_cache(
  async (): Promise<UnifiedCampusEvent[]> => {
    const events = await prisma.announcement.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    return events.map((e) => {
      const refDate = e.eventDate ?? e.createdAt;
      return {
        id: e.id,
        title: e.title,
        description: e.content,
        date: formatDhakaDate(refDate),
        time: e.eventDate ? formatDhakaTime(e.eventDate) : undefined,
        location:
          e.type === "URGENT"
            ? "Campus-wide Notice"
            : e.type === "GENERAL"
              ? "SEU Administration"
              : "SEU Permanent Campus",
        type: e.type,
        source: "CAMPUS_ADMIN",
        sortTs: new Date(refDate).getTime(),
      };
    });
  },
  ["campus-events-v2"],
  { tags: [CACHE_TAGS.events], revalidate: 120 }
);

export async function getEvents() {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };

    const [adminEvents, official] = await Promise.all([
      getCachedAdminEvents(),
      getOfficialSeuNotices(),
    ]);

    const officialEvents: UnifiedCampusEvent[] = official.items.slice(0, 35).map((item) => {
      const parsedDt = new Date(item.publishedAt);
      const validDt = Number.isNaN(parsedDt.getTime()) ? new Date(0) : parsedDt;
      const isUrgent = /closure|closed|urgent|cancel|postpone|deadline|last date|exam/i.test(
        item.title
      );
      return {
        id: item.id,
        title: item.title,
        description:
          item.excerpt ||
          `Official ${item.category.toLowerCase()} published on Southeast University's website (seu.edu.bd).`,
        date: validDt.getTime() > 0 ? formatDhakaDate(validDt) : "Recent",
        location: "Official seu.edu.bd",
        // Use NEWS for official articles so press releases don't show a misleading local RSVP button
        type: item.category === "Notice" ? (isUrgent ? "URGENT" : "GENERAL") : "NEWS",
        source: "OFFICIAL_SEU",
        externalUrl: /^https:\/\//i.test(item.url) ? item.url : undefined,
        sortTs: validDt.getTime(),
      };
    });

    const combined = [...adminEvents, ...officialEvents].sort((a, b) => b.sortTs - a.sortTs);
    return {
      data: combined,
      meta: {
        officialLive: official.isLive,
        officialCount: officialEvents.length,
        syncedAt: official.syncedAt,
      },
    };
  } catch (err) {
    console.error("Failed to fetch events", err);
    return { error: "Failed to fetch events" };
  }
}
