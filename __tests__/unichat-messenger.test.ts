import { describe, it, expect, vi, beforeEach } from "vitest";

const mockRequireStudentOrAdmin = vi.fn();
const mockRateLimit = vi.fn();
const mockIsFeatureEnabled = vi.fn();
const mockMsgFindUnique = vi.fn();
const mockMsgCreate = vi.fn();
const mockMsgUpdate = vi.fn();
const mockMsgUpdateMany = vi.fn();
const mockStateUpsert = vi.fn();
const mockTransaction = vi.fn();

vi.mock("@/lib/auth-guards", () => ({
  requireStudentOrAdmin: (...args: unknown[]) => mockRequireStudentOrAdmin(...args),
}));

vi.mock("@/lib/rate-limit", () => ({
  checkPersistentRateLimit: (...args: unknown[]) => mockRateLimit(...args),
}));

vi.mock("@/lib/site-config", () => ({
  isFeatureEnabledForRole: (...args: unknown[]) => mockIsFeatureEnabled(...args),
}));

vi.mock("@/lib/prisma", () => ({
  default: {
    campusChatMessage: {
      findUnique: (...args: unknown[]) => mockMsgFindUnique(...args),
      create: (...args: unknown[]) => mockMsgCreate(...args),
      update: (...args: unknown[]) => mockMsgUpdate(...args),
      updateMany: (...args: unknown[]) => mockMsgUpdateMany(...args),
    },
    campusChatState: {
      upsert: (...args: unknown[]) => mockStateUpsert(...args),
    },
    $transaction: (...args: unknown[]) => mockTransaction(...args),
  },
}));

import {
  computeMessageGroupFlags,
  isValidChatReaction,
  tokenizeChatContent,
  MESSAGE_EDIT_WINDOW_MS,
} from "@/lib/unichat-utils";
import {
  editChatMessage,
  sendChatMessage,
  toggleChatReaction,
  togglePinChatMessage,
} from "@/app/dashboard/chat/actions";

const USER_ID = "clx11111111111111111111111";
const OTHER_USER_ID = "clx22222222222222222222222";
const MSG_ID = "clx33333333333333333333333";

describe("UniChat Messenger Utilities", () => {
  it("groups consecutive messages from the same author within 3 minutes on the same day", () => {
    const msgs = [
      { id: "1", authorId: "u1", dateLabel: "Dec 22, 2026", createdAtIso: "2026-12-22T10:00:00Z" },
      { id: "2", authorId: "u1", dateLabel: "Dec 22, 2026", createdAtIso: "2026-12-22T10:01:30Z" },
      { id: "3", authorId: "u1", dateLabel: "Dec 22, 2026", createdAtIso: "2026-12-22T10:08:00Z" },
      { id: "4", authorId: "u2", dateLabel: "Dec 22, 2026", createdAtIso: "2026-12-22T10:08:30Z" },
      { id: "5", authorId: "u2", dateLabel: "Dec 23, 2026", createdAtIso: "2026-12-23T00:01:00Z" },
    ];

    expect(computeMessageGroupFlags(msgs, 0)).toEqual({
      showDateDivider: true,
      isGroupStart: true,
      isGroupEnd: false,
    });
    expect(computeMessageGroupFlags(msgs, 1)).toEqual({
      showDateDivider: false,
      isGroupStart: false,
      isGroupEnd: true,
    });
    // >3 min gap breaks group
    expect(computeMessageGroupFlags(msgs, 2)).toEqual({
      showDateDivider: false,
      isGroupStart: true,
      isGroupEnd: true,
    });
    // Different day breaks group even if same author
    expect(computeMessageGroupFlags(msgs, 4)).toEqual({
      showDateDivider: true,
      isGroupStart: true,
      isGroupEnd: true,
    });
  });

  it("safely tokenizes code blocks, inline code, https links, and @mentions", () => {
    const tokens = tokenizeChatContent(
      "Hey @Rafiq check `CSE261` at https://seu.edu.bd/notices.\n```cpp\nint x = 1;\n```"
    );
    expect(tokens.some((t) => t.type === "mention" && t.value === "@Rafiq")).toBe(true);
    expect(tokens.some((t) => t.type === "code" && t.value === "CSE261")).toBe(true);
    expect(tokens.some((t) => t.type === "link" && t.value === "https://seu.edu.bd/notices")).toBe(
      true
    );
    expect(tokens.some((t) => t.type === "codeblock" && t.value === "int x = 1;")).toBe(true);

    // Must not auto-link javascript: or http: schemes
    const unsafe = tokenizeChatContent("javascript:alert(1) http://insecure.example");
    expect(unsafe.every((t) => t.type === "text")).toBe(true);
  });

  it("validates allowed emoji reactions strictly", () => {
    expect(isValidChatReaction("❤️")).toBe(true);
    expect(isValidChatReaction("🔥")).toBe(true);
    expect(isValidChatReaction("💀")).toBe(false);
    expect(isValidChatReaction("<script>")).toBe(false);
  });
});

describe("UniChat Messenger Server Actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireStudentOrAdmin.mockResolvedValue({
      ok: true,
      user: { id: USER_ID, role: "STUDENT", name: "Ayesha" },
    });
    mockRateLimit.mockResolvedValue({ success: true, remaining: 20, resetInSeconds: 60 });
    mockIsFeatureEnabled.mockResolvedValue(true);
    mockStateUpsert.mockResolvedValue({});
  });

  it("rejects cross-room reply injection when replyToId belongs to another channel", async () => {
    mockMsgFindUnique.mockResolvedValueOnce({
      id: MSG_ID,
      room: "exams",
      isDeleted: false,
    });

    const res = await sendChatMessage({
      room: "general",
      content: "Replying across rooms!",
      replyToId: MSG_ID,
    });

    expect(res.error).toMatch(/unavailable in this room/i);
    expect(mockMsgCreate).not.toHaveBeenCalled();
  });

  it("enforces ownership and 15-minute edit window on editChatMessage", async () => {
    // Another user's message
    mockMsgFindUnique.mockResolvedValueOnce({
      id: MSG_ID,
      userId: OTHER_USER_ID,
      isDeleted: false,
      createdAt: new Date(),
    });
    const notMine = await editChatMessage({ messageId: MSG_ID, content: "hijack" });
    expect(notMine.error).toMatch(/only edit your own/i);

    // Expired (>15 min) own message
    mockMsgFindUnique.mockResolvedValueOnce({
      id: MSG_ID,
      userId: USER_ID,
      isDeleted: false,
      createdAt: new Date(Date.now() - MESSAGE_EDIT_WINDOW_MS - 60_000),
    });
    const expired = await editChatMessage({ messageId: MSG_ID, content: "too late" });
    expect(expired.error).toMatch(/15 minutes/i);
  });

  it("rejects unsupported reaction emojis before touching the database", async () => {
    const res = await toggleChatReaction(MSG_ID, "💩");
    expect("error" in res && res.error).toMatch(/Unsupported reaction/i);
    expect(mockTransaction).not.toHaveBeenCalled();
  });

  it("restricts pinning channel messages to ADMIN role only", async () => {
    const res = await togglePinChatMessage(MSG_ID);
    expect(res.error).toMatch(/Only administrators/i);
    expect(mockMsgFindUnique).not.toHaveBeenCalled();
  });
});
