"use server";

import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import {
  assertPageWritable,
  getLiveUniChatConfig,
  isFeatureEnabledForRole,
} from "@/lib/site-config";
import type { UniChatConfig, UniChatRoomConfig } from "@/lib/site-config-types";
import { formatDhakaDate, formatDhakaTime } from "@/lib/timezone";
import { recordAdminAudit } from "@/lib/admin-audit";
import { z } from "zod";

const cuidSchema = z.string().cuid();
const roomIdSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2)
  .max(24)
  .regex(/^[a-z0-9-]+$/);

export interface ChatReactionSummary {
  emoji: string;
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
  room: string;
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
  id: string;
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

export interface PublicUniChatClientConfig {
  rooms: UniChatRoomConfig[];
  maxMessageLength: number;
  slowModeSeconds: number;
  editWindowMinutes: number;
  pollIntervalSeconds: number;
  allowedReactions: string[];
  welcomeNotice: string;
}

function getVisibleRooms(cfg: UniChatConfig, isAdmin: boolean): UniChatRoomConfig[] {
  const rooms = isAdmin ? cfg.rooms : cfg.rooms.filter((r) => !r.isHidden);
  return rooms.length > 0 ? rooms : cfg.rooms;
}

function resolveRoomConfig(
  cfg: UniChatConfig,
  roomInput: string | undefined,
  isAdmin: boolean
): UniChatRoomConfig {
  const visible = getVisibleRooms(cfg, isAdmin);
  const candidate = roomInput?.trim().toLowerCase();
  if (candidate) {
    const found = visible.find((r) => r.id === candidate);
    if (found) return found;
  }
  return visible[0];
}

class ChatWriteDeniedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ChatWriteDeniedError";
  }
}

async function assertUniChatWriteAllowed(
  role: string | null | undefined,
  chatConfig: UniChatConfig,
  roomId: string
): Promise<{ ok: true; room: UniChatRoomConfig } | { ok: false; error: string }> {
  const isAdmin = role === "ADMIN";
  if (
    typeof isFeatureEnabledForRole === "function" &&
    !(await isFeatureEnabledForRole("uniChat", role))
  ) {
    return { ok: false, error: "UniChat posting is temporarily paused by the administrator." };
  }

  if (typeof assertPageWritable === "function") {
    const readOnlyErr = await assertPageWritable("/dashboard/chat", role, "UniChat");
    if (readOnlyErr) {
      return { ok: false, error: readOnlyErr };
    }
  }

  const targetRoom = chatConfig.rooms.find((r) => r.id === roomId);
  if (!targetRoom || (targetRoom.isHidden && !isAdmin)) {
    return { ok: false, error: "This chat room is unavailable." };
  }
  if (targetRoom.isReadOnly && !isAdmin) {
    return {
      ok: false,
      error: `#${targetRoom.label} is currently read-only (Admin announcements only).`,
    };
  }

  return { ok: true, room: targetRoom };
}

function normalizeForModeration(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u200B-\u200D\uFEFF\u00AD]/g, "")
    .toLowerCase();
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function containsBlockedWord(content: string, blockedWords: string[]): boolean {
  if (blockedWords.length === 0) return false;
  const normalized = normalizeForModeration(content);
  return blockedWords.some((word) => {
    const clean = normalizeForModeration(word).trim();
    if (clean.length < 2) return false;
    if (/^[a-z0-9]/.test(clean) && /[a-z0-9]$/.test(clean)) {
      const pattern = new RegExp(`(?:^|[^a-z0-9])${escapeRegex(clean)}(?:$|[^a-z0-9])`);
      return pattern.test(normalized);
    }
    return normalized.includes(clean);
  });
}

function resolveAvatarUrl(userId: string, image?: string | null): string | null {
  if (!image) return null;
  return `/api/avatar/${userId}`;
}

function buildReactionsSummary(
  rows: Array<{ userId: string; emoji: string }>,
  viewerId: string,
  allowedReactions: string[]
): ChatReactionSummary[] {
  const map = new Map<string, { count: number; reactedByMe: boolean }>();
  for (const r of rows) {
    const emoji = r.emoji || "❤️";
    const cur = map.get(emoji) ?? { count: 0, reactedByMe: false };
    cur.count += 1;
    if (r.userId === viewerId) cur.reactedByMe = true;
    map.set(emoji, cur);
  }
  const orderedKeys = [
    ...allowedReactions.filter((e) => map.has(e)),
    ...Array.from(map.keys()).filter((e) => !allowedReactions.includes(e)),
  ];
  return orderedKeys.map((emoji) => ({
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
  cfg: UniChatConfig,
  nowMs: number = Date.now()
): ChatMessageDto {
  const reactions = buildReactionsSummary(m.likedBy, viewerId, cfg.allowedReactions);
  const totalReactions = reactions.reduce((sum, r) => sum + r.count, 0);
  const heart = reactions.find((r) => r.emoji === "❤️");
  const isMine = m.userId === viewerId;
  const editWindowMs = cfg.editWindowMinutes * 60 * 1000;
  const withinEditWindow = editWindowMs > 0 && nowMs - m.createdAt.getTime() <= editWindowMs;

  return {
    id: m.id,
    room: m.room,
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

interface LatestRoomRow {
  room: string;
  content: string;
  createdAt: Date | string;
  authorName: string | null;
}

interface UnreadRoomRow {
  room: string;
  unreadCount: bigint | number | string;
}

async function computeRoomSummaries(
  viewerId: string,
  activeRoomId: string,
  rooms: UniChatRoomConfig[]
): Promise<RoomSummaryDto[]> {
  const roomIds = rooms.map((r) => r.id);
  if (roomIds.length === 0) return [];

  const otherRoomIds = roomIds.filter((id) => id !== activeRoomId);
  const countsPromise = prisma.campusChatMessage.groupBy({
    by: ["room"],
    where: { isDeleted: false, room: { in: roomIds } },
    _count: { _all: true },
  });

  if (typeof prisma.$queryRaw === "function") {
    try {
      const [countsRaw, latestRows, unreadRows] = await Promise.all([
        countsPromise,
        prisma.$queryRaw<LatestRoomRow[]>(Prisma.sql`
          SELECT DISTINCT ON (m."room")
            m."room" AS "room",
            m."content" AS "content",
            m."createdAt" AS "createdAt",
            u."name" AS "authorName"
          FROM "CampusChatMessage" m
          LEFT JOIN "User" u ON u."id" = m."userId"
          WHERE m."isDeleted" = false
            AND m."room" IN (${Prisma.join(roomIds)})
          ORDER BY m."room", m."createdAt" DESC
        `),
        otherRoomIds.length > 0
          ? prisma.$queryRaw<UnreadRoomRow[]>(Prisma.sql`
              SELECT
                m."room" AS "room",
                COUNT(*)::int AS "unreadCount"
              FROM "CampusChatMessage" m
              INNER JOIN "CampusChatState" s
                ON s."room" = m."room"
               AND s."userId" = ${viewerId}
              WHERE m."isDeleted" = false
                AND m."userId" <> ${viewerId}
                AND m."room" IN (${Prisma.join(otherRoomIds)})
                AND m."createdAt" > s."lastReadAt"
              GROUP BY m."room"
            `)
          : Promise.resolve<UnreadRoomRow[]>([]),
      ]);

      if (Array.isArray(latestRows) && Array.isArray(unreadRows)) {
        const countMap = new Map<string, number>();
        for (const row of countsRaw) {
          countMap.set(row.room, row._count._all);
        }
        const latestMap = new Map<string, LatestRoomRow>();
        for (const row of latestRows) {
          latestMap.set(row.room, row);
        }
        const unreadMap = new Map<string, number>();
        for (const row of unreadRows) {
          unreadMap.set(row.room, Number(row.unreadCount) || 0);
        }

        return roomIds.map((roomId) => {
          const latest = latestMap.get(roomId);
          const createdAt =
            latest?.createdAt instanceof Date
              ? latest.createdAt
              : latest?.createdAt
                ? new Date(latest.createdAt)
                : null;
          return {
            id: roomId,
            messageCount: countMap.get(roomId) ?? 0,
            unreadCount: roomId === activeRoomId ? 0 : (unreadMap.get(roomId) ?? 0),
            lastMessageText: latest ? latest.content.slice(0, 72) : null,
            lastMessageAuthor: latest ? latest.authorName || "Student" : null,
            lastMessageAtIso:
              createdAt && !Number.isNaN(createdAt.getTime()) ? createdAt.toISOString() : null,
          };
        });
      }
    } catch (err) {
      console.warn("[unichat] Raw summary query failed, falling back to Prisma queries:", err);
    }
  }

  // Fallback for partial unit-test mocks without $queryRaw
  const [countsRaw, latestPerRoom, userStates] = await Promise.all([
    countsPromise,
    Promise.all(
      roomIds.map((roomId) =>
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
      where: { userId: viewerId, room: { in: roomIds } },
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

  const unreadCounts = await Promise.all(
    roomIds.map(async (roomId) => {
      if (roomId === activeRoomId) return 0;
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

  return roomIds.map((roomId, idx) => {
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
  options?: { markRead?: boolean; touchPresence?: boolean }
) {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };

    if (
      typeof isFeatureEnabledForRole === "function" &&
      !(await isFeatureEnabledForRole("uniChat", authRes.user.role))
    ) {
      return { error: "UniChat is temporarily paused by the administrator." };
    }

    const userId = authRes.user.id;
    const isAdmin = authRes.user.role === "ADMIN";
    const chatConfig = await getLiveUniChatConfig();
    const visibleRooms = getVisibleRooms(chatConfig, isAdmin);
    const activeRoomCfg = resolveRoomConfig(chatConfig, roomInput, isAdmin);
    const room = activeRoomCfg.id;

    const now = new Date();
    const nowMs = now.getTime();
    const onlineCutoff = new Date(nowMs - 5 * 60 * 1000);
    const recentActiveCutoff = new Date(nowMs - 20 * 60 * 1000);
    const shouldMarkRead = options?.markRead !== false;

    const PRESENCE_THROTTLE_MS = 30 * 1000;
    let shouldUpsertPresence = options?.touchPresence === true;
    if (!shouldUpsertPresence && typeof prisma.campusChatState.findUnique === "function") {
      const existingState = await prisma.campusChatState
        .findUnique({
          where: { userId_room: { userId, room } },
          select: { lastSeenAt: true },
        })
        .catch(() => null);
      if (
        !existingState ||
        nowMs - existingState.lastSeenAt.getTime() >= PRESENCE_THROTTLE_MS
      ) {
        shouldUpsertPresence = true;
      }
    } else if (!shouldUpsertPresence) {
      shouldUpsertPresence = true;
    }

    if (shouldUpsertPresence) {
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
    }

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
          user: { isBanned: false },
        },
        select: { user: { select: { name: true } } },
        take: 5,
      }),
      prisma.campusChatState.findMany({
        where: {
          lastSeenAt: { gte: onlineCutoff },
          user: { isBanned: false },
        },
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
        where: {
          room,
          isDeleted: false,
          createdAt: { gte: recentActiveCutoff },
          user: { isBanned: false },
        },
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
      computeRoomSummaries(userId, room, visibleRooms),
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

    const roomCounts: Record<string, number> = {};
    for (const summary of roomSummaries) {
      roomCounts[summary.id] = summary.messageCount;
    }

    const messages = pageRows
      .reverse()
      .map((m) => toMessageDto(m as RawMessageWithRelations, userId, isAdmin, chatConfig, nowMs));

    const pinnedMessage = pinnedRaw
      ? toMessageDto(pinnedRaw as RawMessageWithRelations, userId, isAdmin, chatConfig, nowMs)
      : null;

    const typingUsers = typingStates
      .map((t) => (t.user?.name || "Someone").split(" ")[0])
      .filter(Boolean);

    const clientConfig: PublicUniChatClientConfig = {
      rooms: visibleRooms,
      maxMessageLength: chatConfig.maxMessageLength,
      slowModeSeconds: chatConfig.slowModeSeconds,
      editWindowMinutes: chatConfig.editWindowMinutes,
      pollIntervalSeconds: chatConfig.pollIntervalSeconds,
      allowedReactions: chatConfig.allowedReactions,
      welcomeNotice: chatConfig.welcomeNotice,
    };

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
        config: clientConfig,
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

    if (
      typeof isFeatureEnabledForRole === "function" &&
      !(await isFeatureEnabledForRole("uniChat", authRes.user.role))
    ) {
      return { error: "UniChat is temporarily paused by the administrator." };
    }

    const parsedDate = new Date(beforeIso);
    if (Number.isNaN(parsedDate.getTime())) {
      return { error: "Invalid pagination cursor." };
    }

    const isAdmin = authRes.user.role === "ADMIN";
    const chatConfig = await getLiveUniChatConfig();
    const room = resolveRoomConfig(chatConfig, roomInput, isAdmin).id;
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
    const nowMs = Date.now();

    return {
      data: {
        messages: slice
          .reverse()
          .map((m) =>
            toMessageDto(m as RawMessageWithRelations, authRes.user.id, isAdmin, chatConfig, nowMs)
          ),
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

    const isAdmin = authRes.user.role === "ADMIN";
    const chatConfig = await getLiveUniChatConfig();
    const parsedRoom = roomIdSchema.safeParse(raw.room);
    if (!parsedRoom.success) return { error: "Invalid room." };

    const writeGuard = await assertUniChatWriteAllowed(
      authRes.user.role,
      chatConfig,
      parsedRoom.data
    );
    if (!writeGuard.ok) return { error: writeGuard.error };
    const targetRoom = writeGuard.room;

    const content = String(raw.content || "").trim();
    if (!content) return { error: "Message cannot be empty." };
    if (content.length > chatConfig.maxMessageLength) {
      return {
        error: `Message must be ${chatConfig.maxMessageLength} characters or fewer.`,
      };
    }

    if (!isAdmin && containsBlockedWord(content, chatConfig.blockedWords)) {
      return { error: "Your message contains a word restricted by campus chat rules." };
    }

    if (raw.replyToId && !cuidSchema.safeParse(raw.replyToId).success) {
      return { error: "Invalid reply target." };
    }

    // Validate reply target before consuming slow-mode / send rate-limit buckets
    let verifiedReplyId: string | null = null;
    if (raw.replyToId) {
      const target = await prisma.campusChatMessage.findUnique({
        where: { id: raw.replyToId },
        select: { id: true, room: true, isDeleted: true },
      });
      if (!target || target.isDeleted || target.room !== targetRoom.id) {
        return { error: "The message you are replying to is unavailable in this room." };
      }
      verifiedReplyId = target.id;
    }

    // Per-room Slow Mode (Admin bypasses)
    if (!isAdmin && chatConfig.slowModeSeconds > 0) {
      const slow = await checkPersistentRateLimit(
        `chat-slow:${authRes.user.id}:${targetRoom.id}`,
        { maxRequests: 1, windowSeconds: chatConfig.slowModeSeconds }
      );
      if (!slow.success) {
        return {
          error: `Slow mode is active — wait ${Math.max(1, Math.ceil(slow.resetInSeconds))}s before sending again.`,
        };
      }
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

    const now = new Date();
    const created = await prisma.campusChatMessage.create({
      data: {
        userId: authRes.user.id,
        room: targetRoom.id,
        content,
        replyToId: verifiedReplyId,
      },
      include: MESSAGE_INCLUDE,
    });

    await prisma.campusChatState
      .upsert({
        where: { userId_room: { userId: authRes.user.id, room: targetRoom.id } },
        update: { typingUntil: null, lastReadAt: now, lastSeenAt: now },
        create: {
          userId: authRes.user.id,
          room: targetRoom.id,
          lastReadAt: now,
          lastSeenAt: now,
        },
      })
      .catch(() => {});

    const dto = toMessageDto(
      created as RawMessageWithRelations,
      authRes.user.id,
      isAdmin,
      chatConfig,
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

    const isAdmin = authRes.user.role === "ADMIN";
    if (
      typeof isFeatureEnabledForRole === "function" &&
      !(await isFeatureEnabledForRole("uniChat", authRes.user.role))
    ) {
      return { error: "UniChat editing is temporarily paused." };
    }

    if (!cuidSchema.safeParse(raw.messageId).success) {
      return { error: "Invalid message ID." };
    }

    const chatConfig = await getLiveUniChatConfig();
    const content = String(raw.content || "").trim();
    if (!content) return { error: "Message cannot be empty." };
    if (content.length > chatConfig.maxMessageLength) {
      return { error: `Message must be ${chatConfig.maxMessageLength} characters or fewer.` };
    }
    if (!isAdmin && containsBlockedWord(content, chatConfig.blockedWords)) {
      return { error: "Your edited message contains a restricted word." };
    }

    const existing = await prisma.campusChatMessage.findUnique({
      where: { id: raw.messageId },
      select: { id: true, userId: true, room: true, isDeleted: true, createdAt: true },
    });
    if (!existing || existing.isDeleted) {
      return { error: "Message not found." };
    }

    const writeGuard = await assertUniChatWriteAllowed(
      authRes.user.role,
      chatConfig,
      existing.room
    );
    if (!writeGuard.ok) return { error: writeGuard.error };

    const rl = await checkPersistentRateLimit(`chat-edit:${authRes.user.id}`, {
      maxRequests: 30,
      windowSeconds: 3600,
    });
    if (!rl.success) return { error: "Too many edits. Try again shortly." };

    const isMine = existing.userId === authRes.user.id;
    if (!isAdmin && !isMine) {
      return { error: "You can only edit your own messages." };
    }
    const editWindowMs = chatConfig.editWindowMinutes * 60 * 1000;
    if (!isAdmin && editWindowMs <= 0) {
      return { error: "Message editing is currently disabled by the administrator." };
    }
    if (!isAdmin && Date.now() - existing.createdAt.getTime() > editWindowMs) {
      return {
        error: `Messages can only be edited within ${chatConfig.editWindowMinutes} minutes of sending.`,
      };
    }

    const updated = await prisma.campusChatMessage.update({
      where: { id: existing.id },
      data: {
        content,
        editedAt: new Date(),
      },
      include: MESSAGE_INCLUDE,
    });

    if (isAdmin && !isMine) {
      await recordAdminAudit({
        adminId: authRes.user.id,
        action: "CHAT_ADMIN_EDIT_MESSAGE",
        targetType: "CampusChatMessage",
        targetId: existing.id,
        summary: `Edited UniChat message in #${existing.room}`,
        metadata: { room: existing.room, authorId: existing.userId },
      });
    }

    return {
      success: true,
      data: toMessageDto(updated as RawMessageWithRelations, authRes.user.id, isAdmin, chatConfig),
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

    const chatConfig = await getLiveUniChatConfig();
    if (!chatConfig.allowedReactions.includes(rawEmoji)) {
      return { error: "Unsupported reaction emoji." };
    }

    if (
      typeof isFeatureEnabledForRole === "function" &&
      !(await isFeatureEnabledForRole("uniChat", authRes.user.role))
    ) {
      return { error: "UniChat posting is temporarily paused by the administrator." };
    }
    if (typeof assertPageWritable === "function") {
      const readOnlyErr = await assertPageWritable("/dashboard/chat", authRes.user.role, "UniChat");
      if (readOnlyErr) return { error: readOnlyErr };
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
        select: { id: true, room: true, isDeleted: true },
      });
      if (!msg || msg.isDeleted) {
        throw new Error("NOT_FOUND");
      }

      const writeGuard = await assertUniChatWriteAllowed(
        authRes.user.role,
        chatConfig,
        msg.room
      );
      if (!writeGuard.ok) {
        throw new ChatWriteDeniedError(writeGuard.error);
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

      const reactions = buildReactionsSummary(allReactions, userId, chatConfig.allowedReactions);
      const heart = reactions.find((r) => r.emoji === "❤️");
      return { likes: count, likedByMe: Boolean(heart?.reactedByMe), reactions };
    });

    return { success: true, ...result };
  } catch (err) {
    if (err instanceof ChatWriteDeniedError) {
      return { error: err.message };
    }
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

    await recordAdminAudit({
      adminId: authRes.user.id,
      action: nextPinned ? "CHAT_PIN_MESSAGE" : "CHAT_UNPIN_MESSAGE",
      targetType: "CampusChatMessage",
      targetId: target.id,
      summary: `${nextPinned ? "Pinned" : "Unpinned"} UniChat message in #${target.room}`,
      metadata: { room: target.room, isPinned: nextPinned },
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

    const rl = await checkPersistentRateLimit(`chat-typing:${authRes.user.id}`, {
      maxRequests: 20,
      windowSeconds: 60,
    });
    if (!rl.success) return { ok: false };

    const chatConfig = await getLiveUniChatConfig();
    const parsedRoom = roomIdSchema.safeParse(roomInput);
    const room = parsedRoom.success
      ? parsedRoom.data
      : resolveRoomConfig(chatConfig, roomInput, authRes.user.role === "ADMIN").id;

    const writeGuard = await assertUniChatWriteAllowed(authRes.user.role, chatConfig, room);
    if (!writeGuard.ok) return { ok: false };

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

    if (
      typeof isFeatureEnabledForRole === "function" &&
      !(await isFeatureEnabledForRole("uniChat", authRes.user.role))
    ) {
      return { error: "UniChat is temporarily paused by the administrator." };
    }

    const query = rawQuery.trim().slice(0, 100);
    if (query.length < 2) return { data: [] as ChatMessageDto[] };

    const rl = await checkPersistentRateLimit(`chat-search:${authRes.user.id}`, {
      maxRequests: 30,
      windowSeconds: 60,
    });
    if (!rl.success) return { error: "Too many search requests. Try again shortly." };

    const isAdmin = authRes.user.role === "ADMIN";
    const chatConfig = await getLiveUniChatConfig();
    const room = resolveRoomConfig(chatConfig, roomInput, isAdmin).id;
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

    const nowMs = Date.now();
    return {
      data: rows.map((m) =>
        toMessageDto(m as RawMessageWithRelations, authRes.user.id, isAdmin, chatConfig, nowMs)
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

    const chatConfig = await getLiveUniChatConfig();
    const existing = await prisma.campusChatMessage.findUnique({
      where: { id: parsedId.data },
      select: { id: true, userId: true, room: true, isDeleted: true },
    });
    if (!existing || existing.isDeleted) {
      return { error: "Message not found." };
    }

    const writeGuard = await assertUniChatWriteAllowed(
      authRes.user.role,
      chatConfig,
      existing.room
    );
    if (!writeGuard.ok) return { error: writeGuard.error };

    const rl = await checkPersistentRateLimit(`chat-delete:${authRes.user.id}`, {
      maxRequests: 30,
      windowSeconds: 3600,
    });
    if (!rl.success) return { error: "Too many delete requests. Try again shortly." };

    if (existing.userId !== authRes.user.id && authRes.user.role !== "ADMIN") {
      return { error: "You can only delete your own messages." };
    }

    await prisma.campusChatMessage.update({
      where: { id: existing.id },
      data: { isDeleted: true, isPinned: false },
    });

    if (authRes.user.role === "ADMIN" && existing.userId !== authRes.user.id) {
      await recordAdminAudit({
        adminId: authRes.user.id,
        action: "CHAT_ADMIN_DELETE_MESSAGE",
        targetType: "CampusChatMessage",
        targetId: existing.id,
        summary: `Deleted UniChat message in #${existing.room}`,
        metadata: { room: existing.room, authorId: existing.userId },
      });
    }

    return { success: true };
  } catch (err) {
    console.error("Failed to delete UniChat message:", err);
    return { error: "Failed to delete message." };
  }
}
