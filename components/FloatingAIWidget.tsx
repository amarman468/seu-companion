"use client";

import { useState, useRef, useEffect } from "react";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Bot, MessageCircle, X, Send, Sparkles, Trash2, Loader2, LogIn } from "lucide-react";

interface MiniMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
}

const QUICK_PROMPTS = [
  "What is SEU's grading scale & probation CGPA?",
  "How does SEU's 75% attendance & retake policy work?",
  "List SEU shuttle bus routes to Tejgaon campus",
];

const HIDDEN_PREFIXES = [
  "/dashboard/ai",
  "/dashboard/bus/driver",
  "/dashboard/admin",
  "/login",
  "/register",
];

export function FloatingAIWidget() {
  const pathname = usePathname();
  const { data: session, status } = useSession();
  const [open, setOpen] = useState(false);
  const [hasUnread, setHasUnread] = useState(false);
  const [messages, setMessages] = useState<MiniMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const idRef = useRef(0);

  const userRole = (session?.user as { role?: string } | undefined)?.role;
  const hidden =
    userRole === "DRIVER" ||
    HIDDEN_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setHasUnread(false);
      endRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [open, messages]);

  if (hidden) return null;

  const sendMessage = async (text?: string) => {
    if (isLoading) return;
    const trimmed = (text ?? input).trim();
    if (!trimmed) return;

    const userMsg: MiniMessage = {
      id: `w-${idRef.current++}`,
      role: "user",
      content: trimmed,
    };
    const nextHistory = [...messages, userMsg].slice(-20);
    setMessages((prev) => [...prev, userMsg]);
    if (!text) setInput("");
    setIsLoading(true);

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: nextHistory.map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      const reply = res.ok
        ? data.reply || "No response generated."
        : data.error || "Could not reach SEU AI right now.";

      setMessages((prev) => [
        ...prev,
        { id: `w-${idRef.current++}`, role: "assistant", content: reply },
      ]);
      if (!open) setHasUnread(true);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `w-${idRef.current++}`,
          role: "assistant",
          content: "Network error. Please check your connection and try again.",
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="no-print fixed bottom-20 lg:bottom-5 right-4 sm:right-5 z-[60]">
      {open && (
        <div className="mb-3 w-[calc(100vw-2rem)] sm:w-[380px] h-[500px] max-h-[72dvh] rounded-2xl bg-bg-card border border-border shadow-2xl flex flex-col overflow-hidden">
          {/* Header */}
          <div className="px-4 py-3 border-b border-border bg-bg-sidebar/90 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="relative w-8 h-8 rounded-xl bg-gradient-to-br from-primary-light to-accent flex items-center justify-center flex-shrink-0">
                <Bot className="w-4.5 h-4.5 text-white" />
                <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-success border-2 border-bg-sidebar" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-text-primary truncate">SEU AI Assistant</p>
                <p className="text-[11px] text-text-muted truncate">
                  {isLoading ? "Thinking..." : "SEU rules, courses & study help"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMessages([])}
                  aria-label="Clear chat"
                  title="New chat"
                  className="p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-card-hover"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <Link
                href="/dashboard/ai"
                onClick={() => setOpen(false)}
                title="Open full AI Study Studio"
                className="px-2 py-1 rounded-lg text-[11px] font-medium text-accent hover:bg-accent/10 transition-colors"
              >
                Studio
              </Link>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close AI chat"
                className="p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-card-hover"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Body */}
          {status !== "authenticated" ? (
            <div className="flex-1 p-6 flex flex-col items-center justify-center text-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-accent/15 text-accent flex items-center justify-center">
                <Sparkles className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-text-primary">
                  Ask SEU AI Anything
                </h3>
                <p className="text-xs text-text-secondary mt-1.5 leading-relaxed">
                  Sign in with your SEU Companion account to ask about SEU grading rules, study plans,
                  upload slides, or generate interactive Smart Quizzes.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  href="/login"
                  onClick={() => setOpen(false)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-bg-dark text-xs font-semibold hover:opacity-90 transition-opacity"
                >
                  <LogIn className="w-3.5 h-3.5" /> Sign In
                </Link>
                <Link
                  href="/register"
                  onClick={() => setOpen(false)}
                  className="px-4 py-2 rounded-xl border border-border text-xs font-medium text-text-primary hover:bg-bg-card-hover transition-colors"
                >
                  Register Free
                </Link>
              </div>
            </div>
          ) : (
            <>
              <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
                {messages.length === 0 ? (
                  <div className="space-y-3 pt-2">
                    <div className="p-3 rounded-xl bg-bg-dark/50 border border-border text-xs text-text-secondary leading-relaxed">
                      Hi! Ask me about SEU academic rules, your CGPA/routine, or study concepts.
                      For PDF uploads &amp; Smart Quizzes, open the{" "}
                      <Link
                        href="/dashboard/ai"
                        onClick={() => setOpen(false)}
                        className="text-accent font-medium underline"
                      >
                        AI Study Studio
                      </Link>
                      .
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
                        className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                          m.role === "user"
                            ? "bg-primary-light text-white rounded-br-sm"
                            : "bg-bg-dark/60 border border-border text-text-primary rounded-bl-sm prose prose-invert prose-xs max-w-none"
                        }`}
                      >
                        {m.role === "user" ? (
                          m.content
                        ) : (
                          <ReactMarkdown
                            remarkPlugins={[remarkGfm]}
                            components={{ img: () => null }}
                          >
                            {m.content}
                          </ReactMarkdown>
                        )}
                      </div>
                    </div>
                  ))
                )}
                {isLoading && (
                  <div className="flex justify-start">
                    <div className="px-3.5 py-2.5 rounded-2xl bg-bg-dark/60 border border-border text-xs text-text-muted inline-flex items-center gap-2">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-accent" />
                      Thinking...
                    </div>
                  </div>
                )}
                <div ref={endRef} />
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendMessage();
                }}
                className="p-2.5 border-t border-border bg-bg-sidebar/60 flex items-center gap-2"
              >
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask SEU AI..."
                  className="flex-1 bg-bg-dark/60 border border-border rounded-xl px-3 py-2 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent/50"
                />
                <button
                  type="submit"
                  disabled={isLoading || !input.trim()}
                  aria-label="Send message"
                  className="p-2 rounded-xl bg-accent text-bg-dark disabled:opacity-40 hover:opacity-90 transition-opacity"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? "Close SEU AI Assistant" : "Open SEU AI Assistant"}
        className="relative w-13 h-13 rounded-full bg-gradient-to-br from-primary-light to-accent text-white shadow-lg shadow-primary/30 hover:scale-105 active:scale-95 transition-transform flex items-center justify-center"
      >
        {open ? <X className="w-5 h-5" /> : <MessageCircle className="w-5 h-5" />}
        {hasUnread && !open && (
          <span className="absolute top-0.5 right-0.5 w-3 h-3 rounded-full bg-success border-2 border-bg-dark" />
        )}
      </button>
    </div>
  );
}
