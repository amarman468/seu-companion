"use server";

import prisma from "@/lib/prisma";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { isFeatureEnabledForRole } from "@/lib/site-config";
import { formatDhakaDate, formatDhakaTime } from "@/lib/timezone";
import {
  ALLOWED_CHAT_REACTIONS,
  MESSAGE_EDIT_WINDOW_MS,
  UNICHAT_ROOMS,
  isValidChatReaction,
  type AllowedChatReaction,
  type UniChatRoomId,
} from "@/lib/unichat-utils";
import { z } from "zod";

const ALLOWED_ROOM_IDS = UNICHAT_ROOMS.map((r) => r.id) as [
  UniChatRoomId,
  ...UniChatRoomId[],
];

const cuidSchema = z.string().cuid();

const sendSchema = z.object({
  room: z.enum(ALLOWED_ROOM_IDS).default("general"),
  content: z
    .string()
    .trim()
    .min(1, "Message cannot be empty.")
    .max(800, "Message must be 800 characters or fewer."),
  replyToId: z.string().cuid().optional().nullable(),
});

const editSchema = z.object({
  messageId: z.string().cuid(),
  content: z
    .string()
    .trim()
    .min(1, "Message cannot be empty.")
    .max(800, "Message must be 800 characters or fewer."),
});

export interface ChatReactionSummary {
  emoji: AllowedChatReaction;
  count: number;
  reactedByMe: boolean;
}

export interface ChatReplyPreview {
  id: string;
  authorName: string;
  content: string;
  isDeleted: boolean;
}

export interface ChatMessageDto {
  id: string;
  room: UniChatRoomId;
  content: string;
  likes: number;
  likedByMe: boolean;
  reactions: ChatReactionSummary[];
  replyTo: ChatReplyPreview | null;
  isPinned: boolean;
  editedAtIso: string | null;
  canDelete: boolean;
  canEdit: boolean;
  canPin: boolean;
  isMine: boolean;
  authorId: string;
  authorName: string;
  authorAvatarUrl: string | null;
  authorDept: string | null;
  authorBatch: string | null;
  isAdmin: boolean;
  timeLabel: string;
  dateLabel: string;
  createdAtIso: string;
}

export interface RoomSummaryDto {
  id: UniChatRoomId;
  messageCount: number;
  unreadCount: number;
  lastMessageText: string | null;
  lastMessageAuthor: string | null;
  lastMessageAtIso: string | null;
}

export interface ActiveMemberDto {
  id: string;
  name: string;
  avatarUrl: string | null;
  dept: string | null;
  batch: string | null;
  isAdmin: boolean;
  isOnline: boolean;
}

function normalizeRoom(room?: string): UniChatRoomId {
  if (room && (ALLOWED_ROOM_IDS as readonly string[]).includes(room)) {
    return room as UniChatRoomId;
  }
  return "general";
}

function resolveAvatarUrl(userId: string, image?: string | null): string | null {
  if (!image) return null;
  return `/api/avatar/${userId}`;
}

function buildReactionsSummary(
  rows: Array<{ userId: string; emoji: string }>,
  viewerId: string
): ChatReactionSummary[] {
  const map = new Map<AllowedChatReaction, { count: number; reactedByMe: boolean }>();
  for (const r of rows) {
    const emoji: AllowedChatReaction = isValidChatReaction(r.emoji) ? r.emoji : "❤️";
    const cur = map.get(emoji) ?? { count: 0, reactedByMe: false };
    cur.count += 1;
    if (r.userId === viewerId) cur.reactedByMe = true;
    map.set(emoji, cur);
  }
  return ALLOWED_CHAT_REACTIONS.filter((e) => map.has(e)).map((emoji) => ({
    emoji,
    count: map.get(emoji)!.count,
    reactedByMe: map.get(emoji)!.reactedByMe,
  }));
}

interface RawMessageWithRelations {
  id: string;
  userId: string;
  room: string;
  content: string;
  likes: number;
  isPinned: boolean;
  editedAt: Date | null;
  createdAt: Date;
  user: {
    id: string;
    name: string | null;
    image: string | null;
    batch: string | null;
    role: string;
    department: { code: string } | null;
  };
  replyTo?: {
    id: string;
    content: string;
    isDeleted: boolean;
    user: { name: string | null };
  } | null;
  likedBy: Array<{ userId: string; emoji: string }>;
}

function toMessageDto(
  m: RawMessageWithRelations,
  viewerId: string,
  viewerIsAdmin: boolean,
  nowMs: number = Date.now()
): ChatMessageDto {
  const reactions = buildReactionsSummary(m.likedBy, viewerId);
  const totalReactions = reactions.reduce((sum, r) => sum + r.count, 0);
  const heart = reactions.find((r) => r.emoji === "❤️");
  const isMine = m.userId === viewerId;
  const withinEditWindow = nowMs - m.createdAt.getTime() <= MESSAGE_EDIT_WINDOW_MS;

  return {
    id: m.id,
    room: normalizeRoom(m.room),
    content: m.content,
    likes: totalReactions,
    likedByMe: Boolean(heart?.reactedByMe),
    reactions,
    replyTo: m.replyTo
      ? {
          id: m.replyTo.id,
          authorName: m.replyTo.user?.name || "SEU Student",
          content: m.replyTo.isDeleted
            ? "Original message was deleted"
            : m.replyTo.content.slice(0, 140),
          isDeleted: m.replyTo.isDeleted,
        }
      : null,
    isPinned: m.isPinned,
    editedAtIso: m.editedAt ? m.editedAt.toISOString() : null,
    canDelete: viewerIsAdmin || isMine,
    canEdit: viewerIsAdmin || (isMine && withinEditWindow),
    canPin: viewerIsAdmin,
    isMine,
    authorId: m.userId,
    authorName: m.user?.name || "SEU Student",
    authorAvatarUrl: resolveAvatarUrl(m.userId, m.user?.image),
    authorDept: m.user?.department?.code || null,
    authorBatch: m.user?.batch || null,
    isAdmin: m.user?.role === "ADMIN",
    timeLabel: formatDhakaTime(m.createdAt),
    dateLabel: formatDhakaDate(m.createdAt),
    createdAtIso: m.createdAt.toISOString(),
  };
}

const MESSAGE_INCLUDE = {
  user: {
    select: {
      id: true,
      name: true,
      image: true,
      batch: true,
      role: true,
      department: { select: { code: true } },
    },
  },
  replyTo: {
    select: {
      id: true,
      content: true,
      isDeleted: true,
      user: { select: { name: true } },
    },
  },
  likedBy: {
    select: { userId: true, emoji: true },
  },
} as const;

async function computeRoomSummaries(
  viewerId: string,
  activeRoom: UniChatRoomId
): Promise<RoomSummaryDto[]> {
  const [countsRaw, latestPerRoom, userStates] = await Promise.all([
    prisma.campusChatMessage.groupBy({
      by: ["room"],
      where: { isDeleted: false, room: { in: ALLOWED_ROOM_IDS } },
      _count: { _all: true },
    }),
    Promise.all(
      ALLOWED_ROOM_IDS.map((roomId) =>
        prisma.campusChatMessage.findFirst({
          where: { room: roomId, isDeleted: false },
          orderBy: { createdAt: "desc" },
          select: {
            room: true,
            content: true,
            createdAt: true,
            user: { select: { name: true } },
          },
        })
      )
    ),
    prisma.campusChatState.findMany({
      where: { userId: viewerId, room: { in: ALLOWED_ROOM_IDS } },
      select: { room: true, lastReadAt: true },
    }),
  ]);

  const countMap = new Map<string, number>();
  for (const row of countsRaw) {
    countMap.set(row.room, row._count._all);
  }
  const readMap = new Map<string, Date>();
  for (const s of userStates) {
    readMap.set(s.room, s.lastReadAt);
  }

  // Only count unreads for non-active rooms where the user has visited before
  const unreadCounts = await Promise.all(
    ALLOWED_ROOM_IDS.map(async (roomId) => {
      if (roomId === activeRoom) return 0;
      const lastRead = readMap.get(roomId);
      if (!lastRead) return 0;
      return prisma.campusChatMessage.count({
        where: {
          room: roomId,
          isDeleted: false,
          userId: { not: viewerId },
          createdAt: { gt: lastRead },
        },
      });
    })
  );

  return ALLOWED_ROOM_IDS.map((roomId, idx) => {
    const latest = latestPerRoom[idx];
    return {
      id: roomId,
      messageCount: countMap.get(roomId) ?? 0,
      unreadCount: unreadCounts[idx] ?? 0,
      lastMessageText: latest ? latest.content.slice(0, 72) : null,
      lastMessageAuthor: latest ? latest.user?.name || "Student" : null,
      lastMessageAtIso: latest ? latest.createdAt.toISOString() : null,
    };
  });
}

export async function getChatMessages(
  roomInput?: string,
  options?: { markRead?: boolean }
) {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };

    const userId = authRes.user.id;
    const isAdmin = authRes.user.role === "ADMIN";
    const room = normalizeRoom(roomInput);
    const now = new Date();
    const nowMs = now.getTime();
    const onlineCutoff = new Date(nowMs - 5 * 60 * 1000);
    const recentActiveCutoff = new Date(nowMs - 20 * 60 * 1000);
    const shouldMarkRead = options?.markRead !== false;

    // Update caller presence & read cursor in this room
    await prisma.campusChatState
      .upsert({
        where: { userId_room: { userId, room } },
        update: {
          lastSeenAt: now,
          ...(shouldMarkRead ? { lastReadAt: now } : {}),
        },
        create: {
          userId,
          room,
          lastSeenAt: now,
          lastReadAt: now,
        },
      })
      .catch(() => {});

    const PAGE_SIZE = 60;
    const [
      messagesDesc,
      pinnedRaw,
      typingStates,
      onlineStates,
      recentSpeakers,
      roomSummaries,
    ] = await Promise.all([
      prisma.campusChatMessage.findMany({
        where: { room, isDeleted: false },
        orderBy: { createdAt: "desc" },
        take: PAGE_SIZE + 1,
        include: MESSAGE_INCLUDE,
      }),
      prisma.campusChatMessage.findFirst({
        where: { room, isPinned: true, isDeleted: false },
        orderBy: { createdAt: "desc" },
        include: MESSAGE_INCLUDE,
      }),
      prisma.campusChatState.findMany({
        where: {
          room,
          userId: { not: userId },
          typingUntil: { gt: now },
        },
        select: { user: { select: { name: true } } },
        take: 5,
      }),
      prisma.campusChatState.findMany({
        where: { lastSeenAt: { gte: onlineCutoff } },
        distinct: ["userId"],
        select: {
          user: {
            select: {
              id: true,
              name: true,
              image: true,
              batch: true,
              role: true,
              department: { select: { code: true } },
            },
          },
        },
        take: 40,
      }),
      prisma.campusChatMessage.findMany({
        where: { room, isDeleted: false, createdAt: { gte: recentActiveCutoff } },
        distinct: ["userId"],
        select: {
          user: {
            select: {
              id: true,
              name: true,
              image: true,
              batch: true,
              role: true,
              department: { select: { code: true } },
            },
          },
        },
        take: 30,
      }),
      computeRoomSummaries(userId, room),
    ]);

    const hasMoreOlder = messagesDesc.length > PAGE_SIZE;
    const pageRows = hasMoreOlder ? messagesDesc.slice(0, PAGE_SIZE) : messagesDesc;

    const memberMap = new Map<string, ActiveMemberDto>();
    for (const s of onlineStates) {
      const u = s.user;
      memberMap.set(u.id, {
        id: u.id,
        name: u.name || "SEU Student",
        avatarUrl: resolveAvatarUrl(u.id, u.image),
        dept: u.department?.code || null,
        batch: u.batch || null,
        isAdmin: u.role === "ADMIN",
        isOnline: true,
      });
    }
    for (const sp of recentSpeakers) {
      const u = sp.user;
      if (!memberMap.has(u.id)) {
        memberMap.set(u.id, {
          id: u.id,
          name: u.name || "SEU Student",
          avatarUrl: resolveAvatarUrl(u.id, u.image),
          dept: u.department?.code || null,
          batch: u.batch || null,
          isAdmin: u.role === "ADMIN",
          isOnline: false,
        });
      }
    }

    const activeMembers = Array.from(memberMap.values()).sort((a, b) => {
      if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
      return a.name.localeCompare(b.name);
    });

    const roomCounts: Record<UniChatRoomId, number> = {
      general: 0,
      academics: 0,
      exams: 0,
      tech: 0,
      business: 0,
    };
    for (const summary of roomSummaries) {
      roomCounts[summary.id] = summary.messageCount;
    }

    const messages = pageRows
      .reverse()
      .map((m) => toMessageDto(m as RawMessageWithRelations, userId, isAdmin, nowMs));

    const pinnedMessage = pinnedRaw
      ? toMessageDto(pinnedRaw as RawMessageWithRelations, userId, isAdmin, nowMs)
      : null;

    const typingUsers = typingStates
      .map((t) => (t.user?.name || "Someone").split(" ")[0])
      .filter(Boolean);

    return {
      data: {
        room,
        messages,
        hasMoreOlder,
        pinnedMessage,
        typingUsers,
        activeMembers,
        activeCount: Math.max(1, activeMembers.filter((m) => m.isOnline).length),
        roomCounts,
        roomSummaries,
        currentUser: {
          id: userId,
          name: authRes.user.name || "You",
          isAdmin,
        },
      },
    };
  } catch (err) {
    console.error("Failed to fetch UniChat messages:", err);
    return { error: "Failed to load UniChat messages." };
  }
}

export async function loadOlderChatMessages(roomInput: string, beforeIso: string) {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };

    const parsedDate = new Date(beforeIso);
    if (Number.isNaN(parsedDate.getTime())) {
      return { error: "Invalid pagination cursor." };
    }

    const room = normalizeRoom(roomInput);
    const BATCH = 40;
    const rows = await prisma.campusChatMessage.findMany({
      where: {
        room,
        isDeleted: false,
        createdAt: { lt: parsedDate },
      },
      orderBy: { createdAt: "desc" },
      take: BATCH + 1,
      include: MESSAGE_INCLUDE,
    });

    const hasMoreOlder = rows.length > BATCH;
    const slice = hasMoreOlder ? rows.slice(0, BATCH) : rows;
    const isAdmin = authRes.user.role === "ADMIN";
    const nowMs = Date.now();

    return {
      data: {
        messages: slice
          .reverse()
          .map((m) => toMessageDto(m as RawMessageWithRelations, authRes.user.id, isAdmin, nowMs)),
        hasMoreOlder,
      },
    };
  } catch (err) {
    console.error("Failed to load older UniChat messages:", err);
    return { error: "Could not load earlier messages." };
  }
}

export async function sendChatMessage(raw: {
  room: string;
  content: string;
  replyToId?: string | null;
}) {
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
      maxRequests: 25,
      windowSeconds: 300,
    });
    if (!rl.success) {
      return {
        error: `Slow down a bit — try again in ${Math.ceil(rl.resetInSeconds)}s.`,
      };
    }

    // Verify reply target exists and lives in the exact same room
    let verifiedReplyId: string | null = null;
    if (parsed.data.replyToId) {
      const target = await prisma.campusChatMessage.findUnique({
        where: { id: parsed.data.replyToId },
        select: { id: true, room: true, isDeleted: true },
      });
      if (!target || target.isDeleted || target.room !== parsed.data.room) {
        return { error: "The message you are replying to is unavailable in this room." };
      }
      verifiedReplyId = target.id;
    }

    const now = new Date();
    const created = await prisma.campusChatMessage.create({
      data: {
        userId: authRes.user.id,
        room: parsed.data.room,
        content: parsed.data.content,
        replyToId: verifiedReplyId,
      },
      include: MESSAGE_INCLUDE,
    });

    // Clear typing indicator and advance read cursor
    await prisma.campusChatState
      .upsert({
        where: { userId_room: { userId: authRes.user.id, room: parsed.data.room } },
        update: { typingUntil: null, lastReadAt: now, lastSeenAt: now },
        create: { userId: authRes.user.id, room: parsed.data.room, lastReadAt: now, lastSeenAt: now },
      })
      .catch(() => {});

    const dto = toMessageDto(
      created as RawMessageWithRelations,
      authRes.user.id,
      authRes.user.role === "ADMIN",
      now.getTime()
    );

    return { success: true, data: dto };
  } catch (err) {
    console.error("Failed to send UniChat message:", err);
    return { error: "Failed to send message." };
  }
}

export async function editChatMessage(raw: { messageId: string; content: string }) {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };

    if (!(await isFeatureEnabledForRole("uniChat", authRes.user.role))) {
      return { error: "UniChat editing is temporarily paused." };
    }

    const parsed = editSchema.safeParse(raw);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message || "Invalid edit." };
    }

    const rl = await checkPersistentRateLimit(`chat-edit:${authRes.user.id}`, {
      maxRequests: 30,
      windowSeconds: 3600,
    });
    if (!rl.success) return { error: "Too many edits. Try again shortly." };

    const existing = await prisma.campusChatMessage.findUnique({
      where: { id: parsed.data.messageId },
      select: { id: true, userId: true, isDeleted: true, createdAt: true },
    });
    if (!existing || existing.isDeleted) {
      return { error: "Message not found." };
    }

    const isAdmin = authRes.user.role === "ADMIN";
    const isMine = existing.userId === authRes.user.id;
    if (!isAdmin && !isMine) {
      return { error: "You can only edit your own messages." };
    }
    if (!isAdmin && Date.now() - existing.createdAt.getTime() > MESSAGE_EDIT_WINDOW_MS) {
      return { error: "Messages can only be edited within 15 minutes of sending." };
    }

    const updated = await prisma.campusChatMessage.update({
      where: { id: existing.id },
      data: {
        content: parsed.data.content,
        editedAt: new Date(),
      },
      include: MESSAGE_INCLUDE,
    });

    return {
      success: true,
      data: toMessageDto(
        updated as RawMessageWithRelations,
        authRes.user.id,
        isAdmin
      ),
    };
  } catch (err) {
    console.error("Failed to edit UniChat message:", err);
    return { error: "Failed to edit message." };
  }
}

export async function toggleChatReaction(messageId: string, rawEmoji: string) {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };

    const parsedId = cuidSchema.safeParse(messageId);
    if (!parsedId.success) return { error: "Invalid message ID." };
    if (!isValidChatReaction(rawEmoji)) {
      return { error: "Unsupported reaction emoji." };
    }

    const rl = await checkPersistentRateLimit(`chat-like:${authRes.user.id}`, {
      maxRequests: 150,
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
        where: {
          messageId_userId_emoji: { messageId: safeId, userId, emoji: rawEmoji },
        },
      });

      if (existing) {
        await tx.campusChatLike.delete({ where: { id: existing.id } });
      } else {
        await tx.campusChatLike.create({
          data: { messageId: safeId, userId, emoji: rawEmoji },
        });
      }

      const allReactions = await tx.campusChatLike.findMany({
        where: { messageId: safeId },
        select: { userId: true, emoji: true },
      });

      const count = allReactions.length;
      await tx.campusChatMessage.update({
        where: { id: safeId },
        data: { likes: count },
      });

      const reactions = buildReactionsSummary(allReactions, userId);
      const heart = reactions.find((r) => r.emoji === "❤️");
      return { likes: count, likedByMe: Boolean(heart?.reactedByMe), reactions };
    });

    return { success: true, ...result };
  } catch (err) {
    if (err instanceof Error && err.message === "NOT_FOUND") {
      return { error: "Message no longer exists." };
    }
    console.error("Failed to toggle UniChat reaction:", err);
    return { error: "Failed to react to message." };
  }
}

export async function toggleChatLike(messageId: string) {
  return toggleChatReaction(messageId, "❤️");
}

export async function togglePinChatMessage(messageId: string) {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };
    if (authRes.user.role !== "ADMIN") {
      return { error: "Only administrators can pin messages." };
    }

    const parsedId = cuidSchema.safeParse(messageId);
    if (!parsedId.success) return { error: "Invalid message ID." };

    const target = await prisma.campusChatMessage.findUnique({
      where: { id: parsedId.data },
      select: { id: true, room: true, isPinned: true, isDeleted: true },
    });
    if (!target || target.isDeleted) {
      return { error: "Message not found." };
    }

    const nextPinned = !target.isPinned;
    await prisma.$transaction(async (tx) => {
      if (nextPinned) {
        await tx.campusChatMessage.updateMany({
          where: { room: target.room, isPinned: true },
          data: { isPinned: false },
        });
      }
      await tx.campusChatMessage.update({
        where: { id: target.id },
        data: { isPinned: nextPinned },
      });
    });

    return { success: true, isPinned: nextPinned };
  } catch (err) {
    console.error("Failed to pin UniChat message:", err);
    return { error: "Failed to update pin." };
  }
}

export async function setChatTyping(roomInput: string, isTyping: boolean) {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { ok: false };

    const room = normalizeRoom(roomInput);
    const now = new Date();
    const typingUntil = isTyping ? new Date(now.getTime() + 5_500) : null;

    await prisma.campusChatState.upsert({
      where: { userId_room: { userId: authRes.user.id, room } },
      update: { typingUntil, lastSeenAt: now },
      create: {
        userId: authRes.user.id,
        room,
        typingUntil,
        lastSeenAt: now,
        lastReadAt: now,
      },
    });
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

export async function searchChatMessages(roomInput: string, rawQuery: string) {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };

    const query = rawQuery.trim().slice(0, 100);
    if (query.length < 2) return { data: [] as ChatMessageDto[] };

    const room = normalizeRoom(roomInput);
    const rows = await prisma.campusChatMessage.findMany({
      where: {
        room,
        isDeleted: false,
        OR: [
          { content: { contains: query, mode: "insensitive" } },
          { user: { name: { contains: query, mode: "insensitive" } } },
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 30,
      include: MESSAGE_INCLUDE,
    });

    const isAdmin = authRes.user.role === "ADMIN";
    const nowMs = Date.now();
    return {
      data: rows.map((m) =>
        toMessageDto(m as RawMessageWithRelations, authRes.user.id, isAdmin, nowMs)
      ),
    };
  } catch (err) {
    console.error("Failed to search UniChat messages:", err);
    return { error: "Search failed." };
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
      data: { isDeleted: true, isPinned: false },
    });

    return { success: true };
  } catch (err) {
    console.error("Failed to delete UniChat message:", err);
    return { error: "Failed to delete message." };
  }
}
