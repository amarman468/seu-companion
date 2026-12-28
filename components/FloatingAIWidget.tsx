"use client";

import { useState, useRef, useEffect, useMemo } from "react";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { motion, AnimatePresence } from "framer-motion";
import { acquireBodyScrollLock } from "@/lib/scroll-lock";
import { useSiteFeatures, useUiConfig } from "@/components/studio/StudioContext";
import {
  Bot,
  MessageCircle,
  X,
  Send,
  Trash2,
  Loader2,
  Square,
  Copy,
  Check,
  Sparkles,
} from "lucide-react";

interface MiniMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  isError?: boolean;
}

const QUICK_PROMPTS = [
  "What is SEU's grading scale & probation CGPA?",
  "How does SEU's 75% attendance & retake policy work?",
  "List SEU shuttle bus routes to Tejgaon campus",
  "How do tuition waivers & 40/30/30 installments work?",
];

const PAID_QUICK_PROMPTS = [
  "What are my upcoming classes, exams & pending assignments?",
  "Check live SEU shuttle bus locations right now",
  "Which blood donors are currently available?",
  "Show latest SEU notices, deadlines & today's prayer times",
];

const HIDDEN_PREFIXES = [
  "/dashboard/ai",
  "/dashboard/chat",
  "/dashboard/bus/driver",
  "/dashboard/admin",
  "/login",
  "/register",
  "/activate",
];

function createMarkdownComponents(onNavigateInternal: () => void) {
  return {
    p: ({ children }: { children?: React.ReactNode }) => (
      <p className="mb-2 last:mb-0 leading-relaxed">{children}</p>
    ),
    ul: ({ children }: { children?: React.ReactNode }) => (
      <ul className="list-disc pl-4 mb-2 space-y-1">{children}</ul>
    ),
    ol: ({ children }: { children?: React.ReactNode }) => (
      <ol className="list-decimal pl-4 mb-2 space-y-1">{children}</ol>
    ),
    li: ({ children }: { children?: React.ReactNode }) => <li className="leading-relaxed">{children}</li>,
    h1: ({ children }: { children?: React.ReactNode }) => (
      <h1 className="text-sm font-bold mb-1.5 text-text-primary">{children}</h1>
    ),
    h2: ({ children }: { children?: React.ReactNode }) => (
      <h2 className="text-xs font-bold mb-1.5 text-text-primary">{children}</h2>
    ),
    h3: ({ children }: { children?: React.ReactNode }) => (
      <h3 className="text-xs font-bold mb-1 text-text-primary">{children}</h3>
    ),
    strong: ({ children }: { children?: React.ReactNode }) => (
      <strong className="font-semibold text-text-primary">{children}</strong>
    ),
    code: ({ children, className }: { children?: React.ReactNode; className?: string }) =>
      className ? (
        <code className="block overflow-x-auto rounded-lg bg-bg-sidebar p-2.5 text-[11px] font-mono text-text-primary my-2 border border-border">
          {children}
        </code>
      ) : (
        <code className="px-1 py-0.5 rounded bg-bg-sidebar font-mono text-[11px] text-accent border border-border/60">
          {children}
        </code>
      ),
    table: ({ children }: { children?: React.ReactNode }) => (
      <div className="overflow-x-auto my-2">
        <table className="w-full text-[11px] border-collapse border border-border">{children}</table>
      </div>
    ),
    th: ({ children }: { children?: React.ReactNode }) => (
      <th className="border border-border bg-bg-sidebar px-2 py-1 text-left font-semibold">{children}</th>
    ),
    td: ({ children }: { children?: React.ReactNode }) => (
      <td className="border border-border px-2 py-1">{children}</td>
    ),
    a: ({ href, children }: { href?: string; children?: React.ReactNode }) => {
      const safeInternal = (() => {
        if (
          typeof href !== "string" ||
          !href.startsWith("/") ||
          href.startsWith("//") ||
          /[\u0000-\u0020\\]/.test(href)
        ) {
          return false;
        }
        try {
          return new URL(href, "https://seu.local").origin === "https://seu.local";
        } catch {
          return false;
        }
      })();
      if (safeInternal && href) {
        return (
          <Link
            href={href}
            onClick={onNavigateInternal}
            className="text-accent underline hover:text-accent-glow break-words"
          >
            {children}
          </Link>
        );
      }
      const parsedExternal = (() => {
        if (!href) return null;
        try {
          const parsed = new URL(href);
          if (parsed.protocol !== "https:") return null;
          return {
            url: parsed.toString(),
            hostname: parsed.hostname.toLowerCase(),
          };
        } catch {
          return null;
        }
      })();
      if (parsedExternal) {
        const isSeuDomain =
          parsedExternal.hostname === "seu.edu.bd" ||
          parsedExternal.hostname.endsWith(".seu.edu.bd");
        return (
          <a
            href={parsedExternal.url}
            target="_blank"
            rel="noopener noreferrer"
            title={parsedExternal.hostname}
            className="text-accent underline hover:text-accent-glow break-all"
          >
            {children}
            {!isSeuDomain && (
              <span className="ml-1 text-[10px] font-mono text-text-muted no-underline inline-block">
                ({parsedExternal.hostname})
              </span>
            )}
          </a>
        );
      }
      return <span>{children}</span>;
    },
    img: () => null,
  };
}

export function FloatingAIWidget() {
  const pathname = usePathname();
  const { data: session, status } = useSession();
  const ui = useUiConfig();
  const features = useSiteFeatures();
  const brandPrefix = ui.brand.siteNamePrefix.trim() || "SEU";
  const brandFullName = `${ui.brand.siteNamePrefix} ${ui.brand.siteNameAccent}`.trim() || "SEU Companion";

  const [open, setOpen] = useState(false);
  const markdownComponents = useMemo(() => createMarkdownComponents(() => setOpen(false)), []);
  const [hasUnread, setHasUnread] = useState(false);
  const [messages, setMessages] = useState<MiniMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [upgradePromptUrl, setUpgradePromptUrl] = useState<string | null>(null);
  const feedRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const isNearBottomRef = useRef(true);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const isLoadingRef = useRef(false);
  const openRef = useRef(open);
  const idRef = useRef(0);

  const userRole = (session?.user as { role?: string } | undefined)?.role;
  const hasActivePass = session?.user?.hasActiveMembership ?? false;
  const guestCtaHref = features.registrations === false ? "/login" : "/register";
  const passCtaHref =
    status === "authenticated"
      ? hasActivePass
        ? "/dashboard/ai"
        : "/activate"
      : guestCtaHref;
  const hidden =
    userRole === "DRIVER" ||
    HIDDEN_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  const isDashboard = pathname.startsWith("/dashboard");

  useEffect(() => {
    openRef.current = open;
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setHasUnread(false);
      isNearBottomRef.current = true;
      endRef.current?.scrollIntoView({ behavior: "auto" });
    }
  }, [open]);

  useEffect(() => {
    if (!open || !isNearBottomRef.current) return;
    endRef.current?.scrollIntoView({
      behavior: isLoading || ui.theme.reducedMotion ? "auto" : "smooth",
    });
  }, [messages, open, isLoading, ui.theme.reducedMotion]);

  useEffect(() => {
    if (!open) return;
    const mq = window.matchMedia("(max-width: 639px), (max-height: 540px)");
    let releaseLock: (() => void) | null = mq.matches ? acquireBodyScrollLock() : null;

    const onViewportChange = (e: MediaQueryListEvent) => {
      if (e.matches && !releaseLock) {
        releaseLock = acquireBodyScrollLock();
      } else if (!e.matches && releaseLock) {
        releaseLock();
        releaseLock = null;
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    mq.addEventListener("change", onViewportChange);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      mq.removeEventListener("change", onViewportChange);
      window.removeEventListener("keydown", onKeyDown);
      releaseLock?.();
    };
  }, [open]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  // Auto-resize textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 96)}px`;
  }, [input]);

  if (hidden) return null;

  const stopGeneration = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    isLoadingRef.current = false;
    setIsLoading(false);
  };

  const clearChat = () => {
    stopGeneration();
    setMessages([]);
  };

  const copyMessage = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const sendMessage = async (text?: string) => {
    if (isLoadingRef.current) return;
    const trimmed = (text ?? input).trim().slice(0, 7800);
    if (!trimmed) return;

    const userMsg: MiniMessage = {
      id: `w-${idRef.current++}`,
      role: "user",
      content: trimmed,
    };
    const assistantId = `w-${idRef.current++}`;
    const maxHistoryCount = hasActivePass ? 16 : 10;
    const maxHistoryChars = hasActivePass ? 30_000 : 7_800;
    const rawHistory = [
      ...messages.filter((m) => !m.isError && m.content.trim().length > 0),
      userMsg,
    ]
      .slice(-maxHistoryCount)
      .map((m) => ({ role: m.role, content: m.content.slice(0, 7800) }));
    // Keep total history payload safely under the API character ceiling
    let totalChars = rawHistory.reduce((sum, m) => sum + m.content.length, 0);
    while (rawHistory.length > 1 && totalChars > maxHistoryChars) {
      const removed = rawHistory.shift();
      totalChars -= removed?.content.length ?? 0;
    }
    // Gemini requires conversation history to start with a user turn (never role: "model")
    while (rawHistory.length > 1 && rawHistory[0].role !== "user") {
      rawHistory.shift();
    }

    isLoadingRef.current = true;
    setMessages((prev) => [...prev, userMsg, { id: assistantId, role: "assistant", content: "" }]);
    if (!text) setInput("");
    setIsLoading(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          source: "widget",
          stream: true,
          messages: rawHistory,
        }),
      });

      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as {
          error?: string;
          upgradeUrl?: string;
        };
        const errMsg = errData.error || `Could not reach ${brandPrefix} AI right now.`;
        if (
          typeof errData.upgradeUrl === "string" &&
          errData.upgradeUrl.startsWith("/") &&
          !errData.upgradeUrl.startsWith("//")
        ) {
          setUpgradePromptUrl(errData.upgradeUrl);
        }
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId ? { ...m, content: errMsg, isError: true } : m
          )
        );
        return;
      }
      setUpgradePromptUrl(null);

      const contentType = res.headers.get("content-type") || "";
      if (contentType.includes("text/event-stream") && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let accumulated = "";

        const processFrames = (frames: string[]) => {
          for (const frame of frames) {
            const dataLine = frame
              .split("\n")
              .find((l) => l.startsWith("data: "));
            if (!dataLine) continue;
            try {
              const payload = JSON.parse(dataLine.slice(6)) as { chunk?: string; done?: boolean };
              if (payload.chunk) {
                accumulated += payload.chunk;
                const snapshot = accumulated;
                setMessages((prev) =>
                  prev.map((m) => (m.id === assistantId ? { ...m, content: snapshot } : m))
                );
              }
            } catch {
              // Ignore partial SSE JSON
            }
          }
        };

        while (true) {
          const { done, value } = await reader.read();
          if (done) {
            buffer += decoder.decode().replace(/\r\n/g, "\n");
            if (buffer.trim()) {
              processFrames(buffer.split("\n\n"));
            }
            break;
          }
          buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
          const lines = buffer.split("\n\n");
          buffer = lines.pop() ?? "";
          processFrames(lines);
        }
        if (!accumulated.trim()) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? { ...m, content: "No response generated.", isError: true }
                : m
            )
          );
        }
      } else {
        const data = await res.json().catch(() => ({}));
        const reply = data.reply || "No response generated.";
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? { ...m, content: reply, isError: !data.reply }
              : m
          )
        );
      }

      if (!openRef.current) setHasUnread(true);
    } catch (err) {
      if ((err as Error)?.name === "AbortError") {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId && !m.content
              ? { ...m, content: "*(Stopped.)*", isError: true }
              : m
          )
        );
      } else {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  content: "Network error. Please check your connection and try again.",
                  isError: true,
                }
              : m
          )
        );
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        isLoadingRef.current = false;
        setIsLoading(false);
      }
    }
  };

  return (
    <div
      className={`no-print fixed right-[calc(1rem+env(safe-area-inset-right,0px))] sm:right-[calc(1.25rem+env(safe-area-inset-right,0px))] ${open ? "z-[60]" : "z-40"} ${
        isDashboard
          ? "bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] [@media(max-height:480px)]:bottom-[calc(3.5rem+env(safe-area-inset-bottom,0px))] lg:bottom-5"
          : "bottom-[calc(1.25rem+env(safe-area-inset-bottom,0px))]"
      }`}
    >
      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-label={`${brandPrefix} AI Assistant chat`}
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{
              opacity: 1,
              y: 0,
              scale: 1,
              transition: { duration: 0.18, ease: [0.23, 1, 0.32, 1] },
            }}
            exit={{
              opacity: 0,
              y: 8,
              scale: 0.97,
              transition: { duration: 0.14, ease: [0.23, 1, 0.32, 1] },
            }}
            className="modal-surface sm:origin-bottom-right fixed inset-x-3 top-[calc(0.75rem+env(safe-area-inset-top,0px))] bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:inset-auto sm:static sm:mb-3 sm:w-[400px] sm:h-[min(540px,calc(100dvh-7.5rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px)))] [@media(max-height:540px)]:fixed [@media(max-height:540px)]:inset-x-auto [@media(max-height:540px)]:right-[calc(0.75rem+env(safe-area-inset-right,0px))] [@media(max-height:540px)]:left-[calc(0.75rem+env(safe-area-inset-left,0px))] [@media(max-height:540px)]:sm:left-auto [@media(max-height:540px)]:sm:w-[400px] [@media(max-height:540px)]:top-[calc(0.5rem+env(safe-area-inset-top,0px))] [@media(max-height:540px)]:bottom-[calc(0.5rem+env(safe-area-inset-bottom,0px))] [@media(max-height:540px)]:h-auto [@media(max-height:540px)]:mb-0 flex flex-col overflow-hidden"
          >
            {/* UniChat Studio Messenger Header */}
            <div className="flex-shrink-0 px-3.5 sm:px-4 py-3 border-b border-border/80 bg-bg-sidebar/90 backdrop-blur-md flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="relative w-9 h-9 rounded-2xl studio-badge-accent flex items-center justify-center flex-shrink-0 shadow-sm">
                  <Bot className="w-5 h-5" />
                  <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-bg-sidebar" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold tracking-tight text-text-primary flex items-center gap-1.5 min-w-0">
                    <span className="truncate">{brandPrefix} AI Assistant</span>
                    {status !== "authenticated" && (
                      <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-accent/15 border border-accent/25 text-[var(--gradient-text-start)] dark:text-accent flex-shrink-0">
                        Free
                      </span>
                    )}
                  </p>
                  <p className="text-[11px] text-text-muted truncate flex items-center gap-1.5">
                    <span
                      className={`inline-block w-1.5 h-1.5 rounded-full flex-shrink-0 ${
                        isLoading ? "bg-amber-400 animate-pulse" : "bg-emerald-500"
                      }`}
                    />
                    <span className="truncate">
                      {isLoading ? "Responding..." : `${brandPrefix} rules, bus routes & study help`}
                    </span>
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 flex-shrink-0">
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={clearChat}
                    aria-label="Clear chat"
                    title="New chat"
                    className="inline-flex items-center justify-center min-w-9 min-h-9 sm:min-w-8 sm:min-h-8 p-1.5 rounded-xl text-text-muted hover:text-text-primary hover:bg-bg-card transition-colors duration-150"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <Link
                  href={passCtaHref}
                  onClick={() => setOpen(false)}
                  title={hasActivePass ? "Open full AI Study Studio" : `Unlock ${brandFullName} Student Pass`}
                  className="inline-flex items-center px-2.5 py-1.5 rounded-xl text-[11px] font-semibold bg-accent/12 border border-accent/25 text-[var(--gradient-text-start)] dark:text-accent whitespace-nowrap hover:bg-accent/20 transition-colors duration-150"
                >
                  {hasActivePass
                    ? "Studio"
                    : status !== "authenticated" && features.registrations === false
                      ? "Sign In"
                      : "Get Pass"}
                </Link>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close AI chat"
                  className="inline-flex items-center justify-center min-w-9 min-h-9 sm:min-w-8 sm:min-h-8 p-1.5 rounded-xl text-text-muted hover:text-text-primary hover:bg-bg-card transition-colors duration-150"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Messages Feed */}
            <div
              ref={feedRef}
              onScroll={() => {
                const el = feedRef.current;
                if (!el) return;
                const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
                isNearBottomRef.current = distFromBottom < 80;
              }}
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3.5 space-y-3 bg-bg-dark/25"
            >
              {messages.length === 0 ? (
                <div className="space-y-3 pt-1">
                  <div className="studio-card p-3.5 space-y-2 text-xs text-text-secondary leading-relaxed">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-xl studio-badge-accent flex items-center justify-center flex-shrink-0 shadow-xs">
                        <Sparkles className="w-3.5 h-3.5" />
                      </div>
                      <span className="font-bold text-text-primary">
                        {hasActivePass
                          ? `${brandPrefix} AI Assistant · Full Access`
                          : `Try ${brandPrefix} AI Free (3 messages/day)`}
                      </span>
                    </div>
                    <p>
                      {hasActivePass
                        ? `Read-only access to your routine, exams, CGPA, live buses, blood donors, shared resources, notices, To-Let, and Campus Mart. Zero edits, full privacy. For unlimited chat, PDF slide uploads & Smart Quizzes,`
                        : `Grounded in ${brandPrefix} grading, 75% attendance, waivers, bus routes & coursework. For unlimited chat, PDF slide uploads & Smart Quizzes,`}{" "}
                      <Link
                        href={passCtaHref}
                        onClick={() => setOpen(false)}
                        className="text-accent font-semibold underline underline-offset-2"
                      >
                        {hasActivePass
                          ? "open AI Study Studio"
                          : status !== "authenticated" && features.registrations === false
                            ? `sign in to ${brandFullName}`
                            : `unlock the ${brandFullName} Pass`}
                      </Link>
                      .
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <p className="px-1 text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                      Suggested prompts
                    </p>
                    {(hasActivePass ? PAID_QUICK_PROMPTS : QUICK_PROMPTS).map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => sendMessage(q)}
                        className="w-full text-left text-xs px-3 py-2.5 rounded-xl border border-border/80 bg-bg-card hover:bg-bg-card-hover hover:border-accent/40 text-text-primary transition-colors duration-150"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`group relative max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed break-words overflow-x-auto ${
                        m.role === "user"
                          ? "bg-primary text-white rounded-br-md shadow-xs"
                          : m.isError
                            ? "bg-danger/10 border border-danger/30 text-danger rounded-bl-md shadow-xs"
                            : "bg-bg-sidebar/80 border border-border/80 text-text-primary rounded-bl-md shadow-xs"
                      }`}
                    >
                      {m.role === "user" ? (
                        <span className="whitespace-pre-wrap">{m.content}</span>
                      ) : m.content ? (
                        <>
                          <ReactMarkdown
                            remarkPlugins={[remarkGfm]}
                            disallowedElements={["img"]}
                            unwrapDisallowed
                            components={markdownComponents}
                          >
                            {m.content}
                          </ReactMarkdown>
                          {!m.isError && (
                            <div className="mt-1.5 pt-1 border-t border-border/50 flex justify-end">
                              <button
                                type="button"
                                onClick={() => copyMessage(m.id, m.content)}
                                aria-label="Copy response"
                                className="inline-flex items-center gap-1 px-2 py-1 -mr-1 rounded-lg text-[11px] font-medium text-text-muted hover:text-accent hover:bg-bg-card transition-colors duration-150"
                              >
                                {copiedId === m.id ? (
                                  <>
                                    <Check className="w-3 h-3 text-success" /> Copied
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3" /> Copy
                                  </>
                                )}
                              </button>
                            </div>
                          )}
                        </>
                      ) : (
                        <span className="inline-flex items-center gap-2 text-text-muted">
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-accent" />
                          Thinking...
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
              {upgradePromptUrl && !hasActivePass && (
                <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-2.5 text-xs">
                  <p className="font-bold text-text-primary">
                    Ready for unlimited AI Study Studio &amp; UMS OCR?
                  </p>
                  <Link
                    href={
                      upgradePromptUrl === "/register" && features.registrations === false
                        ? "/login"
                        : upgradePromptUrl
                    }
                    onClick={() => setOpen(false)}
                    className="studio-cta inline-flex items-center justify-center w-full py-2 px-3 font-bold"
                  >
                    {upgradePromptUrl === "/register" && features.registrations === false
                      ? `Sign In to ${brandPrefix} →`
                      : `Unlock ${brandPrefix} Student Pass →`}
                  </Link>
                </div>
              )}
              <div ref={endRef} />
            </div>

            {/* Studio Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage();
              }}
              className="flex-shrink-0 p-2.5 sm:p-3 border-t border-border/80 bg-bg-sidebar/90 flex items-end gap-2"
            >
              <textarea
                ref={textareaRef}
                rows={1}
                maxLength={7800}
                enterKeyHint="send"
                aria-label={`Ask ${brandPrefix} AI a question`}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage();
                  }
                }}
                placeholder={`Ask ${brandPrefix} AI... (Enter to send)`}
                className="studio-input flex-1 min-w-0 resize-none px-3 py-2 text-base sm:text-xs max-h-24"
              />
              {isLoading ? (
                <button
                  type="button"
                  onClick={stopGeneration}
                  aria-label="Stop generating"
                  title="Stop generating"
                  className="inline-flex items-center justify-center min-w-10 min-h-10 p-2 rounded-xl bg-danger text-white hover:opacity-90 transition-opacity duration-150 flex-shrink-0"
                >
                  <Square className="w-4 h-4 fill-current" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!input.trim()}
                  aria-label="Send message"
                  className="studio-cta inline-flex items-center justify-center min-w-10 min-h-10 p-2 font-bold disabled:opacity-40 flex-shrink-0 shadow-xs"
                >
                  <Send className="w-4 h-4" />
                </button>
              )}
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={open ? `Close ${brandPrefix} AI Assistant` : `Open ${brandPrefix} AI Assistant`}
        className={`studio-cta relative w-13 h-13 !rounded-2xl shadow-lg shadow-black/20 ring-1 ring-white/20 [@media(hover:hover)]:hover:-translate-y-0.5 hover:brightness-105 active:scale-95 items-center justify-center ml-auto ${
          open ? "hidden sm:flex [@media(max-height:540px)]:hidden" : "flex"
        }`}
      >
        {open ? <X className="w-5 h-5" /> : <MessageCircle className="w-5 h-5" />}
        {hasUnread && !open && (
          <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-emerald-500 ring-2 ring-bg-dark" />
        )}
      </button>
    </div>
  );
}
