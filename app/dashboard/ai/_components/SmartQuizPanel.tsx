"use client";

import { useState, useEffect, useRef } from "react";
import {
  Sparkles,
  CheckCircle2,
  XCircle,
  Loader2,
  Paperclip,
  X,
  Trophy,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";
import { usePageOverride } from "@/components/studio/StudioContext";
import { getQuizHistory, saveQuizAttempt, type QuizHistoryItem } from "../actions";

interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

const ALLOWED_QUIZ_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
]);

const QUIZ_EXT_TO_MIME: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".pdf": "application/pdf",
};

function resolveQuizAttachmentMime(file: File): string | null {
  if (file.type && ALLOWED_QUIZ_MIMES.has(file.type)) return file.type;
  const dotIdx = file.name.lastIndexOf(".");
  if (dotIdx >= 0) {
    return QUIZ_EXT_TO_MIME[file.name.slice(dotIdx).toLowerCase()] ?? null;
  }
  return null;
}

const QUICK_TOPICS = [
  { code: "CSE261", topic: "Binary Search Trees & Tree Traversals" },
  { code: "CSE383", topic: "Database Normalization (1NF, 2NF, 3NF, BCNF)" },
  { code: "CSE281", topic: "Java OOP: Polymorphism & Interfaces" },
  { code: "CSE361", topic: "Operating Systems: CPU Scheduling & Deadlocks" },
];

export function SmartQuizPanel({
  initialCode = "",
  initialTopic = "",
}: {
  initialCode?: string;
  initialTopic?: string;
}) {
  const page = usePageOverride("/dashboard/ai");
  const isReadOnly = page.isReadOnlyForUser;

  const [courseCode, setCourseCode] = useState(initialCode);
  const [topic, setTopic] = useState(initialTopic);
  const [difficulty, setDifficulty] = useState<"easy" | "medium" | "hard">("medium");
  const [questionCount, setQuestionCount] = useState(5);
  const [fileAttachment, setFileAttachment] = useState<{ base64: string; name: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [savedOk, setSavedOk] = useState<boolean | null>(null);

  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [activeQuizMeta, setActiveQuizMeta] = useState<{ courseCode: string; topic: string } | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [isPracticeRetry, setIsPracticeRetry] = useState(false);
  const [history, setHistory] = useState<QuizHistoryItem[]>([]);
  const [historyError, setHistoryError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const submittingRef = useRef(false);
  const savedCurrentQuizRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    getQuizHistory()
      .then((res) => {
        if (cancelled) return;
        setHistory(res.data);
        setHistoryError(res.error || "");
      })
      .catch(() => {
        if (!cancelled) {
          setHistoryError("Could not load your saved quiz history right now.");
        }
      });
    return () => {
      cancelled = true;
      abortRef.current?.abort();
    };
  }, []);

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const resolvedMime = resolveQuizAttachmentMime(file);
    if (!resolvedMime) {
      setError("Allowed attachment types: JPEG, PNG, WebP, GIF, or PDF.");
      e.target.value = "";
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setError("Attachment must be under 3MB.");
      e.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        const normalized = reader.result.startsWith("data:application/octet-stream;")
          ? reader.result.replace("data:application/octet-stream;", `data:${resolvedMime};`)
          : reader.result.startsWith("data:;base64,")
            ? reader.result.replace("data:;base64,", `data:${resolvedMime};base64,`)
            : reader.result;
        setFileAttachment({ base64: normalized, name: file.name });
        setError("");
      }
    };
    reader.onerror = () => {
      setError("Could not read the selected file. Please try another file.");
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const generateQuiz = async (overrideTopic?: string, overrideCode?: string) => {
    if (loading || isReadOnly) return;
    const activeTopic = (overrideTopic ?? topic).trim();
    const activeCode = (overrideCode ?? courseCode).trim();
    if (!activeTopic) {
      setError("Enter a topic or pick a preset course topic.");
      return;
    }
    if (overrideTopic) setTopic(activeTopic);
    if (overrideCode) setCourseCode(activeCode);

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setError("");
    setQuestions([]);
    setAnswers({});
    setSubmitted(false);
    setSavedOk(null);
    setIsPracticeRetry(false);
    savedCurrentQuizRef.current = false;

    try {
      const res = await fetch("/api/ai/quiz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          topic: activeTopic,
          courseCode: activeCode || undefined,
          difficulty,
          questionCount,
          fileBase64: fileAttachment?.base64,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (controller.signal.aborted) return;
      if (!res.ok) {
        const msg = data.error || "Failed to generate quiz.";
        setError(msg);
        toast.error(msg);
      } else if (Array.isArray(data.questions)) {
        setQuestions(data.questions);
        setActiveQuizMeta({
          courseCode: activeCode.slice(0, 40),
          topic: activeTopic.slice(0, 200),
        });
        toast.success(`Generated ${data.questions.length} MCQs!`);
      }
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") {
        setError("Network error generating quiz.");
        toast.error("Network error generating quiz.");
      }
    } finally {
      abortRef.current = null;
      setLoading(false);
    }
  };

  const handleSubmitAnswers = async () => {
    if (submitted || submittingRef.current || questions.length === 0 || isReadOnly) return;

    const computedScore = questions.reduce(
      (sum, q, idx) => sum + (answers[idx] === q.correctIndex ? 1 : 0),
      0
    );

    // Prevent farming duplicate DB attempts by retrying an already-revealed quiz.
    if (savedCurrentQuizRef.current) {
      setSubmitted(true);
      setIsPracticeRetry(true);
      setSavedOk(null);
      toast.info(`Practice retry graded: ${computedScore}/${questions.length} (not logged again).`);
      return;
    }

    submittingRef.current = true;
    savedCurrentQuizRef.current = true;
    setSubmitting(true);
    setSubmitted(true);
    setIsPracticeRetry(false);
    const quizCode = activeQuizMeta?.courseCode || courseCode.trim() || undefined;
    const quizTopic = activeQuizMeta?.topic || topic.trim() || "General Study Quiz";
    try {
      const saved = await saveQuizAttempt({
        courseCode: quizCode,
        topic: quizTopic,
        score: computedScore,
        totalQuestions: questions.length,
      });
      if (saved.success && saved.data) {
        setSavedOk(true);
        setHistoryError("");
        setHistory((prev) => [saved.data!, ...prev].slice(0, 20));
        toast.success(`Quiz graded: ${computedScore}/${questions.length} saved to history!`);
      } else {
        setSavedOk(false);
        toast.error(saved.error || "Graded locally, but could not save attempt.");
      }
    } catch {
      setSavedOk(false);
      toast.error("Graded locally, but could not sync attempt due to a network error.");
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const score = questions.reduce(
    (sum, q, idx) => sum + (answers[idx] === q.correctIndex ? 1 : 0),
    0
  );
  const allAnswered =
    questions.length > 0 && questions.every((_, idx) => typeof answers[idx] === "number");

  return (
    <div className="space-y-5">
      {/* Generator Card */}
      <div className="studio-card p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-2 md:grid-cols-12 gap-2.5 sm:gap-3">
          <input
            type="text"
            value={courseCode}
            disabled={isReadOnly}
            onChange={(e) => setCourseCode(e.target.value)}
            maxLength={40}
            placeholder="Course (CSE261)"
            className="studio-input col-span-2 md:col-span-3 min-w-0 px-3 py-2 text-base sm:text-xs font-mono uppercase disabled:opacity-50"
          />
          <input
            type="text"
            value={topic}
            disabled={isReadOnly}
            onChange={(e) => setTopic(e.target.value)}
            maxLength={200}
            placeholder="Topic or Week (e.g. Week 4 — Graph BFS & DFS)"
            className="studio-input col-span-2 md:col-span-5 min-w-0 px-3 py-2 text-base sm:text-xs disabled:opacity-50"
          />
          <select
            value={difficulty}
            disabled={isReadOnly}
            onChange={(e) => setDifficulty(e.target.value as "easy" | "medium" | "hard")}
            aria-label="Quiz difficulty"
            className="studio-input col-span-1 md:col-span-2 min-w-0 px-2.5 py-2 text-base sm:text-xs disabled:opacity-50"
          >
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </select>
          <select
            value={questionCount}
            disabled={isReadOnly}
            onChange={(e) => setQuestionCount(Number(e.target.value))}
            aria-label="Number of questions"
            className="studio-input col-span-1 md:col-span-2 min-w-0 px-2.5 py-2 text-base sm:text-xs font-mono tabular-nums disabled:opacity-50"
          >
            <option value={5}>5 MCQs</option>
            <option value={8}>8 MCQs</option>
            <option value={10}>10 MCQs</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif,application/pdf"
              onChange={handleFile}
              disabled={isReadOnly}
              className="hidden"
            />
            <button
              type="button"
              disabled={isReadOnly}
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border/80 bg-bg-card text-xs font-semibold text-text-secondary hover:text-text-primary hover:border-border-hover transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Paperclip className="w-3.5 h-3.5 flex-shrink-0 text-accent" /> Attach Lecture Slide / PDF
            </button>
            {fileAttachment && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-accent/12 border border-accent/25 text-accent text-xs font-medium max-w-full min-w-0">
                <span className="truncate max-w-[180px] sm:max-w-[260px]">
                  {fileAttachment.name}
                </span>
                <button
                  type="button"
                  onClick={() => setFileAttachment(null)}
                  aria-label="Remove attachment"
                  className="flex-shrink-0 p-0.5 hover:opacity-80"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={loading || isReadOnly}
            onClick={() => generateQuiz()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold shadow-xs hover:opacity-95 transition-opacity duration-150 disabled:opacity-45 disabled:cursor-not-allowed"
          >
            {loading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            {loading ? "Generating Quiz..." : "Generate Smart Quiz"}
          </button>
        </div>

        {/* Quick Topic Chips */}
        <div className="pt-2 border-t border-border/60 flex flex-wrap gap-1.5">
          {QUICK_TOPICS.map((item) => (
            <button
              key={item.topic}
              type="button"
              disabled={loading || isReadOnly}
              onClick={() => generateQuiz(item.topic, item.code)}
              className="text-left text-[11px] px-2.5 py-1.5 rounded-xl border border-border/80 bg-bg-sidebar/50 text-text-secondary hover:border-accent/50 hover:text-text-primary transition-colors duration-150 disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <strong className="font-mono text-accent">{item.code}</strong>
              <span className="mx-1 text-text-muted">·</span>
              {item.topic}
            </button>
          ))}
        </div>

        {error && (
          <p
            role="alert"
            className="text-xs text-danger px-3 py-2 rounded-xl bg-danger/10 border border-danger/25"
          >
            {error}
          </p>
        )}
      </div>

      {/* Active Quiz */}
      {questions.length > 0 && (
        <div className="space-y-4">
          {submitted && (
            <div className="studio-card p-4 sm:p-5 border-accent/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-500 text-slate-950 flex items-center justify-center flex-shrink-0 shadow-sm">
                  <Trophy className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-base font-bold text-text-primary font-mono tabular-nums">
                    Score: {score} / {questions.length} (
                    {Math.round((score / questions.length) * 100)}%)
                  </p>
                  <p className="text-xs text-text-secondary mt-0.5">
                    {isPracticeRetry
                      ? "Practice retry graded locally — generate a new quiz to log a fresh attempt in history."
                      : submitting || savedOk === null
                        ? "Saving attempt to your quiz progress history..."
                        : savedOk === false
                          ? "Score calculated locally (could not sync to history)."
                          : "Attempt saved to your quiz progress history below."}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setAnswers({});
                  setSubmitted(false);
                  setSavedOk(null);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-bg-card border border-border/80 text-xs font-semibold text-text-primary hover:border-border-hover transition-colors duration-150 self-start sm:self-auto disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Retry Quiz
              </button>
            </div>
          )}

          {questions.map((q, qIdx) => {
            const picked = answers[qIdx];
            return (
              <div key={qIdx} className="studio-card p-4 sm:p-5 space-y-3">
                <p className="text-sm font-semibold text-text-primary break-words leading-snug">
                  <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-md bg-accent/12 border border-accent/25 text-accent font-mono tabular-nums text-xs font-bold mr-2">
                    Q{qIdx + 1}
                  </span>
                  {q.question}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {q.options.map((opt, optIdx) => {
                    const isPicked = picked === optIdx;
                    const isCorrect = optIdx === q.correctIndex;
                    let cls =
                      "border-border/80 bg-bg-sidebar/50 text-text-secondary hover:border-border-hover hover:text-text-primary";
                    if (submitted) {
                      if (isCorrect) {
                        cls =
                          "border-success/60 bg-success/12 text-success font-semibold ring-1 ring-success/20";
                      } else if (isPicked && !isCorrect) {
                        cls = "border-danger/60 bg-danger/12 text-danger";
                      }
                    } else if (isPicked) {
                      cls =
                        "border-accent/60 bg-accent/12 text-text-primary font-semibold ring-1 ring-accent/25";
                    }

                    return (
                      <button
                        key={optIdx}
                        type="button"
                        disabled={submitted}
                        onClick={() => setAnswers((prev) => ({ ...prev, [qIdx]: optIdx }))}
                        className={`text-left px-3.5 py-2.5 rounded-xl border text-xs transition-colors duration-150 flex items-center justify-between gap-2 min-w-0 ${cls}`}
                      >
                        <span className="min-w-0 break-words">
                          <strong className="font-mono mr-1.5">
                            {String.fromCharCode(65 + optIdx)}.
                          </strong>
                          {opt}
                        </span>
                        {submitted && isCorrect && (
                          <CheckCircle2 className="w-4 h-4 text-success flex-shrink-0" />
                        )}
                        {submitted && isPicked && !isCorrect && (
                          <XCircle className="w-4 h-4 text-danger flex-shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
                {submitted && (
                  <p className="text-xs text-text-secondary bg-bg-sidebar/60 p-3 rounded-xl border border-border/80 leading-relaxed">
                    <strong className="text-accent">Explanation:</strong> {q.explanation}
                  </p>
                )}
              </div>
            );
          })}

          {!submitted && (
            <div className="flex justify-end">
              <button
                type="button"
                disabled={!allAnswered || submitting || isReadOnly}
                onClick={handleSubmitAnswers}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold font-mono tabular-nums shadow-xs hover:opacity-95 transition-opacity duration-150 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {submitting
                  ? "Grading..."
                  : `Submit & Grade Quiz (${Object.keys(answers).length}/${questions.length})`}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Saved Score History */}
      {historyError && (
        <p
          role="alert"
          className="text-xs text-danger px-3.5 py-2.5 rounded-xl bg-danger/10 border border-danger/25"
        >
          {historyError}
        </p>
      )}
      {history.length > 0 && (
        <div className="studio-card overflow-hidden">
          <div className="px-4 py-3 sm:px-5 border-b border-border/80 bg-bg-sidebar/50 flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-text-muted">
              Recent Smart Quiz Progress
            </h3>
            <span className="studio-pill font-mono tabular-nums">{history.length} saved</span>
          </div>
          <div className="divide-y divide-border/70 px-4 sm:px-5">
            {history.map((h) => {
              const pct = Math.round((h.score / h.totalQuestions) * 100);
              return (
                <div
                  key={h.id}
                  className="py-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-semibold text-text-primary truncate block">
                      {h.courseCode && (
                        <span className="font-mono text-accent mr-1.5">[{h.courseCode}]</span>
                      )}
                      {h.topic}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-text-muted">
                      {h.date}
                    </span>
                  </div>
                  <span
                    className={`font-mono tabular-nums font-bold px-2.5 py-1 rounded-full border text-[11px] flex-shrink-0 whitespace-nowrap ${
                      pct >= 80
                        ? "bg-success/12 border-success/30 text-success"
                        : pct >= 50
                          ? "bg-accent/12 border-accent/30 text-accent"
                          : "bg-danger/12 border-danger/30 text-danger"
                    }`}
                  >
                    {h.score}/{h.totalQuestions} ({pct}%)
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
