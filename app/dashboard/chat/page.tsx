"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import {
  MessageSquareHeart,
  Send,
  Heart,
  Trash2,
  RefreshCw,
  Users,
  Hash,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import {
  getChatMessages,
  sendChatMessage,
  toggleChatLike,
  deleteChatMessage,
  type ChatMessageDto,
} from "./actions";

const ROOMS = [
  { id: "general", label: "General", desc: "Campus hangouts, bus updates & daily SEU chat" },
  { id: "academics", label: "Academics", desc: "Course help, advising tips & project partners" },
  { id: "exams", label: "Exams", desc: "Midterm/Final prep, seat plans & revision tips" },
  { id: "tech", label: "Tech & CSE", desc: "Coding, labs, CP contests & hackathons" },
  { id: "business", label: "BBA & Career", desc: "Internships, case competitions & BBA discussions" },
] as const;

type RoomId = (typeof ROOMS)[number]["id"];

export default function UniChatPage() {
  const [activeRoom, setActiveRoom] = useState<RoomId>("general");
  const [messages, setMessages] = useState<ChatMessageDto[]>([]);
  const [activeCount, setActiveCount] = useState(1);
  const [roomCounts, setRoomCounts] = useState<Record<RoomId, number>>({
    general: 0,
    academics: 0,
    exams: 0,
    tech: 0,
    business: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [draft, setDraft] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState("");

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const shouldScrollOnNextRenderRef = useRef(true);
  const roomReqIdRef = useRef(0);
  const activeRoomRef = useRef<RoomId>(activeRoom);
  const pendingMutationsRef = useRef(0);
  const likingIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    activeRoomRef.current = activeRoom;
  }, [activeRoom]);

  const loadRoom = useCallback(
    async (room: RoomId, opts?: { silent?: boolean; forceScroll?: boolean }) => {
      if (opts?.silent && pendingMutationsRef.current > 0) return;
      const reqId = ++roomReqIdRef.current;
      if (!opts?.silent) setIsRefreshing(true);
      try {
        const res = await getChatMessages(room);
        if (reqId !== roomReqIdRef.current || activeRoomRef.current !== room) return;
        if (res.data) {
          const container = scrollContainerRef.current;
          const isNearBottom = container
            ? container.scrollHeight - container.scrollTop - container.clientHeight < 96
            : true;
          if (opts?.forceScroll || isNearBottom) {
            shouldScrollOnNextRenderRef.current = true;
          }
          setMessages(res.data.messages);
          setActiveCount(res.data.activeCount);
          setRoomCounts(res.data.roomCounts);
          setError("");
        } else if (res.error) {
          setError(res.error);
        }
      } catch {
        if (reqId === roomReqIdRef.current && !opts?.silent) {
          setError("Could not refresh UniChat. Check your connection.");
        }
      } finally {
        if (reqId === roomReqIdRef.current) {
          setIsLoading(false);
          setIsRefreshing(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    shouldScrollOnNextRenderRef.current = true;
    const init = window.setTimeout(() => {
      void loadRoom(activeRoom, { silent: true, forceScroll: true });
    }, 0);

    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadRoom(activeRoom, { silent: true });
      }
    }, 8_000);

    return () => {
      window.clearTimeout(init);
      window.clearInterval(interval);
    };
  }, [activeRoom, loadRoom]);

  useEffect(() => {
    if (shouldScrollOnNextRenderRef.current && scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
      shouldScrollOnNextRenderRef.current = false;
    }
  }, [messages]);

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const content = draft.trim();
    if (!content || isSending) return;

    const targetRoom = activeRoom;
    setIsSending(true);
    pendingMutationsRef.current += 1;
    try {
      const res = await sendChatMessage({ room: targetRoom, content });
      if (res.success && res.data) {
        setDraft("");
        if (activeRoomRef.current === targetRoom) {
          shouldScrollOnNextRenderRef.current = true;
          setMessages((prev) =>
            prev.some((m) => m.id === res.data!.id) ? prev : [...prev, res.data!]
          );
        }
        setRoomCounts((prev) => ({
          ...prev,
          [targetRoom]: (prev[targetRoom] || 0) + 1,
        }));
      } else {
        toast.error(res.error || "Failed to send message.");
      }
    } catch {
      toast.error("Network error while sending message.");
    } finally {
      pendingMutationsRef.current = Math.max(0, pendingMutationsRef.current - 1);
      setIsSending(false);
    }
  };

  const handleToggleLike = async (messageId: string) => {
    if (likingIdsRef.current.has(messageId)) return;
    likingIdsRef.current.add(messageId);
    pendingMutationsRef.current += 1;
    // Optimistic update
    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId
          ? {
              ...m,
              likedByMe: !m.likedByMe,
              likes: m.likedByMe ? Math.max(0, m.likes - 1) : m.likes + 1,
            }
          : m
      )
    );
    try {
      const res = await toggleChatLike(messageId);
      if ("success" in res && res.success) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === messageId
              ? { ...m, likes: res.likes, likedByMe: res.likedByMe }
              : m
          )
        );
      } else {
        toast.error("error" in res && res.error ? res.error : "Could not update reaction.");
        void loadRoom(activeRoomRef.current, { silent: true });
      }
    } catch {
      void loadRoom(activeRoomRef.current, { silent: true });
    } finally {
      likingIdsRef.current.delete(messageId);
      pendingMutationsRef.current = Math.max(0, pendingMutationsRef.current - 1);
    }
  };

  const handleDelete = async (messageId: string) => {
    if (
      typeof window !== "undefined" &&
      !window.confirm("Remove this message from UniChat?")
    ) {
      return;
    }
    const targetRoom = activeRoom;
    let removedMsg: ChatMessageDto | undefined;
    setMessages((prev) => {
      removedMsg = prev.find((m) => m.id === messageId);
      return prev.filter((m) => m.id !== messageId);
    });
    pendingMutationsRef.current += 1;
    try {
      const res = await deleteChatMessage(messageId);
      if (res.success) {
        setRoomCounts((prev) => ({
          ...prev,
          [targetRoom]: Math.max(0, (prev[targetRoom] || 1) - 1),
        }));
        toast.success("Message removed");
      } else {
        if (removedMsg && activeRoomRef.current === targetRoom) {
          const restored = removedMsg;
          setMessages((prev) =>
            prev.some((m) => m.id === restored.id)
              ? prev
              : [...prev, restored].sort((a, b) => a.createdAtIso.localeCompare(b.createdAtIso))
          );
        }
        toast.error(res.error || "Could not delete message.");
      }
    } catch {
      if (removedMsg && activeRoomRef.current === targetRoom) {
        const restored = removedMsg;
        setMessages((prev) =>
          prev.some((m) => m.id === restored.id)
            ? prev
            : [...prev, restored].sort((a, b) => a.createdAtIso.localeCompare(b.createdAtIso))
        );
      }
      toast.error("Network error while deleting message.");
    } finally {
      pendingMutationsRef.current = Math.max(0, pendingMutationsRef.current - 1);
    }
  };

  const currentRoomMeta = ROOMS.find((r) => r.id === activeRoom) || ROOMS[0];

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <MessageSquareHeart className="w-6 h-6 text-accent" />
              UniChat
            </h1>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <Users className="w-3 h-3" />
              {activeCount} active
            </span>
          </div>
          <p className="text-text-secondary text-sm mt-0.5">
            Live SEU student lounge — auto-syncs every 8 seconds across campus rooms.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadRoom(activeRoom, { forceScroll: true })}
          disabled={isRefreshing}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-bg-card border border-border text-xs font-semibold text-text-secondary hover:text-text-primary hover:border-accent/40 transition-all self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Room Switcher */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {ROOMS.map((room) => {
          const active = room.id === activeRoom;
          return (
            <button
              key={room.id}
              type="button"
              onClick={() => {
                if (room.id !== activeRoom) {
                  setIsLoading(true);
                  setActiveRoom(room.id);
                }
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap border transition-all ${
                active
                  ? "bg-primary/15 border-primary/40 text-primary dark:text-accent shadow-sm"
                  : "bg-bg-card border-border text-text-secondary hover:text-text-primary hover:border-border-hover"
              }`}
            >
              <Hash className="w-3.5 h-3.5 opacity-75" />
              {room.label}
              <span
                className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono ${
                  active ? "bg-primary/20 text-primary dark:text-accent" : "bg-bg-dark/60 text-text-muted"
                }`}
              >
                {roomCounts[room.id] ?? 0}
              </span>
            </button>
          );
        })}
      </div>

      {error && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-danger/10 border border-danger/20 text-danger text-xs"
        >
          {error}
        </div>
      )}

      {/* Main Chat Window */}
      <div className="glass-card flex flex-col overflow-hidden h-[calc(100dvh-18rem)] min-h-[420px] max-h-[680px]">
        {/* Room Banner */}
        <div className="px-4 py-3 border-b border-border/70 bg-bg-dark/35 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm font-bold text-text-primary flex items-center gap-1.5">
              <Hash className="w-4 h-4 text-accent" />
              {currentRoomMeta.label}
            </p>
            <p className="text-[11px] text-text-muted truncate">{currentRoomMeta.desc}</p>
          </div>
          <span className="text-[11px] text-text-muted hidden sm:inline-flex items-center gap-1 flex-shrink-0">
            <Sparkles className="w-3 h-3 text-accent" />
            Be respectful · SEU Students only
          </span>
        </div>

        {/* Messages Feed */}
        <div
          ref={scrollContainerRef}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-3"
        >
          {isLoading ? (
            <div className="space-y-3 animate-pulse">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-full bg-bg-card-hover flex-shrink-0" />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-3.5 w-32 rounded bg-bg-card-hover" />
                    <div className="h-10 w-3/4 rounded-xl bg-bg-card-hover/70" />
                  </div>
                </div>
              ))}
            </div>
          ) : messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12 px-4">
              <div className="w-12 h-12 rounded-2xl bg-accent/15 text-accent flex items-center justify-center mb-3">
                <MessageSquareHeart className="w-6 h-6" />
              </div>
              <p className="text-sm font-semibold text-text-primary">
                No messages in #{currentRoomMeta.label} yet
              </p>
              <p className="text-xs text-text-muted mt-1 max-w-sm">
                Start the conversation! Ask about courses, exam rooms, campus buses, or say salam to fellow SEU students.
              </p>
            </div>
          ) : (
            messages.map((msg, idx) => {
              const showDateDivider = idx === 0 || messages[idx - 1].dateLabel !== msg.dateLabel;
              return (
              <div key={msg.id} className="space-y-2.5">
                {showDateDivider && (
                  <div className="flex items-center gap-3 py-1">
                    <div className="flex-1 h-px bg-border/60" />
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-text-muted px-2 py-0.5 rounded-full bg-bg-dark/50 border border-border/60">
                      {msg.dateLabel}
                    </span>
                    <div className="flex-1 h-px bg-border/60" />
                  </div>
                )}
              <div
                className={`flex items-start gap-2.5 sm:gap-3 group ${
                  msg.isMine ? "flex-row-reverse" : ""
                }`}
              >
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 ${
                    msg.isAdmin
                      ? "bg-amber-500 text-slate-950"
                      : msg.isMine
                        ? "bg-accent text-slate-950"
                        : "bg-primary text-white"
                  }`}
                >
                  {msg.authorName[0]?.toUpperCase() || "S"}
                </div>

                <div
                  className={`max-w-[82%] sm:max-w-[75%] space-y-1 ${
                    msg.isMine ? "items-end flex flex-col" : ""
                  }`}
                >
                  <div
                    className={`flex flex-wrap items-center gap-1.5 text-[11px] ${
                      msg.isMine ? "justify-end" : ""
                    }`}
                  >
                    <span className="font-semibold text-text-primary">{msg.authorName}</span>
                    {msg.isAdmin && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-600 dark:text-amber-400 text-[10px] font-bold">
                        <ShieldCheck className="w-2.5 h-2.5" />
                        Admin
                      </span>
                    )}
                    {msg.authorDept && (
                      <span className="px-1.5 py-0.5 rounded bg-primary/15 text-primary dark:text-accent text-[10px] font-semibold">
                        {msg.authorDept}
                      </span>
                    )}
                    {msg.authorBatch && (
                      <span className="text-[10px] text-text-muted">B{msg.authorBatch}</span>
                    )}
                    <span className="text-[10px] text-text-muted font-mono">
                      {msg.timeLabel}
                    </span>
                  </div>

                  <div
                    className={`rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words border ${
                      msg.isMine
                        ? "bg-primary/15 border-primary/30 text-text-primary rounded-tr-sm"
                        : "bg-bg-card border-border text-text-primary rounded-tl-sm"
                    }`}
                  >
                    {msg.content}
                  </div>

                  <div
                    className={`flex items-center gap-2 pt-0.5 ${
                      msg.isMine ? "justify-end" : ""
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => void handleToggleLike(msg.id)}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border transition-all ${
                        msg.likedByMe
                          ? "bg-rose-500/15 border-rose-500/35 text-rose-600 dark:text-rose-400"
                          : "bg-transparent border-transparent text-text-muted hover:text-rose-500 hover:bg-rose-500/10"
                      }`}
                      aria-label={msg.likedByMe ? "Unlike message" : "Like message"}
                    >
                      <Heart
                        className={`w-3 h-3 ${msg.likedByMe ? "fill-current" : ""}`}
                      />
                      {msg.likes > 0 && <span className="tabular-nums">{msg.likes}</span>}
                    </button>

                    {msg.canDelete && (
                      <button
                        type="button"
                        onClick={() => void handleDelete(msg.id)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] text-text-muted hover:text-danger hover:bg-danger/10 transition-colors"
                        aria-label="Delete message"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
              </div>
              );
            })
          )}
          <div ref={listEndRef} />
        </div>

        {/* Sticky Message Composer */}
        <form
          onSubmit={handleSend}
          className="p-3 sm:p-4 border-t border-border/70 bg-bg-dark/40 flex items-end gap-2.5"
        >
          <div className="flex-1 min-w-0 relative">
            <textarea
              rows={1}
              maxLength={600}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              placeholder={`Message #${currentRoomMeta.label}... (Enter to send, Shift+Enter for new line)`}
              className="w-full px-3.5 py-2.5 pr-14 rounded-xl bg-bg-card border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent resize-none max-h-28"
            />
            <span className="absolute right-3 bottom-2.5 text-[10px] font-mono text-text-muted">
              {draft.length}/600
            </span>
          </div>
          <button
            type="submit"
            disabled={isSending || !draft.trim()}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 font-semibold text-sm inline-flex items-center gap-1.5 hover:shadow-lg hover:shadow-amber-500/20 transition-all disabled:opacity-50 flex-shrink-0"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">{isSending ? "Sending..." : "Send"}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
