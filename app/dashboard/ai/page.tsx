"use client";

import { Suspense, useState, useRef, useEffect } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Bot,
  Send,
  Square,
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
  Lock,
  AlertTriangle,
  MessageSquare,
  BrainCircuit,
  ShieldCheck,
} from "lucide-react";
import { usePageOverride, useSiteFeatures } from "@/components/studio/StudioContext";
import { StudioEmptyState, StudioPageHeader } from "@/components/studio/StudioUI";
const SmartQuizPanel = dynamic(
  () => import("./_components/SmartQuizPanel").then((m) => m.SmartQuizPanel),
  {
    loading: () => (
      <div className="studio-card p-5 space-y-4 animate-pulse">
        <div className="grid grid-cols-2 md:grid-cols-12 gap-3">
          <div className="col-span-2 md:col-span-3 h-9 rounded-xl bg-bg-input" />
          <div className="col-span-2 md:col-span-5 h-9 rounded-xl bg-bg-input" />
          <div className="col-span-1 md:col-span-2 h-9 rounded-xl bg-bg-input" />
          <div className="col-span-1 md:col-span-2 h-9 rounded-xl bg-bg-input" />
        </div>
        <div className="h-10 rounded-xl bg-bg-input" />
      </div>
    ),
  }
);

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  isError?: boolean;
  attachment?: { base64?: string; type: string; name: string };
}

const SUGGESTIONS = [
  {
    icon: FileText,
    label: "My Schedule & CGPA",
    prompt: "Show my upcoming classes, exam schedule with seat numbers, pending assignments, and current CGPA.",
  },
  {
    icon: BookOpen,
    label: "Live Bus & Blood Donors",
    prompt: "Check live SEU shuttle bus locations right now and tell me which O+ blood donors are available.",
  },
  {
    icon: HelpCircle,
    label: "Past Papers & Resources",
    prompt: "Find approved CSE past question papers, shared notes, and latest SEU notices.",
  },
  {
    icon: Zap,
    label: "Summarize & Study",
    prompt: "Summarize the key concepts from my uploaded notes or explain polymorphism in OOP with examples.",
  },
];

const QUICK_STARTER_PILLS = [
  {
    label: "Campus To-Let & Mart",
    prompt: "Show available To-Let seats near campus and books listed in Campus Mart.",
  },
  {
    label: "Today's Prayer & Notices",
    prompt: "What are today's prayer times at SEU campus and the latest official notices?",
  },
  {
    label: "SEU Grading & Waivers",
    prompt: "Explain Southeast University grading scale, 75% attendance, probation rules, and tuition waivers.",
  },
  {
    label: "Quiz Me (DBMS)",
    prompt: "Generate 5 MCQ questions on Database Normalization (1NF, 2NF, 3NF).",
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

  result.reverse();
  while (result.length > 1 && result[0].role !== "user") {
    result.shift();
  }
  return result;
}

function AIAssistantContent() {
  const searchParams = useSearchParams();
  const page = usePageOverride("/dashboard/ai");
  const features = useSiteFeatures();
  const isReadOnly = page.isReadOnlyForUser;
  const isAiPaused = !page.isAdmin && features.aiChat === false;
  const isInteractionBlocked = isReadOnly || isAiPaused;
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
    if (isInteractionBlocked) {
      e.target.value = "";
      return;
    }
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
    if (isInteractionBlocked || isLoadingRef.current) return;
    const rawMessageText = text ?? input.trim();
    const messageText = rawMessageText.slice(0, MAX_CHAT_MESSAGE_CHARS);
    // Preserve an attached note/slide even when clicking a suggestion card like "Summarize Notes"
    const activeAttachment = attachment;
    if (!messageText && !activeAttachment) return;

    setAttachError("");
    setDismissedPromptBanner(true);

    // Keep base64 payload only for the outbound request; avoid retaining multi-MB PDFs in React state.
    const payloadFileBase64 = activeAttachment?.base64;
    const storedAttachment = activeAttachment
      ? {
          type: activeAttachment.type,
          name: activeAttachment.name,
          ...(activeAttachment.type.startsWith("image/")
            ? { base64: activeAttachment.base64 }
            : {}),
        }
      : undefined;

    const userMessage: Message = {
      id: `msg-${messageIdRef.current++}`,
      role: "user",
      content: messageText,
      attachment: storedAttachment,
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
          source: "studio",
          fileBase64: payloadFileBase64,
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
      const isCoarse =
        typeof window !== "undefined" &&
        window.matchMedia?.("(pointer: coarse)").matches;
      if (!isCoarse) {
        e.preventDefault();
        handleSend();
      }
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

  const handleStop = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    isLoadingRef.current = false;
    setIsLoading(false);
  };

  const clearChat = () => {
    handleStop();
    setMessages([]);
  };

  const canSend =
    (Boolean(input.trim()) || Boolean(attachment)) && !isLoading && !isInteractionBlocked;

  return (
    <div
      className={`max-w-5xl mx-auto ${
        studioMode === "chat"
          ? "h-[calc(100dvh-10.5rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] sm:h-[calc(100dvh-10.75rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] [@media(max-height:480px)]:h-[calc(100dvh-8.25rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] lg:h-[calc(100dvh-6.5rem)] min-h-[260px] lg:min-h-[420px] flex flex-col gap-3"
          : "space-y-4 pb-8"
      }`}
    >
      {/* Unified Studio Header */}
      <StudioPageHeader
        routePath="/dashboard/ai"
        icon={<Bot className="w-5 h-5" />}
        iconAccent="from-violet-400 to-purple-500"
        title="AI Study Studio"
        subtitle="Read-only campus & personal AI · Routine, exams, CGPA, buses, resources & study help"
        statusPill={
          <span className="studio-pill text-[10px]">
            <ShieldCheck className="w-3 h-3 text-violet-500 dark:text-violet-400" />
            Read-Only · Private
          </span>
        }
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex rounded-xl border border-border/80 bg-bg-input p-1">
              <button
                type="button"
                onClick={() => setStudioMode("chat")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors duration-150 ${
                  studioMode === "chat"
                    ? "bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 shadow-xs"
                    : "text-text-secondary hover:text-text-primary"
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                AI Tutor Chat
              </button>
              <button
                type="button"
                onClick={() => setStudioMode("quiz")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors duration-150 ${
                  studioMode === "quiz"
                    ? "bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 shadow-xs"
                    : "text-text-secondary hover:text-text-primary"
                }`}
              >
                <BrainCircuit className="w-3.5 h-3.5" />
                Smart Quiz
              </button>
            </div>
            {studioMode === "chat" && messages.length > 0 && (
              <button
                type="button"
                onClick={clearChat}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border/80 bg-bg-card text-xs font-semibold text-text-secondary hover:text-text-primary hover:border-border-hover transition-colors duration-150"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Clear Chat
              </button>
            )}
          </div>
        }
      />

      {studioMode === "quiz" ? (
        isAiPaused ? (
          <StudioEmptyState
            icon={<AlertTriangle className="w-6 h-6" />}
            iconAccent="from-amber-400 to-amber-500"
            title="AI Study Studio is Temporarily Paused"
            description="Campus Admin has temporarily paused AI Tutor Chat and Smart Quiz generation. Please check back shortly."
            action={
              <button
                type="button"
                onClick={() => setStudioMode("chat")}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-primary transition-colors duration-150"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Back to AI Tutor Chat
              </button>
            }
          />
        ) : isReadOnly ? (
          <StudioEmptyState
            icon={<Lock className="w-6 h-6" />}
            iconAccent="from-violet-400 to-purple-500"
            title="Smart Quiz is in Read-Only Mode"
            description="Campus Admin has temporarily paused AI quiz generation. Switch back to AI Tutor Chat or check back shortly."
            action={
              <button
                type="button"
                onClick={() => setStudioMode("chat")}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-primary transition-colors duration-150"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Back to AI Tutor Chat
              </button>
            }
          />
        ) : (
          <SmartQuizPanel
            key={`${initialQuizCode}|${initialQuizTopic}`}
            initialCode={initialQuizCode}
            initialTopic={initialQuizTopic}
          />
        )
      ) : (
        /* Unified UniChat-style Messenger Shell */
        <div className="flex-1 min-h-0 flex flex-col studio-card overflow-hidden">
          {isAiPaused && (
            <div
              role="status"
              className="px-4 py-2.5 border-b border-amber-500/30 bg-amber-500/10 text-xs text-amber-700 dark:text-amber-300 flex items-center gap-2 flex-shrink-0"
            >
              <AlertTriangle className="w-4 h-4 flex-shrink-0 text-amber-500" />
              <span className="font-medium">
                AI Study Studio is temporarily paused by Campus Admin. Chat and uploads are disabled until service resumes.
              </span>
            </div>
          )}
          {/* Chat Stage */}
          <div className="flex-1 min-h-0 overflow-y-auto bg-bg-sidebar/50 px-3 py-4 sm:px-5 sm:py-5 space-y-3.5">
            {messages.length === 0 ? (
              <div className="min-h-full py-4 flex flex-col items-center justify-center text-center">
                <div className="w-14 h-14 rounded-3xl bg-gradient-to-br from-violet-400 to-purple-500 text-slate-950 flex items-center justify-center mb-3.5 shadow-sm">
                  <Sparkles className="w-7 h-7" />
                </div>
                <h2 className="text-base sm:text-lg font-bold tracking-tight text-text-primary">
                  How can I help you study today?
                </h2>
                <p className="text-xs sm:text-sm text-text-muted max-w-md mt-1 mb-5 leading-relaxed">
                  Ask academic questions, upload lecture slides or PDFs, generate flashcards, or prep for SEU midterms and finals.
                </p>

                {/* Suggestion Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-xl">
                  {SUGGESTIONS.map((suggestion) => (
                    <button
                      key={suggestion.label}
                      type="button"
                      disabled={isInteractionBlocked || isLoading}
                      onClick={() => handleSend(suggestion.prompt)}
                      className="flex items-start gap-3 p-3.5 rounded-2xl bg-bg-card border border-border/80 hover:border-border-hover text-left transition-colors duration-150 group min-w-0 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <div className="w-9 h-9 rounded-xl bg-violet-500/12 text-violet-600 dark:text-violet-400 flex items-center justify-center flex-shrink-0">
                        <suggestion.icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs sm:text-sm font-semibold text-text-primary group-hover:text-accent transition-colors duration-150">
                          {suggestion.label}
                        </p>
                        <p className="text-xs text-text-muted line-clamp-1 mt-0.5">
                          {suggestion.prompt}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>

                {/* Quick Prompt Starter Pills */}
                <div className="flex flex-wrap items-center justify-center gap-1.5 mt-4 max-w-xl">
                  {QUICK_STARTER_PILLS.map((pill) => (
                    <button
                      key={pill.label}
                      type="button"
                      disabled={isInteractionBlocked || isLoading}
                      onClick={() => handleSend(pill.prompt)}
                      className="studio-pill hover:border-border-hover hover:text-text-primary transition-colors duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <Sparkles className="w-3 h-3 text-accent" />
                      {pill.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {messages.map((message) => (
                  <motion.div
                    key={message.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
                    className={`flex items-end gap-2 ${
                      message.role === "user" ? "justify-end" : "justify-start"
                    }`}
                  >
                    {message.role === "assistant" && (
                      <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-gradient-to-br from-violet-400 to-purple-500 text-slate-950 flex items-center justify-center flex-shrink-0 shadow-xs">
                        <Bot className="w-4 h-4" />
                      </div>
                    )}
                    <div
                      className={`max-w-[calc(100%-2.5rem)] sm:max-w-[78%] min-w-0 px-3.5 py-2.5 sm:px-4 sm:py-3 flex flex-col gap-2 border shadow-xs ${
                        message.role === "user"
                          ? "rounded-2xl rounded-br-sm bg-primary text-white border-primary/80 dark:bg-primary/90"
                          : message.isError
                            ? "rounded-2xl rounded-bl-sm bg-danger/10 border-danger/30 text-danger"
                            : "rounded-2xl rounded-bl-sm bg-bg-card border-border/80 text-text-primary"
                      }`}
                    >
                      {message.attachment && (
                        <div
                          className={`max-w-full sm:max-w-xs rounded-xl overflow-hidden border relative ${
                            message.role === "user" ? "border-white/20" : "border-border/80"
                          }`}
                        >
                          {message.attachment.type.startsWith("image/") && message.attachment.base64 ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={message.attachment.base64}
                              alt="Attachment"
                              className="w-full h-auto object-cover"
                            />
                          ) : (
                            <div
                              className={`p-3 flex items-center gap-2.5 min-w-0 ${
                                message.role === "user" ? "bg-slate-950/35 text-white" : "bg-bg-input text-text-primary"
                              }`}
                            >
                              <FileText className="w-5 h-5 text-amber-300 flex-shrink-0" />
                              <span className="text-xs font-medium truncate">{message.attachment.name}</span>
                            </div>
                          )}
                        </div>
                      )}
                      {message.content &&
                        (message.role === "user" ? (
                          <div className="text-[14px] whitespace-pre-wrap break-words leading-relaxed text-white">
                            {message.content}
                          </div>
                        ) : (
                          <div
                            className={`text-[14px] break-words overflow-x-auto leading-relaxed max-w-none space-y-2 ${
                              message.isError ? "text-danger" : "text-text-primary"
                            }`}
                          >
                            <ReactMarkdown
                              remarkPlugins={[remarkGfm]}
                              disallowedElements={["img"]}
                              unwrapDisallowed
                              components={{
                                a: ({ href, children }) => {
                                  const isSafeInternal = (() => {
                                    if (
                                      typeof href !== "string" ||
                                      !href.startsWith("/") ||
                                      href.startsWith("//") ||
                                      /[\u0000-\u0020\\]/.test(href)
                                    ) {
                                      return false;
                                    }
                                    try {
                                      return (
                                        new URL(href, "https://seu.local").origin ===
                                        "https://seu.local"
                                      );
                                    } catch {
                                      return false;
                                    }
                                  })();
                                  if (isSafeInternal && href) {
                                    // Safe internal app citation
                                    return (
                                      <Link
                                        href={href}
                                        className="text-accent underline underline-offset-2 hover:opacity-85 transition-opacity duration-150 break-words"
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
                                  if (!parsedExternal) {
                                    return (
                                      <span className="text-text-secondary break-all">
                                        {children}
                                      </span>
                                    );
                                  }
                                  const isSeuDomain =
                                    parsedExternal.hostname === "seu.edu.bd" ||
                                    parsedExternal.hostname.endsWith(".seu.edu.bd");
                                  return (
                                    <a
                                      href={parsedExternal.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      title={parsedExternal.hostname}
                                      className="text-accent underline underline-offset-2 break-all"
                                    >
                                      {children}
                                      {!isSeuDomain && (
                                        <span className="ml-1 text-[10px] font-mono text-text-muted no-underline inline-block">
                                          ({parsedExternal.hostname})
                                        </span>
                                      )}
                                    </a>
                                  );
                                },
                                h1: ({ children }) => (
                                  <h1 className="text-base font-bold mt-3 mb-1.5 text-text-primary">{children}</h1>
                                ),
                                h2: ({ children }) => (
                                  <h2 className="text-sm font-bold mt-3 mb-1 text-text-primary">{children}</h2>
                                ),
                                h3: ({ children }) => (
                                  <h3 className="text-sm font-semibold mt-2.5 mb-1 text-text-primary">{children}</h3>
                                ),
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
                                  <div className="my-2.5 overflow-x-auto rounded-xl border border-border/80">
                                    <table className="w-full text-xs text-left border-collapse">{children}</table>
                                  </div>
                                ),
                                thead: ({ children }) => (
                                  <thead className="bg-bg-input text-text-secondary">{children}</thead>
                                ),
                                th: ({ children }) => (
                                  <th className="px-2.5 py-1.5 font-semibold border-b border-border/80 whitespace-nowrap">
                                    {children}
                                  </th>
                                ),
                                td: ({ children }) => (
                                  <td className="px-2.5 py-1.5 border-b border-border/50 align-top">{children}</td>
                                ),
                                hr: () => <hr className="my-3 border-border/80" />,
                                code: ({ children }) => (
                                  <code className="rounded-md bg-bg-input border border-border/60 px-1.5 py-0.5 font-mono text-xs text-accent">
                                    {children}
                                  </code>
                                ),
                                pre: ({ children }) => (
                                  <pre className="my-2.5 overflow-x-auto rounded-xl bg-bg-input border border-border/80 p-3 font-mono text-xs [&_code]:border-0 [&_code]:bg-transparent [&_code]:p-0 [&_code]:text-text-primary">
                                    {children}
                                  </pre>
                                ),
                              }}
                            >
                              {message.content}
                            </ReactMarkdown>
                          </div>
                        ))}
                      {message.role === "assistant" && !message.isError && (
                        <div className="pt-1.5 border-t border-border/60 flex items-center justify-between gap-2">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                            AI Tutor
                          </span>
                          <button
                            type="button"
                            onClick={() => copyToClipboard(message.content, message.id)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-medium text-text-muted hover:text-text-primary hover:bg-bg-input transition-colors duration-150"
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
                      <div className="hidden sm:flex w-8 h-8 rounded-full bg-bg-card border border-border/80 items-center justify-center flex-shrink-0">
                        <User className="w-4 h-4 text-text-secondary" />
                      </div>
                    )}
                  </motion.div>
                ))}

                {isLoading && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
                    className="flex items-end gap-2"
                  >
                    <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-gradient-to-br from-violet-400 to-purple-500 text-slate-950 flex items-center justify-center flex-shrink-0 shadow-xs">
                      <Bot className="w-4 h-4" />
                    </div>
                    <div className="bg-bg-card border border-border/80 rounded-2xl rounded-bl-sm px-4 py-3 shadow-xs">
                      <div className="flex items-center gap-1.5">
                        <div
                          className="w-2 h-2 rounded-full bg-violet-400 animate-bounce"
                          style={{ animationDelay: "0ms" }}
                        />
                        <div
                          className="w-2 h-2 rounded-full bg-violet-400 animate-bounce"
                          style={{ animationDelay: "150ms" }}
                        />
                        <div
                          className="w-2 h-2 rounded-full bg-violet-400 animate-bounce"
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

          {/* Bottom Composer matching UniChat */}
          {isReadOnly && !isAiPaused ? (
            <div className="border-t border-border/80 bg-bg-sidebar/75 backdrop-blur-md px-4 py-3 flex items-center justify-center gap-2 text-xs text-text-muted flex-shrink-0">
              <Lock className="w-3.5 h-3.5 text-amber-500 flex-shrink-0" />
              <span>AI Tutor Chat is currently set to read-only by Campus Admin.</span>
            </div>
          ) : (
            <div className="border-t border-border/80 bg-bg-sidebar/75 backdrop-blur-md flex-shrink-0">
              {!isInteractionBlocked && promptParam && !dismissedPromptBanner && messages.length === 0 && input.trim().length > 0 && (
                <div className="px-3.5 py-2 border-b border-border/60 bg-accent/10 flex flex-wrap items-center justify-between gap-2 text-xs text-accent">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <Sparkles className="w-3.5 h-3.5 flex-shrink-0" />
                    Course prompt loaded{codeParam ? ` for ${codeParam}` : ""} — edit if needed and press Enter to start.
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleSend()}
                      disabled={isLoading}
                      className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 font-semibold hover:opacity-95 transition-opacity duration-150"
                    >
                      Start Now
                    </button>
                    <button
                      type="button"
                      onClick={() => setDismissedPromptBanner(true)}
                      aria-label="Dismiss prompt notice"
                      className="p-1 rounded-lg text-text-muted hover:text-text-primary transition-colors duration-150"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {attachError && (
                <div className="px-3.5 py-2 border-b border-danger/20 bg-danger/10 text-xs text-danger flex items-center justify-between gap-2">
                  <span>{attachError}</span>
                  <button
                    type="button"
                    onClick={() => setAttachError("")}
                    aria-label="Dismiss attachment error"
                    className="p-0.5 rounded hover:bg-danger/15 transition-colors duration-150"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {attachment && (
                <div className="px-3.5 pt-2.5 flex items-center">
                  <div className="inline-flex items-center gap-2 bg-bg-card border border-border/80 rounded-xl px-3 py-1.5 max-w-full sm:max-w-xs">
                    {attachment.type.startsWith("image/") ? (
                      <ImageIcon className="w-4 h-4 text-accent flex-shrink-0" />
                    ) : (
                      <FileText className="w-4 h-4 text-accent flex-shrink-0" />
                    )}
                    <span className="text-xs font-medium truncate text-text-primary">
                      {attachment.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => setAttachment(null)}
                      aria-label="Remove attachment"
                      className="p-0.5 rounded-full text-text-muted hover:text-danger transition-colors duration-150 flex-shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              <div className="px-2.5 sm:px-4 py-2.5 flex items-end gap-2">
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileChange}
                  disabled={isInteractionBlocked}
                  className="hidden"
                  accept="image/jpeg,image/png,image/webp,image/gif,application/pdf"
                />
                <button
                  type="button"
                  disabled={isInteractionBlocked}
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Attach image or PDF"
                  className="w-10 h-10 rounded-full flex items-center justify-center text-text-muted hover:text-accent hover:bg-bg-card transition-colors duration-150 flex-shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
                  title="Attach image or PDF (max 3MB)"
                >
                  <Paperclip className="w-5 h-5" />
                </button>

                <div className="flex-1 min-w-0 relative bg-bg-card border border-border/80 focus-within:border-accent rounded-2xl transition-colors duration-150">
                  <textarea
                    ref={inputRef}
                    value={input}
                    disabled={isInteractionBlocked}
                    maxLength={MAX_CHAT_MESSAGE_CHARS}
                    enterKeyHint="send"
                    onChange={(e) => {
                      setInput(e.target.value);
                      e.target.style.height = "auto";
                      e.target.style.height = `${Math.min(e.target.scrollHeight, 128)}px`;
                    }}
                    onKeyDown={handleKeyDown}
                    placeholder={
                      isAiPaused
                        ? "AI Study Studio is temporarily paused by Campus Admin."
                        : "Ask about your classes, CGPA, live buses, blood donors, notes, or upload slides..."
                    }
                    rows={1}
                    className="w-full min-w-0 resize-none bg-transparent px-3.5 py-2.5 pr-12 text-base sm:text-sm text-text-primary placeholder:text-text-muted focus:outline-none max-h-32 leading-snug disabled:opacity-50 disabled:cursor-not-allowed"
                    style={{
                      height: "auto",
                      minHeight: "2.5rem",
                    }}
                  />
                  {input.length > MAX_CHAT_MESSAGE_CHARS - 600 && (
                    <span
                      className={`absolute right-3 bottom-2 text-[10px] font-mono tabular-nums ${
                        input.length >= MAX_CHAT_MESSAGE_CHARS - 100
                          ? "text-danger font-bold"
                          : "text-text-muted"
                      }`}
                    >
                      {MAX_CHAT_MESSAGE_CHARS - input.length}
                    </span>
                  )}
                </div>

                {isLoading ? (
                  <button
                    type="button"
                    onClick={handleStop}
                    aria-label="Stop generating"
                    title="Stop generating"
                    className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 bg-danger text-white shadow-sm hover:opacity-90 transition-opacity duration-150"
                  >
                    <Square className="w-4 h-4 fill-current" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleSend()}
                    disabled={!canSend}
                    aria-label="Send message"
                    className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 transition-colors duration-150 ${
                      canSend
                        ? "bg-gradient-to-br from-amber-400 to-amber-500 text-slate-950 shadow-sm hover:opacity-95"
                        : "bg-bg-card border border-border/80 text-text-muted opacity-50 cursor-not-allowed"
                    }`}
                  >
                    <Send className="w-4 h-4 translate-x-[0.5px]" />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function AIAssistantPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-5xl mx-auto py-12 text-center text-sm text-text-muted">
          Loading AI Study Studio...
        </div>
      }
    >
      <AIAssistantContent />
    </Suspense>
  );
}
