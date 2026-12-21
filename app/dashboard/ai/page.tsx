"use client";

import { Suspense, useState, useRef, useEffect } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Bot,
  Send,
  Paperclip,
  Sparkles,
  User,
  Copy,
  Check,
  RotateCcw,
  FileText,
  BookOpen,
  HelpCircle,
  Zap,
  X,
  Image as ImageIcon,
} from "lucide-react";
const SmartQuizPanel = dynamic(
  () => import("./_components/SmartQuizPanel").then((m) => m.SmartQuizPanel),
  {
    loading: () => (
      <div className="glass-card p-5 space-y-4 animate-pulse">
        <div className="grid grid-cols-2 md:grid-cols-12 gap-3">
          <div className="col-span-2 md:col-span-3 h-9 rounded-xl bg-bg-dark/60" />
          <div className="col-span-2 md:col-span-5 h-9 rounded-xl bg-bg-dark/60" />
          <div className="col-span-1 md:col-span-2 h-9 rounded-xl bg-bg-dark/60" />
          <div className="col-span-1 md:col-span-2 h-9 rounded-xl bg-bg-dark/60" />
        </div>
        <div className="h-10 rounded-xl bg-bg-dark/50" />
      </div>
    ),
  }
);

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  isError?: boolean;
  attachment?: { base64: string; type: string; name: string };
}

const SUGGESTIONS = [
  {
    icon: FileText,
    label: "Summarize Notes",
    prompt: "Summarize the key concepts from my uploaded notes",
  },
  {
    icon: BookOpen,
    label: "Generate Flashcards",
    prompt: "Create flashcards for the topic of Data Structures — Binary Trees",
  },
  {
    icon: HelpCircle,
    label: "Explain a Topic",
    prompt: "Explain the concept of polymorphism in OOP with examples",
  },
  {
    icon: Zap,
    label: "Quiz Me",
    prompt: "Generate 5 MCQ questions on Database Normalization (1NF, 2NF, 3NF)",
  },
];

const MAX_CLIENT_ATTACHMENT_BYTES = 3 * 1024 * 1024;
const MAX_CHAT_MESSAGE_CHARS = 7800;
const MAX_TOTAL_HISTORY_CHARS = 30_000;
const ALLOWED_ATTACHMENT_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
]);

const EXT_TO_MIME: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".pdf": "application/pdf",
};

function resolveAttachmentMime(file: File): string | null {
  if (file.type && ALLOWED_ATTACHMENT_MIMES.has(file.type)) return file.type;
  const dotIdx = file.name.lastIndexOf(".");
  if (dotIdx >= 0) {
    const ext = file.name.slice(dotIdx).toLowerCase();
    return EXT_TO_MIME[ext] ?? null;
  }
  return null;
}

function trimHistoryToBudget(history: Message[]): Array<{ role: "user" | "assistant"; content: string }> {
  const result: Array<{ role: "user" | "assistant"; content: string }> = [];
  let totalChars = 0;

  for (let i = history.length - 1; i >= 0; i--) {
    const raw = history[i].content.slice(0, MAX_CHAT_MESSAGE_CHARS);
    if (result.length === 0) {
      result.push({ role: history[i].role, content: raw.slice(0, MAX_TOTAL_HISTORY_CHARS) });
      totalChars = result[0].content.length;
      continue;
    }
    if (totalChars + raw.length > MAX_TOTAL_HISTORY_CHARS) break;
    result.push({ role: history[i].role, content: raw });
    totalChars += raw.length;
  }

  return result.reverse();
}

function AIAssistantContent() {
  const searchParams = useSearchParams();
  const [studioMode, setStudioMode] = useState<"chat" | "quiz">("chat");
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [attachError, setAttachError] = useState("");
  const [attachment, setAttachment] = useState<{ base64: string; type: string; name: string } | null>(
    null
  );

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messageIdRef = useRef(0);
  const isLoadingRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  const [initialQuizCode, setInitialQuizCode] = useState("");
  const [initialQuizTopic, setInitialQuizTopic] = useState("");
  const [dismissedPromptBanner, setDismissedPromptBanner] = useState(false);
  const prefilledPromptRef = useRef<string | null>(null);

  const tabParam = searchParams.get("tab");
  const codeParam = searchParams.get("code")?.trim() || "";
  const topicParam = searchParams.get("topic")?.trim() || "";
  const promptParam = searchParams.get("prompt")?.trim() || "";

  useEffect(() => {
    if (tabParam === "chat" || (promptParam && tabParam !== "quiz")) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setStudioMode("chat");
      if (codeParam) setInitialQuizCode(codeParam);
      if (topicParam) setInitialQuizTopic(topicParam);
      if (promptParam && prefilledPromptRef.current !== promptParam) {
        prefilledPromptRef.current = promptParam;
        setDismissedPromptBanner(false);
        setInput(promptParam.slice(0, MAX_CHAT_MESSAGE_CHARS));
        window.setTimeout(() => {
          if (inputRef.current) {
            inputRef.current.focus();
            inputRef.current.style.height = "auto";
            inputRef.current.style.height = `${Math.min(inputRef.current.scrollHeight, 140)}px`;
          }
        }, 0);
      }
    } else if (tabParam === "quiz" || codeParam || topicParam) {
      setStudioMode("quiz");
      if (codeParam) setInitialQuizCode(codeParam);
      if (topicParam) setInitialQuizTopic(topicParam);
    }
  }, [tabParam, codeParam, topicParam, promptParam]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAttachError("");

    if (file.size > MAX_CLIENT_ATTACHMENT_BYTES) {
      setAttachError("File exceeds the 3MB limit. Please choose a smaller image or PDF.");
      e.target.value = "";
      return;
    }

    const resolvedMime = resolveAttachmentMime(file);
    if (!resolvedMime) {
      setAttachError("Allowed attachment types: JPEG, PNG, WebP, GIF, or PDF.");
      e.target.value = "";
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const rawUrl = String(event.target?.result || "");
      // Ensure data URI carries the inferred MIME if the browser left file.type empty
      const base64 = rawUrl.startsWith("data:application/octet-stream;")
        ? rawUrl.replace("data:application/octet-stream;", `data:${resolvedMime};`)
        : rawUrl.startsWith("data:;base64,")
          ? rawUrl.replace("data:;base64,", `data:${resolvedMime};base64,`)
          : rawUrl;
      setAttachment({
        base64,
        type: resolvedMime,
        name: file.name,
      });
    };
    reader.onerror = () => {
      setAttachError("Could not read the selected file. Please try another file.");
      e.target.value = "";
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleSend = async (text?: string) => {
    if (isLoadingRef.current) return;
    const rawMessageText = text ?? input.trim();
    const messageText = rawMessageText.slice(0, MAX_CHAT_MESSAGE_CHARS);
    // Preserve an attached note/slide even when clicking a suggestion card like "Summarize Notes"
    const activeAttachment = attachment;
    if (!messageText && !activeAttachment) return;

    setAttachError("");
    setDismissedPromptBanner(true);

    const userMessage: Message = {
      id: `msg-${messageIdRef.current++}`,
      role: "user",
      content: messageText,
      attachment: activeAttachment || undefined,
    };

    const nextHistory = [...messages.filter((m) => !m.isError), userMessage].slice(-40);
    setMessages((prev) => [...prev, userMessage]);
    setAttachment(null);
    if (!text) {
      setInput("");
      if (inputRef.current) {
        inputRef.current.style.height = "auto";
      }
    }
    isLoadingRef.current = true;
    setIsLoading(true);

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileBase64: userMessage.attachment?.base64,
          // Trim oldest turns so total payload always stays under the server 32k character cap
          messages: trimHistoryToBudget(nextHistory),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (controller.signal.aborted) return;

      if (res.ok) {
        const aiMessage: Message = {
          id: `msg-${messageIdRef.current++}`,
          role: "assistant",
          content: data.reply || "No response received.",
        };
        setMessages((prev) => [...prev, aiMessage]);
      } else {
        const errMessage: Message = {
          id: `msg-${messageIdRef.current++}`,
          role: "assistant",
          isError: true,
          content: data.error || `Request failed (HTTP ${res.status}). Please try again.`,
        };
        setMessages((prev) => [...prev, errMessage]);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      console.error("AI error:", err);
      const errMessage: Message = {
        id: `msg-${messageIdRef.current++}`,
        role: "assistant",
        isError: true,
        content: "Network error while contacting the AI assistant. Please check your connection.",
      };
      setMessages((prev) => [...prev, errMessage]);
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
        isLoadingRef.current = false;
        setIsLoading(false);
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const copyToClipboard = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedId(null);
        copyTimerRef.current = null;
      }, 2000);
    } catch {
      setAttachError("Clipboard access is unavailable in this browser.");
    }
  };

  const clearChat = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    isLoadingRef.current = false;
    setIsLoading(false);
    setMessages([]);
  };

  return (
    <div
      className={`max-w-4xl mx-auto ${
        studioMode === "chat"
          ? "h-[calc(100dvh-10.5rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] sm:h-[calc(100dvh-10.75rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] [@media(max-height:480px)]:h-[calc(100dvh-8.25rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] lg:h-[calc(100dvh-7rem)] min-h-[220px] lg:min-h-[360px] flex flex-col"
          : "space-y-4 pb-8"
      }`}
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3 sm:mb-4 [@media(max-height:500px)]:mb-1.5">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
            <Bot className="w-5 h-5 sm:w-6 sm:h-6 text-accent flex-shrink-0" />
            <span className="truncate">AI Study Studio</span>
          </h1>
          <p className="text-text-secondary text-xs sm:text-sm mt-0.5 [@media(max-height:500px)]:hidden">
            Gemini AI grounded in SEU rules • Interactive Smart Quizzes &amp; Note Explanations
          </p>
        </div>
        <div className="flex items-center justify-between sm:justify-end gap-2">
          <div className="inline-flex rounded-xl border border-border bg-bg-card p-1">
            <button
              type="button"
              onClick={() => setStudioMode("chat")}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                studioMode === "chat"
                  ? "bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              AI Chat
            </button>
            <button
              type="button"
              onClick={() => setStudioMode("quiz")}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                studioMode === "quiz"
                  ? "bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              Smart Quizzes
            </button>
          </div>
          {studioMode === "chat" && messages.length > 0 && (
            <button
              onClick={clearChat}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs text-text-muted hover:text-text-secondary hover:bg-bg-card-hover transition-all"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Clear
            </button>
          )}
        </div>
      </div>

      {studioMode === "quiz" ? (
        <SmartQuizPanel
          key={`${initialQuizCode}|${initialQuizTopic}`}
          initialCode={initialQuizCode}
          initialTopic={initialQuizTopic}
        />
      ) : (
        <>
      {/* Chat Area */}
      <div className="flex-1 min-h-0 overflow-y-auto rounded-2xl glass-card p-3 sm:p-4 space-y-4">
        {messages.length === 0 ? (
          <div className="min-h-full py-4 flex flex-col items-center justify-center text-center">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-accent/15 flex items-center justify-center mb-3 sm:mb-4">
              <Sparkles className="w-7 h-7 sm:w-8 sm:h-8 text-accent" />
            </div>
            <h2 className="text-base sm:text-lg font-semibold mb-1">How can I help you study?</h2>
            <p className="text-xs sm:text-sm text-text-secondary max-w-md mb-5 sm:mb-6">
              Ask any academic question, summarize notes, generate flashcards, or create practice quizzes.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 w-full max-w-lg">
              {SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion.label}
                  onClick={() => handleSend(suggestion.prompt)}
                  className="flex items-center gap-3 p-3 rounded-xl border border-border hover:border-border-hover hover:bg-bg-card-hover/50 text-left transition-all group min-w-0"
                >
                  <suggestion.icon className="w-5 h-5 text-text-muted group-hover:text-accent transition-colors flex-shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-text-primary">{suggestion.label}</p>
                    <p className="text-xs text-text-muted line-clamp-1">{suggestion.prompt}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {messages.map((message) => (
              <motion.div
                key={message.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className={`flex gap-2 sm:gap-3 ${
                  message.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                {message.role === "assistant" && (
                  <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-accent/15 flex items-center justify-center flex-shrink-0 mt-1">
                    <Bot className="w-4 h-4 text-accent" />
                  </div>
                )}
                <div
                  className={`max-w-[calc(100%-2.5rem)] sm:max-w-[80%] min-w-0 rounded-2xl p-3 sm:p-4 flex flex-col gap-2 ${
                    message.role === "user"
                      ? "bg-primary/20 border border-primary/20"
                      : message.isError
                        ? "bg-danger/10 border border-danger/30 text-danger"
                        : "bg-bg-card border border-border"
                  }`}
                >
                  {message.attachment && (
                    <div className="max-w-full sm:max-w-xs rounded-xl overflow-hidden border border-border relative">
                      {message.attachment.type.startsWith("image/") ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={message.attachment.base64}
                          alt="Attachment"
                          className="w-full h-auto object-cover"
                        />
                      ) : (
                        <div className="p-3 sm:p-4 bg-bg-dark flex items-center gap-3 min-w-0">
                          <FileText className="w-5 h-5 sm:w-6 sm:h-6 text-accent flex-shrink-0" />
                          <span className="text-xs sm:text-sm truncate">{message.attachment.name}</span>
                        </div>
                      )}
                    </div>
                  )}
                  {message.content && (
                    message.role === "user" ? (
                      <div className="text-sm whitespace-pre-wrap break-words leading-relaxed text-text-primary">
                        {message.content}
                      </div>
                    ) : (
                      <div
                        className={`text-sm break-words overflow-x-auto leading-relaxed max-w-none space-y-2 ${
                          message.isError ? "text-danger" : "text-text-primary"
                        }`}
                      >
                        <ReactMarkdown
                          remarkPlugins={[remarkGfm]}
                          disallowedElements={["img"]}
                          unwrapDisallowed
                          components={{
                            a: ({ href, children }) => (
                              <a href={href} target="_blank" rel="noopener noreferrer" className="text-accent underline break-all">
                                {children}
                              </a>
                            ),
                            h1: ({ children }) => <h1 className="text-base font-bold mt-3 mb-1.5 text-text-primary">{children}</h1>,
                            h2: ({ children }) => <h2 className="text-sm font-bold mt-3 mb-1 text-text-primary">{children}</h2>,
                            h3: ({ children }) => <h3 className="text-sm font-semibold mt-2.5 mb-1 text-text-primary">{children}</h3>,
                            p: ({ children }) => <p className="my-1.5 leading-6">{children}</p>,
                            ul: ({ children }) => <ul className="my-2 list-disc pl-5 space-y-1">{children}</ul>,
                            ol: ({ children }) => <ol className="my-2 list-decimal pl-5 space-y-1">{children}</ol>,
                            li: ({ children }) => <li className="leading-6">{children}</li>,
                            blockquote: ({ children }) => (
                              <blockquote className="my-2 border-l-2 border-accent/60 pl-3 text-text-secondary italic">
                                {children}
                              </blockquote>
                            ),
                            table: ({ children }) => (
                              <div className="my-2.5 overflow-x-auto rounded-lg border border-border">
                                <table className="w-full text-xs text-left border-collapse">{children}</table>
                              </div>
                            ),
                            thead: ({ children }) => <thead className="bg-bg-dark/60 text-text-secondary">{children}</thead>,
                            th: ({ children }) => <th className="px-2.5 py-1.5 font-semibold border-b border-border whitespace-nowrap">{children}</th>,
                            td: ({ children }) => <td className="px-2.5 py-1.5 border-b border-border/50 align-top">{children}</td>,
                            hr: () => <hr className="my-3 border-border" />,
                            code: ({ children }) => <code className="rounded bg-bg-dark px-1 py-0.5 font-mono text-xs">{children}</code>,
                            pre: ({ children }) => <pre className="my-2.5 overflow-x-auto rounded-xl bg-bg-dark p-3">{children}</pre>,
                          }}
                        >
                          {message.content}
                        </ReactMarkdown>
                      </div>
                    )
                  )}
                  {message.role === "assistant" && !message.isError && (
                    <div className="mt-1 sm:mt-2 flex items-center gap-2">
                      <button
                        onClick={() => copyToClipboard(message.content, message.id)}
                        className="flex items-center gap-1 px-2 py-1 rounded-lg text-xs text-text-muted hover:text-text-secondary hover:bg-bg-card-hover transition-all"
                      >
                        {copiedId === message.id ? (
                          <>
                            <Check className="w-3 h-3 text-success" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            Copy
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
                {message.role === "user" && (
                  <div className="hidden sm:flex w-8 h-8 rounded-xl bg-primary/20 items-center justify-center flex-shrink-0 mt-1">
                    <User className="w-4 h-4 text-primary-light dark:text-sky-300" />
                  </div>
                )}
              </motion.div>
            ))}

            {isLoading && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex gap-3"
              >
                <div className="w-8 h-8 rounded-xl bg-accent/15 flex items-center justify-center flex-shrink-0">
                  <Bot className="w-4 h-4 text-accent" />
                </div>
                <div className="bg-bg-card border border-border rounded-2xl p-4">
                  <div className="flex gap-1.5">
                    <div
                      className="w-2 h-2 rounded-full bg-text-muted animate-bounce"
                      style={{ animationDelay: "0ms" }}
                    />
                    <div
                      className="w-2 h-2 rounded-full bg-text-muted animate-bounce"
                      style={{ animationDelay: "150ms" }}
                    />
                    <div
                      className="w-2 h-2 rounded-full bg-text-muted animate-bounce"
                      style={{ animationDelay: "300ms" }}
                    />
                  </div>
                </div>
              </motion.div>
            )}

            <div ref={messagesEndRef} />
          </>
        )}
      </div>

      {/* Input Area */}
      <div className="mt-3 sm:mt-4 glass-card p-2.5 sm:p-3 flex flex-col gap-2">
        {promptParam && !dismissedPromptBanner && messages.length === 0 && input.trim().length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-accent bg-accent/10 border border-accent/25 rounded-lg px-3 py-1.5">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Sparkles className="w-3.5 h-3.5 flex-shrink-0" />
              Course prompt loaded{codeParam ? ` for ${codeParam}` : ""} — edit if needed and press Enter to start.
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleSend()}
                disabled={isLoading}
                className="px-2.5 py-1 rounded-md bg-amber-400 text-slate-950 font-bold hover:opacity-95 transition-opacity"
              >
                Start Now
              </button>
              <button
                type="button"
                onClick={() => setDismissedPromptBanner(true)}
                aria-label="Dismiss prompt notice"
                className="p-1 rounded text-text-muted hover:text-text-primary"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {attachError && (
          <div className="text-xs text-danger bg-danger/10 border border-danger/20 rounded-lg px-3 py-1.5">
            {attachError}
          </div>
        )}

        {attachment && (
          <div className="relative self-start inline-flex items-center gap-2 bg-bg-dark border border-border rounded-lg px-3 py-2 max-w-full sm:max-w-xs">
            {attachment.type.startsWith("image/") ? (
              <ImageIcon className="w-4 h-4 text-accent flex-shrink-0" />
            ) : (
              <FileText className="w-4 h-4 text-accent flex-shrink-0" />
            )}
            <span className="text-xs truncate text-text-primary">{attachment.name}</span>
            <button
              onClick={() => setAttachment(null)}
              aria-label="Remove attachment"
              className="p-1 hover:bg-bg-card-hover rounded-full transition-colors ml-1 text-text-muted hover:text-danger flex-shrink-0"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}

        <div className="flex items-end gap-2 sm:gap-3">
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            className="hidden"
            accept="image/jpeg,image/png,image/webp,image/gif,application/pdf"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            aria-label="Attach image or PDF"
            className="p-2.5 rounded-xl text-text-muted hover:text-text-secondary hover:bg-bg-card-hover transition-all flex-shrink-0"
            title="Attach image or PDF (max 3MB)"
          >
            <Paperclip className="w-5 h-5" />
          </button>
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              e.target.style.height = "auto";
              e.target.style.height = `${Math.min(e.target.scrollHeight, 128)}px`;
            }}
            onKeyDown={handleKeyDown}
            placeholder="Ask anything about your studies..."
            rows={1}
            className="flex-1 min-w-0 resize-none bg-transparent text-sm text-text-primary placeholder:text-text-muted focus:outline-none py-2.5 max-h-32"
            style={{
              height: "auto",
              minHeight: "2.5rem",
            }}
          />
          <button
            onClick={() => handleSend()}
            disabled={(!input.trim() && !attachment) || isLoading}
            aria-label="Send message"
            className="p-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 hover:shadow-lg hover:shadow-amber-500/25 transition-all disabled:opacity-30 disabled:cursor-not-allowed flex-shrink-0"
          >
            <Send className="w-5 h-5" />
          </button>
        </div>
      </div>
        </>
      )}
    </div>
  );
}

export default function AIAssistantPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-4xl mx-auto py-12 text-center text-sm text-text-muted">
          Loading AI Study Studio...
        </div>
      }
    >
      <AIAssistantContent />
    </Suspense>
  );
}
