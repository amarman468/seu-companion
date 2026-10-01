"use server";

import prisma from "@/lib/prisma";

export async function getEvents() {
  try {
    const events = await prisma.announcement.findMany({
      orderBy: { createdAt: "desc" }
    });

    return {
      data: events.map(e => ({
        id: e.id,
        title: e.title,
        description: e.content,
        date: e.eventDate ? e.eventDate.toLocaleDateString() : e.createdAt.toLocaleDateString(),
        time: "TBA", // Could be parsed from eventDate in real app
        location: "SEU Campus", // Assuming default for now
        type: e.type, 
        attendees: Math.floor(Math.random() * 50) + 10 // Mock attendee count for UI flair
      }))
    };
  } catch (err) {
    console.error("Failed to fetch events", err);
    return { error: "Failed to fetch events" };
  }
}
