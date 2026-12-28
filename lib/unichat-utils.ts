export const UNICHAT_ROOMS = [
  {
    id: "general",
    label: "General",
    shortDesc: "Campus hangouts & daily chat",
    desc: "Campus hangouts, bus updates, cafeteria vibes & daily SEU chat",
    accent: "from-amber-400 to-amber-500",
    dot: "bg-amber-400",
  },
  {
    id: "academics",
    label: "Academics",
    shortDesc: "Courses, advising & projects",
    desc: "Course help, advising tips, faculty advice & project partners",
    accent: "from-blue-400 to-indigo-500",
    dot: "bg-blue-400",
  },
  {
    id: "exams",
    label: "Exams",
    shortDesc: "Mid/Final prep & seat plans",
    desc: "Midterm/Final prep, seat plans, clashes & revision tips",
    accent: "from-rose-400 to-pink-500",
    dot: "bg-rose-400",
  },
  {
    id: "tech",
    label: "Tech & CSE",
    shortDesc: "Coding, labs, CP & hackathons",
    desc: "Coding help, lab reports, Codeforces, hackathons & software dev",
    accent: "from-emerald-400 to-teal-500",
    dot: "bg-emerald-400",
  },
  {
    id: "business",
    label: "BBA & Career",
    shortDesc: "Internships & case comps",
    desc: "Internships, CV reviews, case competitions & BBA discussions",
    accent: "from-violet-400 to-purple-500",
    dot: "bg-violet-400",
  },
] as const;

export type UniChatRoomId = (typeof UNICHAT_ROOMS)[number]["id"];

export const ALLOWED_CHAT_REACTIONS = ["❤️", "👍", "😂", "🔥", "👀", "🎉"] as const;
export type AllowedChatReaction = (typeof ALLOWED_CHAT_REACTIONS)[number];

export const COMPOSER_QUICK_EMOJIS = [
  "😀",
  "😂",
  "🥹",
  "😍",
  "🤔",
  "😭",
  "🔥",
  "❤️",
  "👍",
  "🙏",
  "👏",
  "🎉",
  "👀",
  "💯",
  "⚡",
  "📚",
  "💻",
  "🎓",
  "🚌",
  "☕",
] as const;

export const MESSAGE_EDIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
export const MESSAGE_GROUP_WINDOW_MS = 3 * 60 * 1000; // 3 minutes

export function isValidChatReaction(emoji: string): emoji is AllowedChatReaction {
  return (ALLOWED_CHAT_REACTIONS as readonly string[]).includes(emoji);
}

export interface GroupableMessage {
  id: string;
  authorId: string;
  dateLabel: string;
  createdAtIso: string;
}

export interface MessageGroupFlags {
  showDateDivider: boolean;
  isGroupStart: boolean;
  isGroupEnd: boolean;
}

/**
 * Computes Telegram/iMessage-style grouping flags for consecutive messages from
 * the same author within a 3-minute window on the same date.
 */
export function computeMessageGroupFlags(
  messages: GroupableMessage[],
  index: number
): MessageGroupFlags {
  const cur = messages[index];
  const prev = index > 0 ? messages[index - 1] : null;
  const next = index < messages.length - 1 ? messages[index + 1] : null;

  const showDateDivider = !prev || prev.dateLabel !== cur.dateLabel;
  const curMs = Date.parse(cur.createdAtIso);

  const groupedWithPrev = Boolean(
    prev &&
      !showDateDivider &&
      prev.authorId === cur.authorId &&
      Number.isFinite(curMs) &&
      Number.isFinite(Date.parse(prev.createdAtIso)) &&
      curMs - Date.parse(prev.createdAtIso) <= MESSAGE_GROUP_WINDOW_MS
  );

  const groupedWithNext = Boolean(
    next &&
      next.dateLabel === cur.dateLabel &&
      next.authorId === cur.authorId &&
      Number.isFinite(curMs) &&
      Number.isFinite(Date.parse(next.createdAtIso)) &&
      Date.parse(next.createdAtIso) - curMs <= MESSAGE_GROUP_WINDOW_MS
  );

  return {
    showDateDivider,
    isGroupStart: !groupedWithPrev,
    isGroupEnd: !groupedWithNext,
  };
}

export type MessageSegment =
  | { type: "text"; value: string }
  | { type: "code"; value: string }
  | { type: "codeblock"; value: string }
  | { type: "link"; value: string }
  | { type: "mention"; value: string };

/**
 * Safe tokenizer for chat bubble text: supports fenced code blocks, inline `code`,
 * https:// URLs, and @mentions without ever executing HTML or unsafe schemes.
 */
export function tokenizeChatContent(content: string): MessageSegment[] {
  const segments: MessageSegment[] = [];
  const blockRegex = /```(?:[a-zA-Z0-9_-]+\n|\n?)([\s\S]*?)```/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  const pushInline = (text: string) => {
    const inlineRegex = /(`[^`\n]+`)|(https:\/\/[^\s<>()"'[\]]+)|(@[A-Za-z][A-Za-z0-9_.-]{1,28})/g;
    let cursor = 0;
    let m: RegExpExecArray | null;
    while ((m = inlineRegex.exec(text)) !== null) {
      if (m.index > cursor) {
        segments.push({ type: "text", value: text.slice(cursor, m.index) });
      }
      if (m[1]) {
        segments.push({ type: "code", value: m[1].slice(1, -1) });
      } else if (m[2]) {
        const rawUrl = m[2];
        const cleanUrl = rawUrl.replace(/[.,!?;:]+$/, "");
        const trailing = rawUrl.slice(cleanUrl.length);
        let isValidHttps = false;
        try {
          const parsed = new URL(cleanUrl);
          isValidHttps =
            parsed.protocol === "https:" &&
            !parsed.username &&
            !parsed.password &&
            parsed.hostname.includes(".");
        } catch {
          isValidHttps = false;
        }
        if (isValidHttps) {
          segments.push({ type: "link", value: cleanUrl });
          if (trailing) segments.push({ type: "text", value: trailing });
        } else {
          segments.push({ type: "text", value: rawUrl });
        }
      } else if (m[3]) {
        segments.push({ type: "mention", value: m[3] });
      }
      cursor = inlineRegex.lastIndex;
    }
    if (cursor < text.length) {
      segments.push({ type: "text", value: text.slice(cursor) });
    }
  };

  while ((match = blockRegex.exec(content)) !== null) {
    if (match.index > lastIdx) {
      pushInline(content.slice(lastIdx, match.index));
    }
    segments.push({ type: "codeblock", value: match[1].trim() });
    lastIdx = blockRegex.lastIndex;
  }
  if (lastIdx < content.length) {
    pushInline(content.slice(lastIdx));
  }
  return segments;
}

export function formatRelativePreviewTime(iso: string | null, nowMs: number = Date.now()): string {
  if (!iso) return "";
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) return "now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m`;
  if (diffSec < 86_400) return `${Math.floor(diffSec / 3600)}h`;
  return `${Math.floor(diffSec / 86_400)}d`;
}
