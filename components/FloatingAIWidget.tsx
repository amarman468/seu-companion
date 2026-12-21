"use client";

import { useState, useRef, useEffect } from "react";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { motion, AnimatePresence } from "framer-motion";
import { acquireBodyScrollLock } from "@/lib/scroll-lock";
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
}

const QUICK_PROMPTS = [
  "What is SEU's grading scale & probation CGPA?",
  "How does SEU's 75% attendance & retake policy work?",
  "List SEU shuttle bus routes to Tejgaon campus",
  "How do tuition waivers & 40/30/30 installments work?",
];

const HIDDEN_PREFIXES = [
  "/dashboard/ai",
  "/dashboard/bus/driver",
  "/dashboard/admin",
  "/login",
  "/register",
  "/activate",
];

const markdownComponents = {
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
    const safeExternal = href && /^https?:\/\//i.test(href);
    const safeInternal = href && href.startsWith("/") && !href.startsWith("//");
    if (safeExternal) {
      return (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-accent underline hover:text-accent-glow break-all"
        >
          {children}
        </a>
      );
    }
    if (safeInternal) {
      return (
        <Link href={href} className="text-accent underline hover:text-accent-glow">
          {children}
        </Link>
      );
    }
    return <span>{children}</span>;
  },
  img: () => null,
};

export function FloatingAIWidget() {
  const pathname = usePathname();
  const { data: session, status } = useSession();
  const [open, setOpen] = useState(false);
  const [hasUnread, setHasUnread] = useState(false);
  const [messages, setMessages] = useState<MiniMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [upgradePromptUrl, setUpgradePromptUrl] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const openRef = useRef(open);
  const idRef = useRef(0);

  const userRole = (session?.user as { role?: string } | undefined)?.role;
  const hasActivePass = session?.user?.hasActiveMembership ?? false;
  const hidden =
    userRole === "DRIVER" ||
    HIDDEN_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  const isDashboard = pathname.startsWith("/dashboard");

  useEffect(() => {
    openRef.current = open;
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setHasUnread(false);
      endRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [open, messages]);

  useEffect(() => {
    if (!open) return;
    const isMobile = window.matchMedia("(max-width: 639px)").matches;
    const releaseLock = isMobile ? acquireBodyScrollLock() : null;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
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
    if (isLoading) return;
    const trimmed = (text ?? input).trim();
    if (!trimmed) return;

    const userMsg: MiniMessage = {
      id: `w-${idRef.current++}`,
      role: "user",
      content: trimmed,
    };
    const assistantId = `w-${idRef.current++}`;
    const rawHistory = [...messages, userMsg]
      .slice(-16)
      .map((m) => ({ role: m.role, content: m.content.slice(0, 7800) }));
    // Keep total history payload safely under the 32,000-char API ceiling
    let totalChars = rawHistory.reduce((sum, m) => sum + m.content.length, 0);
    while (rawHistory.length > 1 && totalChars > 30_000) {
      const removed = rawHistory.shift();
      totalChars -= removed?.content.length ?? 0;
    }
    // Gemini requires conversation history to start with a user turn (never role: "model")
    while (rawHistory.length > 1 && rawHistory[0].role !== "user") {
      rawHistory.shift();
    }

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
          stream: true,
          messages: rawHistory,
        }),
      });

      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as {
          error?: string;
          upgradeUrl?: string;
        };
        const errMsg = errData.error || "Could not reach SEU AI right now.";
        if (errData.upgradeUrl) {
          setUpgradePromptUrl(errData.upgradeUrl);
        }
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantId ? { ...m, content: errMsg } : m))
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
              m.id === assistantId ? { ...m, content: "No response generated." } : m
            )
          );
        }
      } else {
        const data = await res.json().catch(() => ({}));
        const reply = data.reply || "No response generated.";
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantId ? { ...m, content: reply } : m))
        );
      }

      if (!openRef.current) setHasUnread(true);
    } catch (err) {
      if ((err as Error)?.name === "AbortError") {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId && !m.content ? { ...m, content: "*(Stopped.)*" } : m
          )
        );
      } else {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? { ...m, content: "Network error. Please check your connection and try again." }
              : m
          )
        );
      }
    } finally {
      abortRef.current = null;
      setIsLoading(false);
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
            aria-label="SEU AI Assistant chat"
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{
              opacity: 1,
              y: 0,
              scale: 1,
              transition: { duration: 0.2, ease: [0.23, 1, 0.32, 1] },
            }}
            exit={{
              opacity: 0,
              y: 8,
              scale: 0.97,
              transition: { duration: 0.14, ease: [0.23, 1, 0.32, 1] },
            }}
            className="sm:origin-bottom-right fixed inset-x-3 top-[calc(0.75rem+env(safe-area-inset-top,0px))] bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:inset-auto sm:static sm:mb-3 sm:w-[390px] sm:h-[min(510px,calc(100dvh-7.5rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px)))] [@media(max-height:540px)]:fixed [@media(max-height:540px)]:inset-x-auto [@media(max-height:540px)]:right-[calc(0.75rem+env(safe-area-inset-right,0px))] [@media(max-height:540px)]:left-[calc(0.75rem+env(safe-area-inset-left,0px))] [@media(max-height:540px)]:sm:left-auto [@media(max-height:540px)]:sm:w-[400px] [@media(max-height:540px)]:top-[calc(0.5rem+env(safe-area-inset-top,0px))] [@media(max-height:540px)]:bottom-[calc(0.5rem+env(safe-area-inset-bottom,0px))] [@media(max-height:540px)]:h-auto [@media(max-height:540px)]:mb-0 rounded-2xl bg-bg-card border border-border shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="flex-shrink-0 px-3.5 sm:px-4 py-2.5 sm:py-3 border-b border-border bg-bg-sidebar/95 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="relative w-8 h-8 rounded-xl bg-gradient-to-br from-primary-light to-accent flex items-center justify-center flex-shrink-0">
                  <Bot className="w-4.5 h-4.5 text-white" />
                  <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-success border-2 border-bg-sidebar" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-text-primary flex items-center gap-1.5 min-w-0">
                    <span className="truncate">SEU AI Assistant</span>
                    {status !== "authenticated" && (
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-accent/15 text-accent flex-shrink-0">
                        Free
                      </span>
                    )}
                  </p>
                  <p className="text-[11px] text-text-muted truncate">
                    {isLoading ? "Responding..." : "SEU rules, bus routes & study help"}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-0.5 sm:gap-1 flex-shrink-0">
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={clearChat}
                    aria-label="Clear chat"
                    title="New chat"
                    className="inline-flex items-center justify-center min-w-9 min-h-9 sm:min-w-8 sm:min-h-8 p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-card-hover"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <Link
                  href={
                    status === "authenticated"
                      ? hasActivePass
                        ? "/dashboard/ai"
                        : "/activate"
                      : "/register"
                  }
                  onClick={() => setOpen(false)}
                  title={hasActivePass ? "Open full AI Study Studio" : "Unlock SEU Student Pass"}
                  className="inline-flex items-center px-2.5 py-2 sm:py-1.5 rounded-lg text-[11px] font-medium text-accent whitespace-nowrap hover:bg-accent/10 transition-colors"
                >
                  {hasActivePass ? "Studio" : "Get Pass"}
                </Link>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close AI chat"
                  className="inline-flex items-center justify-center min-w-9 min-h-9 sm:min-w-8 sm:min-h-8 p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-card-hover"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3.5 space-y-3">
              {messages.length === 0 ? (
                <div className="space-y-3 pt-1">
                  <div className="p-3 rounded-xl bg-bg-dark/60 border border-border text-xs text-text-secondary leading-relaxed">
                    <span className="inline-flex items-center gap-1 font-semibold text-text-primary mb-1">
                      <Sparkles className="w-3.5 h-3.5 text-accent" />{" "}
                      {hasActivePass
                        ? "SEU AI Assistant — Full Access"
                        : "Try SEU AI Free (3 messages/day)"}
                    </span>
                    <p>
                      Grounded in SEU grading, 75% attendance, waivers, bus routes &amp; coursework.
                      For unlimited chat, PDF slide uploads &amp; Smart Quizzes,{" "}
                      <Link
                        href={
                          status === "authenticated"
                            ? hasActivePass
                              ? "/dashboard/ai"
                              : "/activate"
                            : "/register"
                        }
                        onClick={() => setOpen(false)}
                        className="text-accent font-medium underline"
                      >
                        {hasActivePass ? "open AI Study Studio" : "unlock the SEU Student Pass"}
                      </Link>
                      .
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    {QUICK_PROMPTS.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => sendMessage(q)}
                        className="w-full text-left text-xs px-3 py-2 rounded-xl border border-border bg-bg-dark/40 hover:bg-bg-card-hover hover:border-accent/40 text-text-primary transition-colors"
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
                          ? "bg-primary text-white rounded-br-sm"
                          : "bg-bg-dark/60 border border-border text-text-primary rounded-bl-sm"
                      }`}
                    >
                      {m.role === "user" ? (
                        <span className="whitespace-pre-wrap">{m.content}</span>
                      ) : m.content ? (
                        <>
                          <ReactMarkdown
                            remarkPlugins={[remarkGfm]}
                            components={markdownComponents}
                          >
                            {m.content}
                          </ReactMarkdown>
                          <div className="mt-1.5 flex justify-end">
                            <button
                              type="button"
                              onClick={() => copyMessage(m.id, m.content)}
                              aria-label="Copy response"
                              className="inline-flex items-center gap-1 px-2 py-1.5 -mr-1.5 rounded-lg text-[11px] text-text-muted hover:text-accent hover:bg-bg-card-hover transition-colors"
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
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2 text-xs">
                  <p className="font-semibold text-text-primary">
                    Ready for unlimited AI Study Studio &amp; UMS OCR?
                  </p>
                  <Link
                    href={upgradePromptUrl}
                    onClick={() => setOpen(false)}
                    className="inline-flex items-center justify-center w-full py-2 px-3 rounded-lg bg-amber-400 text-slate-950 font-bold hover:bg-amber-300 transition-colors"
                  >
                    Unlock SEU Student Pass →
                  </Link>
                </div>
              )}
              <div ref={endRef} />
            </div>

            {/* Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage();
              }}
              className="flex-shrink-0 p-2.5 border-t border-border bg-bg-sidebar/70 flex items-end gap-2"
            >
              <textarea
                ref={textareaRef}
                rows={1}
                enterKeyHint="send"
                aria-label="Ask SEU AI a question"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage();
                  }
                }}
                placeholder="Ask SEU AI... (Enter to send)"
                className="flex-1 min-w-0 resize-none bg-bg-dark/60 border border-border rounded-xl px-3 py-2 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent/50 max-h-24"
              />
              {isLoading ? (
                <button
                  type="button"
                  onClick={stopGeneration}
                  aria-label="Stop generating"
                  title="Stop generating"
                  className="inline-flex items-center justify-center min-w-10 min-h-10 p-2 rounded-xl bg-danger text-white hover:opacity-90 transition-opacity flex-shrink-0"
                >
                  <Square className="w-4 h-4 fill-current" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!input.trim()}
                  aria-label="Send message"
                  className="inline-flex items-center justify-center min-w-10 min-h-10 p-2 rounded-xl bg-amber-400 text-slate-950 disabled:opacity-40 hover:opacity-90 transition-opacity flex-shrink-0"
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
        aria-label={open ? "Close SEU AI Assistant" : "Open SEU AI Assistant"}
        className={`relative w-13 h-13 rounded-full bg-gradient-to-br from-primary-light to-amber-500 text-white shadow-lg shadow-primary/30 hover:scale-105 active:scale-95 transition-transform items-center justify-center ml-auto ${
          open ? "hidden sm:flex [@media(max-height:540px)]:hidden" : "flex"
        }`}
      >
        {open ? <X className="w-5 h-5" /> : <MessageCircle className="w-5 h-5" />}
        {hasUnread && !open && (
          <span className="absolute top-0.5 right-0.5 w-3 h-3 rounded-full bg-success border-2 border-bg-dark" />
        )}
      </button>
    </div>
  );
}
