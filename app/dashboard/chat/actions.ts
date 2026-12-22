"use server";

import prisma from "@/lib/prisma";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { isFeatureEnabledForRole } from "@/lib/site-config";
import { formatDhakaDate, formatDhakaTime } from "@/lib/timezone";
import { z } from "zod";

const ALLOWED_ROOMS = ["general", "academics", "exams", "tech", "business"] as const;
type ChatRoom = (typeof ALLOWED_ROOMS)[number];

const cuidSchema = z.string().cuid();
const sendSchema = z.object({
  room: z.enum(ALLOWED_ROOMS).default("general"),
  content: z
    .string()
    .trim()
    .min(1, "Message cannot be empty.")
    .max(600, "Message must be 600 characters or fewer."),
});

export interface ChatMessageDto {
  id: string;
  room: ChatRoom;
  content: string;
  likes: number;
  likedByMe: boolean;
  canDelete: boolean;
  isMine: boolean;
  authorName: string;
  authorDept: string | null;
  authorBatch: string | null;
  isAdmin: boolean;
  timeLabel: string;
  dateLabel: string;
  createdAtIso: string;
}

function normalizeRoom(room?: string): ChatRoom {
  if (room && (ALLOWED_ROOMS as readonly string[]).includes(room)) {
    return room as ChatRoom;
  }
  return "general";
}

export async function getChatMessages(roomInput?: string) {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };

    const userId = authRes.user.id;
    const isAdmin = authRes.user.role === "ADMIN";
    const room = normalizeRoom(roomInput);
    const activeSince = new Date(Date.now() - 15 * 60 * 1000);

    const [messagesDesc, activeUsers, roomCountsRaw] = await Promise.all([
      prisma.campusChatMessage.findMany({
        where: { room, isDeleted: false },
        orderBy: { createdAt: "desc" },
        take: 80,
        include: {
          user: {
            select: {
              name: true,
              batch: true,
              role: true,
              department: { select: { code: true } },
            },
          },
          likedBy: {
            where: { userId },
            select: { id: true },
          },
        },
      }),
      prisma.campusChatMessage.findMany({
        where: { isDeleted: false, createdAt: { gte: activeSince } },
        distinct: ["userId"],
        select: { userId: true },
      }),
      prisma.campusChatMessage.groupBy({
        by: ["room"],
        where: { isDeleted: false },
        _count: { _all: true },
      }),
    ]);

    const activeUserIds = new Set(activeUsers.map((u) => u.userId));
    activeUserIds.add(userId);

    const roomCounts: Record<ChatRoom, number> = {
      general: 0,
      academics: 0,
      exams: 0,
      tech: 0,
      business: 0,
    };
    for (const row of roomCountsRaw) {
      if ((ALLOWED_ROOMS as readonly string[]).includes(row.room)) {
        roomCounts[row.room as ChatRoom] = row._count._all;
      }
    }

    const messages: ChatMessageDto[] = messagesDesc.reverse().map((m) => ({
      id: m.id,
      room: normalizeRoom(m.room),
      content: m.content,
      likes: m.likes,
      likedByMe: m.likedBy.length > 0,
      canDelete: isAdmin || m.userId === userId,
      isMine: m.userId === userId,
      authorName: m.user?.name || "SEU Student",
      authorDept: m.user?.department?.code || null,
      authorBatch: m.user?.batch || null,
      isAdmin: m.user?.role === "ADMIN",
      timeLabel: formatDhakaTime(m.createdAt),
      dateLabel: formatDhakaDate(m.createdAt),
      createdAtIso: m.createdAt.toISOString(),
    }));

    return {
      data: {
        room,
        messages,
        activeCount: activeUserIds.size,
        roomCounts,
      },
    };
  } catch (err) {
    console.error("Failed to fetch UniChat messages:", err);
    return { error: "Failed to load UniChat messages." };
  }
}

export async function sendChatMessage(raw: { room: string; content: string }) {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };

    if (!(await isFeatureEnabledForRole("uniChat", authRes.user.role))) {
      return { error: "UniChat posting is temporarily paused by the administrator." };
    }

    const parsed = sendSchema.safeParse(raw);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message || "Invalid message." };
    }

    const rl = await checkPersistentRateLimit(`chat-send:${authRes.user.id}`, {
      maxRequests: 20,
      windowSeconds: 300,
    });
    if (!rl.success) {
      return {
        error: `Slow down a bit — try again in ${Math.ceil(rl.resetInSeconds)}s.`,
      };
    }

    const created = await prisma.campusChatMessage.create({
      data: {
        userId: authRes.user.id,
        room: parsed.data.room,
        content: parsed.data.content,
      },
      include: {
        user: {
          select: {
            name: true,
            batch: true,
            role: true,
            department: { select: { code: true } },
          },
        },
      },
    });

    const dto: ChatMessageDto = {
      id: created.id,
      room: parsed.data.room,
      content: created.content,
      likes: 0,
      likedByMe: false,
      canDelete: true,
      isMine: true,
      authorName: created.user?.name || "SEU Student",
      authorDept: created.user?.department?.code || null,
      authorBatch: created.user?.batch || null,
      isAdmin: created.user?.role === "ADMIN",
      timeLabel: formatDhakaTime(created.createdAt),
      dateLabel: formatDhakaDate(created.createdAt),
      createdAtIso: created.createdAt.toISOString(),
    };

    return { success: true, data: dto };
  } catch (err) {
    console.error("Failed to send UniChat message:", err);
    return { error: "Failed to send message." };
  }
}

export async function toggleChatLike(messageId: string) {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };

    const parsedId = cuidSchema.safeParse(messageId);
    if (!parsedId.success) return { error: "Invalid message ID." };

    const rl = await checkPersistentRateLimit(`chat-like:${authRes.user.id}`, {
      maxRequests: 120,
      windowSeconds: 3600,
    });
    if (!rl.success) return { error: "Too many reactions. Try again shortly." };

    const userId = authRes.user.id;
    const safeId = parsedId.data;

    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "CampusChatMessage" WHERE "id" = ${safeId} FOR UPDATE`;
      const msg = await tx.campusChatMessage.findUnique({
        where: { id: safeId },
        select: { id: true, isDeleted: true },
      });
      if (!msg || msg.isDeleted) {
        throw new Error("NOT_FOUND");
      }

      const existing = await tx.campusChatLike.findUnique({
        where: { messageId_userId: { messageId: safeId, userId } },
      });

      let likedByMe = true;
      if (existing) {
        await tx.campusChatLike.delete({ where: { id: existing.id } });
        likedByMe = false;
      } else {
        await tx.campusChatLike.create({
          data: { messageId: safeId, userId },
        });
      }

      const count = await tx.campusChatLike.count({ where: { messageId: safeId } });
      await tx.campusChatMessage.update({
        where: { id: safeId },
        data: { likes: count },
      });

      return { likes: count, likedByMe };
    });

    return { success: true, ...result };
  } catch (err) {
    if (err instanceof Error && err.message === "NOT_FOUND") {
      return { error: "Message no longer exists." };
    }
    console.error("Failed to toggle UniChat like:", err);
    return { error: "Failed to react to message." };
  }
}

export async function deleteChatMessage(messageId: string) {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };

    const parsedId = cuidSchema.safeParse(messageId);
    if (!parsedId.success) return { error: "Invalid message ID." };

    const rl = await checkPersistentRateLimit(`chat-delete:${authRes.user.id}`, {
      maxRequests: 30,
      windowSeconds: 3600,
    });
    if (!rl.success) return { error: "Too many delete requests. Try again shortly." };

    const existing = await prisma.campusChatMessage.findUnique({
      where: { id: parsedId.data },
      select: { id: true, userId: true, isDeleted: true },
    });
    if (!existing || existing.isDeleted) {
      return { error: "Message not found." };
    }
    if (existing.userId !== authRes.user.id && authRes.user.role !== "ADMIN") {
      return { error: "You can only delete your own messages." };
    }

    await prisma.campusChatMessage.update({
      where: { id: existing.id },
      data: { isDeleted: true },
    });

    return { success: true };
  } catch (err) {
    console.error("Failed to delete UniChat message:", err);
    return { error: "Failed to delete message." };
  }
}
