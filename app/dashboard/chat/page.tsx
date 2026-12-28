"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import {
  Hash,
  ArrowLeft,
  Search,
  Users,
  Pin,
  Volume2,
  VolumeX,
  ArrowDown,
  Loader2,
  X,
  MessageSquareHeart,
  ShieldCheck,
  ChevronUp,
  Info,
  AlertTriangle,
  Sparkles,
  Lock,
} from "lucide-react";
import { toast } from "sonner";
import { usePageOverride, useSiteFeatures } from "@/components/studio/StudioContext";
import {
  getChatMessages,
  loadOlderChatMessages,
  sendChatMessage,
  editChatMessage,
  toggleChatReaction,
  togglePinChatMessage,
  setChatTyping,
  searchChatMessages,
  deleteChatMessage,
  type ActiveMemberDto,
  type ChatMessageDto,
  type PublicUniChatClientConfig,
  type RoomSummaryDto,
} from "./actions";
import { computeMessageGroupFlags } from "@/lib/unichat-utils";
import { DEFAULT_UNICHAT_CONFIG } from "@/lib/site-config-types";
import { ChatSidebar } from "./_components/ChatSidebar";
import { MessageBubble, type RenderChatMessage } from "./_components/MessageBubble";
import { MessageComposer } from "./_components/MessageComposer";

const SOUND_PREF_KEY = "seu_unichat_sound_v1";

function playIncomingPop() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.13);
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 250);
  } catch {
    // Ignore autoplay restriction
  }
}

export default function UniChatPage() {
  const page = usePageOverride("/dashboard/chat");
  const features = useSiteFeatures();
  const isUniChatPaused = features.uniChat === false && !page.isAdmin;
  const [activeRoom, setActiveRoom] = useState<string>("general");
  const [mobileView, setMobileView] = useState<"chat" | "list">("chat");
  const [rightPanel, setRightPanel] = useState<"none" | "members" | "search">("none");
  const [failedMemberAvatars, setFailedMemberAvatars] = useState<Set<string>>(() => new Set());

  const [chatConfig, setChatConfig] = useState<PublicUniChatClientConfig>({
    rooms: DEFAULT_UNICHAT_CONFIG.rooms,
    maxMessageLength: DEFAULT_UNICHAT_CONFIG.maxMessageLength,
    slowModeSeconds: DEFAULT_UNICHAT_CONFIG.slowModeSeconds,
    editWindowMinutes: DEFAULT_UNICHAT_CONFIG.editWindowMinutes,
    pollIntervalSeconds: DEFAULT_UNICHAT_CONFIG.pollIntervalSeconds,
    allowedReactions: DEFAULT_UNICHAT_CONFIG.allowedReactions,
    welcomeNotice: DEFAULT_UNICHAT_CONFIG.welcomeNotice,
  });
  const [messages, setMessages] = useState<RenderChatMessage[]>([]);
  const [hasMoreOlder, setHasMoreOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [pinnedMessage, setPinnedMessage] = useState<ChatMessageDto | null>(null);
  const [typingUsers, setTypingUsers] = useState<string[]>([]);
  const [activeMembers, setActiveMembers] = useState<ActiveMemberDto[]>([]);
  const [activeCount, setActiveCount] = useState(1);
  const [roomSummaries, setRoomSummaries] = useState<RoomSummaryDto[]>([]);
  const [currentUser, setCurrentUser] = useState<{
    id: string;
    name: string;
    isAdmin: boolean;
  }>({ id: "", name: "You", isAdmin: false });

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState("");
  const [replyingTo, setReplyingTo] = useState<RenderChatMessage | null>(null);
  const [editingMsg, setEditingMsg] = useState<RenderChatMessage | null>(null);
  const [openActionsId, setOpenActionsId] = useState<string | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);

  const [isNearBottom, setIsNearBottom] = useState(true);
  const [newIncomingCount, setNewIncomingCount] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(false);

  // In-room search
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<ChatMessageDto[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const shouldScrollBottomRef = useRef(true);
  const roomReqIdRef = useRef(0);
  const activeRoomRef = useRef<string>(activeRoom);
  const pendingMutationsRef = useRef(0);
  const reactingKeysRef = useRef<Set<string>>(new Set());
  const lastNewestIdRef = useRef<string | null>(null);
  const lastTypingPingRef = useRef<number>(0);
  const typingStopTimerRef = useRef<number | null>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const soundEnabledRef = useRef(false);
  const pollInFlightRef = useRef(false);

  useEffect(() => {
    return () => {
      if (typingStopTimerRef.current !== null) {
        window.clearTimeout(typingStopTimerRef.current);
      }
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    activeRoomRef.current = activeRoom;
  }, [activeRoom]);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(SOUND_PREF_KEY);
      if (saved === "1") {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setSoundEnabled(true);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const toggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SOUND_PREF_KEY, next ? "1" : "0");
      } catch {
        // Ignore
      }
      if (next) playIncomingPop();
      toast.success(next ? "Chat sound enabled" : "Chat sound muted");
      return next;
    });
  };

  const scrollToBottom = useCallback((smooth = false) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: smooth ? "smooth" : "auto",
    });
    setNewIncomingCount(0);
    setIsNearBottom(true);
  }, []);

  const loadRoom = useCallback(
    async (room: string, opts?: { silent?: boolean; forceScroll?: boolean }): Promise<boolean> => {
      if (isUniChatPaused) return true;
      if (opts?.silent && pendingMutationsRef.current > 0) return true;
      const reqId = ++roomReqIdRef.current;
      try {
        const res = await getChatMessages(room, {
          markRead: true,
          touchPresence: !opts?.silent,
        });
        if (reqId !== roomReqIdRef.current || activeRoomRef.current !== room) return true;
        if (opts?.silent && pendingMutationsRef.current > 0) return true;
        if (res.data) {
          if (res.data.config) {
            setChatConfig(res.data.config);
            if (res.data.room && res.data.room !== room) {
              setActiveRoom(res.data.room);
            }
          }
          const container = scrollContainerRef.current;
          const nearBottom = container
            ? container.scrollHeight - container.scrollTop - container.clientHeight < 110
            : true;

          const incoming = res.data.messages;
          const newest = incoming[incoming.length - 1];
          const prevNewestId = lastNewestIdRef.current;
          const hasNewNewest = Boolean(newest && newest.id !== prevNewestId);

          if (
            opts?.silent &&
            prevNewestId &&
            hasNewNewest &&
            newest &&
            !newest.isMine
          ) {
            if (soundEnabledRef.current) playIncomingPop();
            if (!nearBottom) {
              const prevIdx = incoming.findIndex((m) => m.id === prevNewestId);
              const added =
                prevIdx >= 0
                  ? incoming.slice(prevIdx + 1).filter((m) => !m.isMine).length
                  : 1;
              if (added > 0) setNewIncomingCount((c) => c + added);
            }
          }
          if (newest) lastNewestIdRef.current = newest.id;

          if (opts?.forceScroll || (nearBottom && (!opts?.silent || hasNewNewest))) {
            shouldScrollBottomRef.current = true;
            setNewIncomingCount(0);
          }

          setMessages((prev) => {
            // Preserve in-flight and failed optimistic bubbles plus any loaded older messages
            const incomingIds = new Set(incoming.map((m) => m.id));
            const pendingOrFailed = prev.filter(
              (m) =>
                (m.deliveryStatus === "sending" || m.deliveryStatus === "failed") &&
                !incomingIds.has(m.id)
            );
            if (!opts?.silent || prev.length <= incoming.length) {
              return [...incoming, ...pendingOrFailed];
            }
            const oldestIncomingIso = incoming[0]?.createdAtIso;
            const preservedOlder = oldestIncomingIso
              ? prev.filter(
                  (m) =>
                    !m.deliveryStatus &&
                    !incomingIds.has(m.id) &&
                    m.createdAtIso < oldestIncomingIso
                )
              : [];
            return [...preservedOlder, ...incoming, ...pendingOrFailed];
          });

          setHasMoreOlder((prev) => (opts?.silent ? prev : res.data!.hasMoreOlder));
          setPinnedMessage(res.data.pinnedMessage);
          setTypingUsers(res.data.typingUsers);
          setActiveMembers(res.data.activeMembers);
          setActiveCount(res.data.activeCount);
          setRoomSummaries(res.data.roomSummaries);
          setCurrentUser(res.data.currentUser);
          setError("");
          return true;
        } else if (res.error) {
          setError(res.error);
          return false;
        }
        return false;
      } catch {
        if (reqId === roomReqIdRef.current && !opts?.silent) {
          setError("Could not connect to UniChat. Check your connection.");
        }
        return false;
      } finally {
        if (reqId === roomReqIdRef.current) {
          setIsLoading(false);
        }
      }
    },
    [isUniChatPaused]
  );

  // Initial room load (only re-runs when active room changes)
  useEffect(() => {
    if (isUniChatPaused) return;
    lastNewestIdRef.current = null;
    shouldScrollBottomRef.current = true;
    const init = window.setTimeout(() => {
      void loadRoom(activeRoom, { forceScroll: true });
    }, 0);

    return () => {
      window.clearTimeout(init);
    };
  }, [activeRoom, isUniChatPaused, loadRoom]);

  // Admin-configurable active-tab sync loop with in-flight guard and error backoff
  useEffect(() => {
    if (isUniChatPaused) return;
    let cancelled = false;
    let timerId: number | null = null;
    let consecutiveErrors = 0;
    const basePollMs = Math.max(2, Math.min(30, chatConfig.pollIntervalSeconds || 3)) * 1000;

    const scheduleNext = () => {
      if (cancelled) return;
      const delayMs =
        consecutiveErrors > 0
          ? Math.min(60_000, basePollMs * Math.pow(2, Math.min(consecutiveErrors, 4)))
          : basePollMs;
      if (timerId !== null) window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        timerId = null;
        void runPoll();
      }, delayMs);
    };

    const runPoll = async () => {
      if (cancelled) return;
      if (document.visibilityState !== "visible" || pollInFlightRef.current) {
        scheduleNext();
        return;
      }
      pollInFlightRef.current = true;
      try {
        const ok = await loadRoom(activeRoom, { silent: true });
        consecutiveErrors = ok ? 0 : consecutiveErrors + 1;
      } catch {
        consecutiveErrors += 1;
      } finally {
        pollInFlightRef.current = false;
        scheduleNext();
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible" && !cancelled && !pollInFlightRef.current) {
        if (timerId !== null) {
          window.clearTimeout(timerId);
          timerId = null;
        }
        void runPoll();
      }
    };

    scheduleNext();
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [activeRoom, chatConfig.pollIntervalSeconds, isUniChatPaused, loadRoom]);

  useEffect(() => {
    if (shouldScrollBottomRef.current) {
      shouldScrollBottomRef.current = false;
      scrollToBottom(false);
    }
  }, [messages, scrollToBottom]);

  // Debounced in-room search
  useEffect(() => {
    if (rightPanel !== "search") return;
    let cancelled = false;
    const q = searchQuery.trim();
    if (q.length < 2) {
      const t = window.setTimeout(() => {
        if (!cancelled) {
          setSearchResults([]);
          setIsSearching(false);
        }
      }, 0);
      return () => {
        cancelled = true;
        window.clearTimeout(t);
      };
    }
    const timer = window.setTimeout(() => {
      setIsSearching(true);
      searchChatMessages(activeRoom, q)
        .then((res) => {
          if (!cancelled && res.data) setSearchResults(res.data);
        })
        .finally(() => {
          if (!cancelled) setIsSearching(false);
        });
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activeRoom, rightPanel, searchQuery]);

  const handleLoadOlder = async () => {
    if (loadingOlder || !hasMoreOlder || messages.length === 0) return;
    const oldest = messages.find((m) => !m.deliveryStatus);
    if (!oldest) return;

    const container = scrollContainerRef.current;
    const prevScrollHeight = container?.scrollHeight ?? 0;

    setLoadingOlder(true);
    try {
      const res = await loadOlderChatMessages(activeRoom, oldest.createdAtIso);
      if (res.data) {
        const older = res.data.messages;
        setHasMoreOlder(res.data.hasMoreOlder);
        setMessages((prev) => {
          const existingIds = new Set(prev.map((m) => m.id));
          const uniqueOlder = older.filter((m) => !existingIds.has(m.id));
          return [...uniqueOlder, ...prev];
        });
        window.requestAnimationFrame(() => {
          if (container) {
            container.scrollTop = container.scrollHeight - prevScrollHeight;
          }
        });
      }
    } finally {
      setLoadingOlder(false);
    }
  };

  const handleTypingActivity = useCallback(
    (hasText: boolean) => {
      const now = Date.now();
      if (typingStopTimerRef.current) {
        window.clearTimeout(typingStopTimerRef.current);
      }
      if (!hasText) {
        lastTypingPingRef.current = 0;
        void setChatTyping(activeRoom, false);
        return;
      }
      if (now - lastTypingPingRef.current > 3_000) {
        lastTypingPingRef.current = now;
        void setChatTyping(activeRoom, true);
      }
      typingStopTimerRef.current = window.setTimeout(() => {
        lastTypingPingRef.current = 0;
        void setChatTyping(activeRoomRef.current, false);
      }, 4_500);
    },
    [activeRoom]
  );

  const handleSendOrEdit = async () => {
    const content = draft.trim();
    if (!content) return;

    // Inline Edit Flow
    if (editingMsg) {
      const targetId = editingMsg.id;
      const prevContent = editingMsg.content;
      setDraft("");
      setEditingMsg(null);
      pendingMutationsRef.current += 1;

      setMessages((prev) =>
        prev.map((m) =>
          m.id === targetId ? { ...m, content, editedAtIso: new Date().toISOString() } : m
        )
      );

      try {
        const res = await editChatMessage({ messageId: targetId, content });
        if (res.success && res.data) {
          setMessages((prev) => prev.map((m) => (m.id === targetId ? res.data! : m)));
        } else {
          setMessages((prev) =>
            prev.map((m) => (m.id === targetId ? { ...m, content: prevContent } : m))
          );
          toast.error(res.error || "Could not edit message.");
        }
      } catch {
        setMessages((prev) =>
          prev.map((m) => (m.id === targetId ? { ...m, content: prevContent } : m))
        );
        toast.error("Network error while editing message.");
      } finally {
        pendingMutationsRef.current = Math.max(0, pendingMutationsRef.current - 1);
      }
      return;
    }

    // 0ms Optimistic Send Flow
    const targetRoom = activeRoom;
    const replySnapshot = replyingTo;
    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const now = new Date();
    const optimistic: RenderChatMessage = {
      id: tempId,
      tempClientId: tempId,
      deliveryStatus: "sending",
      room: targetRoom,
      content,
      likes: 0,
      likedByMe: false,
      reactions: [],
      replyTo: replySnapshot
        ? {
            id: replySnapshot.id,
            authorName: replySnapshot.authorName,
            content: replySnapshot.content.slice(0, 140),
            isDeleted: false,
          }
        : null,
      isPinned: false,
      editedAtIso: null,
      canDelete: true,
      canEdit: true,
      canPin: currentUser.isAdmin,
      isMine: true,
      authorId: currentUser.id || "me",
      authorName: currentUser.name || "You",
      authorAvatarUrl: currentUser.id ? `/api/avatar/${currentUser.id}` : null,
      authorDept: null,
      authorBatch: null,
      isAdmin: currentUser.isAdmin,
      timeLabel: now.toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      }),
      dateLabel: now.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      }),
      createdAtIso: now.toISOString(),
    };

    setDraft("");
    setReplyingTo(null);
    lastTypingPingRef.current = 0;
    shouldScrollBottomRef.current = true;
    setMessages((prev) => [...prev, optimistic]);
    pendingMutationsRef.current += 1;

    try {
      const res = await sendChatMessage({
        room: targetRoom,
        content,
        replyToId: replySnapshot?.id ?? null,
      });
      if (res.success && res.data) {
        const real = res.data;
        lastNewestIdRef.current = real.id;
        if (activeRoomRef.current === targetRoom) {
          setMessages((prev) => {
            const hasTemp = prev.some((m) => m.id === tempId);
            if (hasTemp) {
              return prev
                .filter((m) => m.id !== real.id || m.id === tempId)
                .map((m) => (m.id === tempId ? real : m));
            }
            if (prev.some((m) => m.id === real.id)) {
              return prev.map((m) => (m.id === real.id ? real : m));
            }
            return [...prev, real];
          });
        }
        setRoomSummaries((prev) =>
          prev.map((s) =>
            s.id === targetRoom
              ? {
                  ...s,
                  messageCount: s.messageCount + 1,
                  lastMessageText: real.content.slice(0, 72),
                  lastMessageAuthor: real.authorName,
                  lastMessageAtIso: real.createdAtIso,
                }
              : s
          )
        );
      } else {
        setMessages((prev) =>
          prev.map((m) => (m.id === tempId ? { ...m, deliveryStatus: "failed" } : m))
        );
        toast.error(res.error || "Failed to send message.");
      }
    } catch {
      setMessages((prev) =>
        prev.map((m) => (m.id === tempId ? { ...m, deliveryStatus: "failed" } : m))
      );
      toast.error("Network error while sending message.");
    } finally {
      pendingMutationsRef.current = Math.max(0, pendingMutationsRef.current - 1);
    }
  };

  const handleRetryFailed = (failedMsg: RenderChatMessage) => {
    setMessages((prev) => prev.filter((m) => m.id !== failedMsg.id));
    setDraft(failedMsg.content);
    textareaRef.current?.focus();
  };

  const handleReact = async (messageId: string, emoji: string) => {
    const lockKey = `${messageId}:${emoji}`;
    if (reactingKeysRef.current.has(lockKey)) return;
    reactingKeysRef.current.add(lockKey);
    pendingMutationsRef.current += 1;

    // Optimistic reaction update
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== messageId) return m;
        const exists = m.reactions.find((r) => r.emoji === emoji);
        let nextReactions = m.reactions;
        if (exists) {
          if (exists.reactedByMe) {
            nextReactions =
              exists.count <= 1
                ? m.reactions.filter((r) => r.emoji !== emoji)
                : m.reactions.map((r) =>
                    r.emoji === emoji ? { ...r, count: r.count - 1, reactedByMe: false } : r
                  );
          } else {
            nextReactions = m.reactions.map((r) =>
              r.emoji === emoji ? { ...r, count: r.count + 1, reactedByMe: true } : r
            );
          }
        } else {
          nextReactions = [...m.reactions, { emoji, count: 1, reactedByMe: true }];
        }
        return { ...m, reactions: nextReactions };
      })
    );

    try {
      const res = await toggleChatReaction(messageId, emoji);
      if ("success" in res && res.success) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === messageId
              ? { ...m, likes: res.likes, likedByMe: res.likedByMe, reactions: res.reactions }
              : m
          )
        );
      } else {
        toast.error("error" in res && res.error ? res.error : "Reaction failed.");
        void loadRoom(activeRoomRef.current, { silent: true });
      }
    } catch {
      void loadRoom(activeRoomRef.current, { silent: true });
    } finally {
      reactingKeysRef.current.delete(lockKey);
      pendingMutationsRef.current = Math.max(0, pendingMutationsRef.current - 1);
    }
  };

  const handlePin = async (messageId: string) => {
    const res = await togglePinChatMessage(messageId);
    if (res.success) {
      toast.success(res.isPinned ? "Message pinned to channel" : "Message unpinned");
      void loadRoom(activeRoomRef.current, { silent: false });
    } else {
      toast.error(res.error || "Could not update pin");
    }
  };

  const handleDelete = async (messageId: string) => {
    if (!window.confirm("Remove this message from UniChat?")) return;
    const targetRoom = activeRoom;
    let removedMsg: RenderChatMessage | undefined;
    setMessages((prev) => {
      removedMsg = prev.find((m) => m.id === messageId);
      return prev.filter((m) => m.id !== messageId);
    });
    pendingMutationsRef.current += 1;
    try {
      const res = await deleteChatMessage(messageId);
      if (res.success) {
        if (pinnedMessage?.id === messageId) setPinnedMessage(null);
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

  const jumpToMessage = (messageId: string) => {
    const el = document.getElementById(`chat-msg-${messageId}`);
    if (!el) {
      toast.info("Original message is earlier in history — tap 'Load earlier messages' above.");
      return;
    }
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightedId(messageId);
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedId((cur) => (cur === messageId ? null : cur));
      highlightTimerRef.current = null;
    }, 1800);
  };

  const handleSelectRoom = (room: string) => {
    if (room !== activeRoom) {
      setIsLoading(true);
      setMessages([]);
      setPinnedMessage(null);
      setTypingUsers([]);
      setReplyingTo(null);
      setEditingMsg(null);
      setOpenActionsId(null);
      setNewIncomingCount(0);
      setActiveRoom(room);
    }
    setMobileView("chat");
  };

  const handleMentionMember = (memberName: string) => {
    const handle = memberName.trim().split(/\s+/)[0].replace(/[^A-Za-z0-9_.-]/g, "");
    if (!handle) return;
    setDraft((prev) => `${prev ? `${prev} ` : ""}@${handle} `);
    setMobileView("chat");
    window.setTimeout(() => textareaRef.current?.focus(), 40);
  };

  const currentRoomMeta =
    chatConfig.rooms.find((r) => r.id === activeRoom) ||
    chatConfig.rooms[0] ||
    DEFAULT_UNICHAT_CONFIG.rooms[0];
  const isReadOnlyForUser = Boolean(
    (currentRoomMeta.isReadOnly || page.isReadOnlyFlag) && !currentUser.isAdmin
  );
  const pageNoticeTone =
    page.noticeVariant === "warning"
      ? "bg-amber-500/10 border-amber-500/25 text-amber-700 dark:text-amber-300"
      : page.noticeVariant === "accent"
        ? "bg-accent/10 border-accent/25 text-accent"
        : "bg-bg-card/80 border-border/70 text-text-secondary";
  const PageNoticeIcon =
    page.noticeVariant === "warning"
      ? AlertTriangle
      : page.noticeVariant === "accent"
        ? Sparkles
        : Info;
  const otherRoomsUnread = roomSummaries
    .filter((s) => s.id !== activeRoom)
    .reduce((sum, s) => sum + s.unreadCount, 0);

  if (isUniChatPaused) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16">
        <div className="studio-card p-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/12 border border-amber-500/30 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-bold text-text-primary">
            {page.resolveTitle("UniChat")} is Temporarily Paused
          </h1>
          <p className="text-sm text-text-secondary max-w-md mx-auto leading-relaxed">
            Campus Admin has temporarily paused live campus chat channels. Check back shortly.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-[calc(100dvh-3.75rem-4rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px)-var(--site-banner-h,0px))] [@media(max-height:480px)]:h-[calc(100dvh-3.75rem-3rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px)-var(--site-banner-h,0px))] lg:h-[calc(100dvh-3.75rem-var(--site-banner-h,0px))] w-full flex overflow-hidden bg-bg-dark">
      {/* Left Channels Rail (Always visible on desktop; full-screen toggle on mobile) */}
      <div
        className={`${
          mobileView === "list" ? "flex w-full" : "hidden"
        } lg:flex lg:w-auto h-full min-h-0`}
      >
        <ChatSidebar
          rooms={chatConfig.rooms}
          activeRoom={activeRoom}
          roomSummaries={roomSummaries}
          activeMembers={activeMembers}
          activeCount={activeCount}
          title={page.resolveTitle("UniChat")}
          subtitle={page.resolveSubtitle("SEU Campus Channels")}
          onSelectRoom={handleSelectRoom}
          onMentionMember={handleMentionMember}
        />
      </div>

      {/* Center Active Conversation Stage */}
      <section
        className={`${
          mobileView === "chat" ? "flex" : "hidden"
        } lg:flex flex-1 min-w-0 min-h-0 flex-col bg-bg-dark relative`}
      >
        {/* Sticky Chat Top Header */}
        <header className="px-3 sm:px-4 h-14 border-b border-border/80 bg-bg-sidebar/80 backdrop-blur-md flex items-center justify-between gap-2 flex-shrink-0 z-10">
          <div className="flex items-center gap-2.5 min-w-0">
            {/* Mobile Back to Rooms button */}
            <button
              type="button"
              onClick={() => setMobileView("list")}
              aria-label="Back to campus rooms"
              className="lg:hidden relative p-2 -ml-1 rounded-xl text-text-secondary hover:text-text-primary hover:bg-bg-card flex-shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
              {otherRoomsUnread > 0 && (
                <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-danger" />
              )}
            </button>

            <div
              className={`w-9 h-9 rounded-2xl bg-gradient-to-br ${currentRoomMeta.accent} text-slate-950 flex items-center justify-center flex-shrink-0 shadow-sm`}
            >
              <Hash className="w-4 h-4 stroke-[2.5]" />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-text-primary truncate">
                  {currentRoomMeta.label}
                </h2>
                <span className="inline-flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold flex-shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  {activeCount}
                </span>
              </div>
              <p className="text-[11px] text-text-muted truncate">{currentRoomMeta.desc}</p>
            </div>
          </div>

          <div className="flex items-center gap-1 flex-shrink-0">
            <button
              type="button"
              onClick={toggleSound}
              title={soundEnabled ? "Mute chat sound" : "Enable chat sound"}
              aria-label={soundEnabled ? "Mute chat sound" : "Enable chat sound"}
              className={`p-2 rounded-xl transition-colors ${
                soundEnabled
                  ? "text-accent bg-accent/10"
                  : "text-text-muted hover:text-text-primary hover:bg-bg-card"
              }`}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() =>
                setRightPanel((p) => (p === "search" ? "none" : "search"))
              }
              title="Search messages in channel"
              aria-label="Search messages in channel"
              className={`p-2 rounded-xl transition-colors ${
                rightPanel === "search"
                  ? "text-accent bg-accent/10"
                  : "text-text-muted hover:text-text-primary hover:bg-bg-card"
              }`}
            >
              <Search className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() =>
                setRightPanel((p) => (p === "members" ? "none" : "members"))
              }
              title="Online & active members"
              aria-label="Online and active members"
              className={`p-2 rounded-xl transition-colors ${
                rightPanel === "members"
                  ? "text-accent bg-accent/10"
                  : "text-text-muted hover:text-text-primary hover:bg-bg-card"
              }`}
            >
              <Users className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Optional Admin Page Override Notice Banner */}
        {page.noticeBanner && (
          <div
            className={`px-3.5 py-1.5 border-b text-[11px] flex items-center gap-2 flex-shrink-0 ${pageNoticeTone}`}
          >
            <PageNoticeIcon className="w-3.5 h-3.5 flex-shrink-0" />
            <span className="truncate">{page.noticeBanner}</span>
          </div>
        )}

        {/* Optional Admin Global Welcome / Rules Strip */}
        {chatConfig.welcomeNotice.trim() && (
          <div className="px-3.5 py-1.5 border-b border-border/60 bg-bg-card/60 text-[11px] text-text-secondary flex-shrink-0 truncate">
            {chatConfig.welcomeNotice}
          </div>
        )}

        {/* Pinned Message Banner */}
        {pinnedMessage && (
          <div className="px-3.5 py-2 border-b border-amber-500/20 bg-amber-500/10 flex items-center justify-between gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={() => jumpToMessage(pinnedMessage.id)}
              className="flex items-center gap-2 min-w-0 text-left flex-1"
            >
              <Pin className="w-3.5 h-3.5 text-amber-500 flex-shrink-0" />
              <div className="min-w-0">
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 mr-1.5">
                  Pinned
                </span>
                <span className="text-xs text-text-primary truncate inline-block max-w-full align-bottom">
                  {pinnedMessage.content}
                </span>
              </div>
            </button>
            {currentUser.isAdmin && (
              <button
                type="button"
                onClick={() => void handlePin(pinnedMessage.id)}
                className="text-[11px] font-semibold text-text-muted hover:text-text-primary flex-shrink-0 px-2 py-0.5 rounded-lg hover:bg-bg-card"
              >
                Unpin
              </button>
            )}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mx-3 mt-2 p-2.5 rounded-xl bg-danger/10 border border-danger/25 text-danger text-xs flex-shrink-0"
          >
            {error}
          </div>
        )}

        {/* Messages Feed */}
        <div
          ref={scrollContainerRef}
          onScroll={() => {
            const el = scrollContainerRef.current;
            if (!el) return;
            const near = el.scrollHeight - el.scrollTop - el.clientHeight < 110;
            setIsNearBottom(near);
            if (near) setNewIncomingCount(0);
          }}
          onClick={(e) => {
            if (e.target === scrollContainerRef.current) setOpenActionsId(null);
          }}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 sm:px-5 py-3"
        >
          {/* Load Earlier History Button */}
          {hasMoreOlder && !isLoading && (
            <div className="flex justify-center pb-3">
              <button
                type="button"
                disabled={loadingOlder}
                onClick={() => void handleLoadOlder()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-bg-card border border-border text-[11px] font-semibold text-text-secondary hover:text-text-primary hover:border-accent/50 transition-colors disabled:opacity-50"
              >
                {loadingOlder ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <ChevronUp className="w-3.5 h-3.5" />
                )}
                {loadingOlder ? "Loading earlier..." : "Load earlier messages"}
              </button>
            </div>
          )}

          {isLoading ? (
            <div className="space-y-4 py-2 animate-pulse">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className={`flex items-end gap-2.5 ${i % 3 === 1 ? "flex-row-reverse" : ""}`}
                >
                  {i % 3 !== 1 && <div className="w-8 h-8 rounded-full bg-bg-card flex-shrink-0" />}
                  <div
                    className={`h-11 rounded-2xl bg-bg-card ${
                      i % 2 === 0 ? "w-56 sm:w-72" : "w-40 sm:w-52"
                    }`}
                  />
                </div>
              ))}
            </div>
          ) : messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-4 py-12">
              <div
                className={`w-14 h-14 rounded-3xl bg-gradient-to-br ${currentRoomMeta.accent} text-slate-950 flex items-center justify-center mb-3 shadow-md`}
              >
                <MessageSquareHeart className="w-7 h-7" />
              </div>
              <p className="text-sm font-bold text-text-primary">
                Welcome to #{currentRoomMeta.label}
              </p>
              <p className="text-xs text-text-muted mt-1 max-w-xs leading-relaxed">
                {currentRoomMeta.desc}. Say salam, drop a question, or mention classmates with @.
              </p>
            </div>
          ) : (
            <div className="max-w-4xl mx-auto pb-2">
              {messages.map((msg, idx) => {
                const flags = computeMessageGroupFlags(messages, idx);
                return (
                  <div key={msg.id}>
                    {flags.showDateDivider && (
                      <div className="flex items-center justify-center my-4">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted px-3 py-1 rounded-full bg-bg-card/90 border border-border/70 shadow-xs">
                          {msg.dateLabel}
                        </span>
                      </div>
                    )}
                    <MessageBubble
                      msg={msg}
                      flags={flags}
                      allowedReactions={chatConfig.allowedReactions}
                      isReadOnlyForUser={isReadOnlyForUser}
                      isHighlighted={highlightedId === msg.id}
                      isActionsOpen={openActionsId === msg.id}
                      onToggleActions={(id) =>
                        setOpenActionsId((cur) => (cur === id ? null : id))
                      }
                      onReply={(target) => {
                        if (isReadOnlyForUser) return;
                        setEditingMsg(null);
                        setReplyingTo(target);
                        textareaRef.current?.focus();
                      }}
                      onEdit={(target) => {
                        if (isReadOnlyForUser) return;
                        setReplyingTo(null);
                        setEditingMsg(target);
                        setDraft(target.content);
                        textareaRef.current?.focus();
                      }}
                      onReact={(id, emoji) => {
                        if (isReadOnlyForUser) return;
                        void handleReact(id, emoji);
                      }}
                      onPin={(id) => void handlePin(id)}
                      onDelete={(id) => {
                        if (isReadOnlyForUser) return;
                        void handleDelete(id);
                      }}
                      onRetry={handleRetryFailed}
                      onJumpToMessage={jumpToMessage}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Floating Scroll-to-Bottom / Unread New Messages Pill */}
        {!isNearBottom && (
          <button
            type="button"
            onClick={() => scrollToBottom(true)}
            className="absolute right-4 bottom-24 z-20 inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-bg-card border border-border shadow-lg text-xs font-bold text-text-primary hover:border-accent transition-transform active:scale-95"
          >
            {newIncomingCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-extrabold">
                {newIncomingCount} new
              </span>
            )}
            <ArrowDown className="w-4 h-4 text-accent" />
          </button>
        )}

        {/* Live Typing Indicator Strip */}
        <div className="h-6 px-4 flex items-center flex-shrink-0 bg-bg-dark/80">
          {typingUsers.length > 0 && (
            <div className="inline-flex items-center gap-2 text-[11px] text-text-secondary">
              <span className="inline-flex items-center gap-0.5">
                <span className="w-1.5 h-1.5 rounded-full bg-accent animate-bounce [animation-delay:0ms]" />
                <span className="w-1.5 h-1.5 rounded-full bg-accent animate-bounce [animation-delay:150ms]" />
                <span className="w-1.5 h-1.5 rounded-full bg-accent animate-bounce [animation-delay:300ms]" />
              </span>
              <span>
                <strong>
                  {typingUsers.length === 1
                    ? typingUsers[0]
                    : `${typingUsers.slice(0, 2).join(", ")}${
                        typingUsers.length > 2 ? ` +${typingUsers.length - 2}` : ""
                      }`}
                </strong>{" "}
                {typingUsers.length === 1 ? "is" : "are"} typing...
              </span>
            </div>
          )}
        </div>

        {/* Sticky Messenger Composer */}
        <MessageComposer
          roomLabel={currentRoomMeta.label}
          maxLength={chatConfig.maxMessageLength}
          slowModeSeconds={currentUser.isAdmin ? 0 : chatConfig.slowModeSeconds}
          isReadOnlyForUser={isReadOnlyForUser}
          readOnlyMessage={
            page.isReadOnlyFlag && !currentUser.isAdmin
              ? "UniChat is currently set to read-only by Campus Admin."
              : undefined
          }
          draft={draft}
          onDraftChange={setDraft}
          replyingTo={replyingTo}
          editingMsg={editingMsg}
          onCancelReplyOrEdit={() => {
            if (editingMsg) setDraft("");
            setEditingMsg(null);
            setReplyingTo(null);
          }}
          activeMembers={activeMembers}
          onSubmit={() => void handleSendOrEdit()}
          onTypingActivity={handleTypingActivity}
          textareaRef={textareaRef}
        />
      </section>

      {/* Right Context Drawer: In-Channel Search OR Active Members */}
      {rightPanel !== "none" && (
        <aside className="fixed inset-y-0 right-0 z-40 w-80 max-w-[88vw] lg:static lg:w-72 border-l border-border bg-bg-sidebar flex flex-col min-h-0 shadow-2xl lg:shadow-none">
          <div className="h-14 px-3.5 border-b border-border flex items-center justify-between gap-2 flex-shrink-0">
            <h3 className="text-xs font-bold uppercase tracking-wider text-text-primary flex items-center gap-1.5">
              {rightPanel === "search" ? (
                <>
                  <Search className="w-3.5 h-3.5 text-accent" /> Search #{currentRoomMeta.label}
                </>
              ) : (
                <>
                  <Users className="w-3.5 h-3.5 text-emerald-500" /> Active Members ({activeMembers.length})
                </>
              )}
            </h3>
            <button
              type="button"
              onClick={() => setRightPanel("none")}
              aria-label="Close panel"
              className="p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-card"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {rightPanel === "search" ? (
            <div className="flex-1 min-h-0 flex flex-col p-3 gap-3">
              <input
                type="search"
                autoFocus
                enterKeyHint="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search keywords or student name..."
                className="w-full rounded-xl bg-bg-input border border-border px-3 py-2 text-base sm:text-xs text-text-primary focus:outline-none focus:border-accent"
              />
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-2">
                {isSearching ? (
                  <div className="py-8 flex items-center justify-center gap-2 text-xs text-text-muted">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Searching...
                  </div>
                ) : searchQuery.trim().length < 2 ? (
                  <p className="text-xs text-text-muted text-center py-6">
                    Type at least 2 characters to search messages in #{currentRoomMeta.label}.
                  </p>
                ) : searchResults.length === 0 ? (
                  <p className="text-xs text-text-muted text-center py-6">No matching messages.</p>
                ) : (
                  searchResults.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        jumpToMessage(m.id);
                        if (window.innerWidth < 1024) setRightPanel("none");
                      }}
                      className="w-full text-left p-2.5 rounded-xl bg-bg-card border border-border hover:border-accent/50 transition-colors space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-bold text-text-primary truncate">{m.authorName}</span>
                        <span className="text-[10px] text-text-muted font-mono flex-shrink-0">
                          {m.dateLabel}
                        </span>
                      </div>
                      <p className="text-xs text-text-secondary line-clamp-2">{m.content}</p>
                    </button>
                  ))
                )}
              </div>
            </div>
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 space-y-1.5">
              {activeMembers.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    handleMentionMember(m.name);
                    if (window.innerWidth < 1024) setRightPanel("none");
                  }}
                  className="w-full text-left p-2 rounded-xl hover:bg-bg-card flex items-center gap-2.5 transition-colors"
                >
                  <div className="relative w-8 h-8 rounded-full bg-primary text-white text-xs font-bold flex items-center justify-center overflow-hidden flex-shrink-0">
                    {m.avatarUrl && !failedMemberAvatars.has(m.id) ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={m.avatarUrl}
                        alt=""
                        onError={() =>
                          setFailedMemberAvatars((prev) => {
                            if (prev.has(m.id)) return prev;
                            const next = new Set(prev);
                            next.add(m.id);
                            return next;
                          })
                        }
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      m.name[0]?.toUpperCase() || "S"
                    )}
                    <span
                      className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full ring-2 ring-bg-sidebar ${
                        m.isOnline ? "bg-emerald-500" : "bg-slate-400"
                      }`}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-text-primary truncate flex items-center gap-1">
                      <span className="truncate">{m.name}</span>
                      {m.isAdmin && <ShieldCheck className="w-3 h-3 text-amber-500 flex-shrink-0" />}
                    </div>
                    <div className="text-[10px] text-text-muted truncate">
                      {m.dept || "SEU"} {m.batch ? `· Batch ${m.batch}` : ""} ·{" "}
                      {m.isOnline ? "Online" : "Active recently"}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </aside>
      )}
    </div>
  );
}
