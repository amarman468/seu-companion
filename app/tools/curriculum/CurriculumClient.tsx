"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  GraduationCap,
  Search,
  X,
  CheckCircle2,
  Circle,
  Library,
  RotateCcw,
  BookOpen,
  Sparkles,
  GitBranch,
} from "lucide-react";
import { toast } from "sonner";

interface CurriculumCourse {
  code: string;
  title: string;
  credits: number;
  prerequisite: string;
}

interface CurriculumSemester {
  semester: number;
  total_credits: number;
  courses: CurriculumCourse[];
}

export interface CurriculumData {
  program: string;
  total_semesters: number;
  total_credits: number;
  semesters: CurriculumSemester[];
}

const STORAGE_KEY = "seu_cse_curriculum_done_v1";

function yearLabel(sem: number): string {
  const yr = Math.ceil(sem / 3);
  return yr === 1 ? "1st Year" : yr === 2 ? "2nd Year" : yr === 3 ? "3rd Year" : "4th Year";
}

function extractCodes(raw: string): string[] {
  if (!raw || raw.toLowerCase() === "nil") return [];
  return [...raw.toUpperCase().matchAll(/\b[A-Z]{2,5}\s*\d{3,4}[A-Z]?\b/g)].map((m) =>
    m[0].replace(/\s+/g, "")
  );
}

export function CurriculumClient({
  data,
  topicsByCode = {},
}: {
  data: CurriculumData;
  topicsByCode?: Record<string, string[]>;
}) {
  const [query, setQuery] = useState("");
  const [yearFilter, setYearFilter] = useState<number>(0);
  const [completed, setCompleted] = useState<string[]>([]);
  const [focusedCode, setFocusedCode] = useState<string | null>(null);
  const [modalCourse, setModalCourse] = useState<(CurriculumCourse & { semester: number }) | null>(
    null
  );
  const [hydrated, setHydrated] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          // eslint-disable-next-line react-hooks/set-state-in-effect
          setCompleted(parsed.filter((x): x is string => typeof x === "string"));
        }
      }
    } catch {
      // Ignore storage errors
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(completed));
    } catch {
      // Ignore storage errors
    }
  }, [completed, hydrated]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (e.key === "/" && tag !== "INPUT" && tag !== "TEXTAREA" && tag !== "SELECT") {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "Escape") {
        setModalCourse(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!modalCourse) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [modalCourse]);

  const completedSet = useMemo(() => new Set(completed), [completed]);

  const toggleDone = (key: string) => {
    setCompleted((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const allCourses = useMemo(
    () =>
      data.semesters.flatMap((s) =>
        s.courses.map((c, idx) => ({
          ...c,
          semester: s.semester,
          key: `${s.semester}-${c.code}-${idx}`,
          normCode: c.code.replace(/\s+/g, "").toUpperCase(),
          prereqCodes: extractCodes(c.prerequisite),
        }))
      ),
    [data]
  );

  // Prerequisite & Unlocks adjacency for visual chain highlighting
  const { prereqsOf, unlocksOf } = useMemo(() => {
    const pMap = new Map<string, Set<string>>();
    const uMap = new Map<string, Set<string>>();
    for (const c of allCourses) {
      if (!pMap.has(c.normCode)) pMap.set(c.normCode, new Set());
      for (const req of c.prereqCodes) {
        pMap.get(c.normCode)!.add(req);
        if (!uMap.has(req)) uMap.set(req, new Set());
        uMap.get(req)!.add(c.normCode);
      }
    }
    return { prereqsOf: pMap, unlocksOf: uMap };
  }, [allCourses]);

  const validCompletedCount = allCourses.filter((item) => completedSet.has(item.key)).length;
  const completedCredits = allCourses.reduce(
    (sum, item) => (completedSet.has(item.key) ? sum + item.credits : sum),
    0
  );
  const pct =
    data.total_credits > 0 ? Math.min(100, Math.round((completedCredits / data.total_credits) * 100)) : 0;

  const filteredSemesters = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.semesters
      .filter((s) => yearFilter === 0 || Math.ceil(s.semester / 3) === yearFilter)
      .map((s) => ({
        ...s,
        courses: s.courses
          .map((c, idx) => ({
            ...c,
            key: `${s.semester}-${c.code}-${idx}`,
            normCode: c.code.replace(/\s+/g, "").toUpperCase(),
          }))
          .filter(
            (c) =>
              !q ||
              c.code.toLowerCase().includes(q) ||
              c.title.toLowerCase().includes(q) ||
              c.prerequisite.toLowerCase().includes(q)
          ),
      }))
      .filter((s) => !q || s.courses.length > 0);
  }, [data, query, yearFilter]);

  const activePrereqs = focusedCode ? prereqsOf.get(focusedCode) : undefined;
  const activeUnlocks = focusedCode ? unlocksOf.get(focusedCode) : undefined;

  const modalNormCode = modalCourse ? modalCourse.code.replace(/\s+/g, "").toUpperCase() : "";
  const modalTopics = modalNormCode ? topicsByCode[modalNormCode] || [] : [];
  const modalUnlocks = modalNormCode ? [...(unlocksOf.get(modalNormCode) ?? [])] : [];

  return (
    <div className="space-y-6">
      {/* Header + Stats */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-accent/10 border border-accent/25 text-xs font-medium text-accent">
            <GraduationCap className="w-3.5 h-3.5" /> {data.program}
          </span>
          <h1 className="text-2xl sm:text-4xl font-bold">CSE Semester-Wise Curriculum</h1>
          <p className="text-sm text-text-secondary max-w-2xl">
            Check off completed courses to track graduation progress, hover any course to highlight
            its prerequisite chain, or click the syllabus icon to inspect full topics &amp; launch an
            AI quiz.
          </p>
        </div>

        <div className="glass-card p-4 w-full lg:w-auto lg:min-w-[270px] lg:flex-shrink-0 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-text-muted">Degree Progress</span>
            <span className="font-mono font-bold tabular-nums text-accent">
              {completedCredits} / {data.total_credits} cr ({pct}%)
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-bg-dark overflow-hidden border border-border/60">
            <div
              className="h-full bg-gradient-to-r from-primary-light to-accent transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-text-muted">
            <span className="tabular-nums">
              {validCompletedCount} / {allCourses.length} courses checked
            </span>
            {validCompletedCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setCompleted([]);
                  toast.info("Cleared curriculum progress.");
                }}
                className="inline-flex items-center gap-1 hover:text-danger"
              >
                <RotateCcw className="w-3 h-3" /> Reset
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Sticky Search & Year Filter */}
      <div className="static [@media(min-height:520px)]:sticky top-[calc(env(safe-area-inset-top,0px)+3.5rem)] sm:top-[calc(env(safe-area-inset-top,0px)+4rem)] z-30 -mx-4 sm:-mx-6 lg:-mx-8 px-4 sm:px-6 lg:px-8 py-3 bg-bg-dark/90 backdrop-blur-md border-y border-border flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            ref={searchRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by course code, title, or prerequisite..."
            className="w-full rounded-xl bg-bg-card border border-border pl-10 pr-10 py-2.5 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <select
          aria-label="Filter by academic year"
          value={yearFilter}
          onChange={(e) => setYearFilter(Number(e.target.value))}
          className="w-full sm:w-auto sm:flex-shrink-0 rounded-xl bg-bg-card border border-border px-3.5 py-2.5 text-sm text-text-primary focus:outline-none focus:border-accent"
        >
          <option value={0}>All 12 Semesters</option>
          <option value={1}>1st Year (Sem 1–3)</option>
          <option value={2}>2nd Year (Sem 4–6)</option>
          <option value={3}>3rd Year (Sem 7–9)</option>
          <option value={4}>4th Year (Sem 10–12)</option>
        </select>
      </div>

      {/* Chain Legend */}
      <div className="flex flex-wrap items-center gap-4 text-[11px] text-text-muted">
        <span className="inline-flex items-center gap-1.5">
          <GitBranch className="w-3.5 h-3.5 text-accent" />
          Hover or tap the branch icon to trace dependencies:
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm border-2 border-amber-500 bg-amber-500/20" />
          Prerequisite
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm border-2 border-cyan-500 bg-cyan-500/20" />
          Unlocked Next Course
        </span>
        {focusedCode && (
          <button
            type="button"
            onClick={() => setFocusedCode(null)}
            className="text-accent font-semibold hover:underline"
          >
            Clear highlight ({focusedCode})
          </button>
        )}
      </div>

      {/* Semester Grid */}
      {filteredSemesters.length === 0 ? (
        <div className="glass-card p-10 text-center space-y-3">
          <BookOpen className="w-9 h-9 text-text-muted mx-auto" />
          <p className="text-sm font-semibold text-text-primary">No matching courses found</p>
          <p className="text-xs text-text-secondary">
            Try clearing your search filter or switching to All 12 Semesters.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setYearFilter(0);
            }}
            className="px-4 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-semibold"
          >
            Clear Filters
          </button>
        </div>
      ) : (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredSemesters.map((sem) => (
          <div key={sem.semester} className="glass-card p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-full bg-accent/15 text-accent font-mono text-xs font-bold flex items-center justify-center">
                  {sem.semester}
                </span>
                <div>
                  <h2 className="text-sm font-bold text-text-primary">Semester {sem.semester}</h2>
                  <p className="text-[11px] text-text-muted">{yearLabel(sem.semester)}</p>
                </div>
              </div>
              <span className="text-xs font-mono font-semibold tabular-nums px-2.5 py-1 rounded-lg bg-bg-dark/60 text-text-secondary">
                {sem.total_credits} cr
              </span>
            </div>

            <div className="space-y-1.5">
              {sem.courses.map((c) => {
                const isDone = completedSet.has(c.key);
                const hasPrereq = c.prerequisite && c.prerequisite.toLowerCase() !== "nil";
                const isPrereqHighlight = Boolean(activePrereqs?.has(c.normCode));
                const isUnlockHighlight = Boolean(activeUnlocks?.has(c.normCode));

                let cardStyle = isDone
                  ? "bg-success/10 border-success/35"
                  : "bg-bg-dark/45 border-border hover:border-border-hover";
                if (isPrereqHighlight) {
                  cardStyle = "bg-amber-500/15 border-amber-500 ring-1 ring-amber-500/40";
                } else if (isUnlockHighlight) {
                  cardStyle = "bg-cyan-500/15 border-cyan-500 ring-1 ring-cyan-500/40";
                }

                return (
                  <div
                    key={c.key}
                    onMouseEnter={() => setFocusedCode(c.normCode)}
                    onMouseLeave={() => setFocusedCode(null)}
                    className={`p-2.5 rounded-xl border transition-all flex items-start gap-2 ${cardStyle}`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleDone(c.key)}
                      aria-label={`Mark ${c.code} ${isDone ? "incomplete" : "completed"}`}
                      className="flex items-start gap-2.5 flex-1 min-w-0 text-left"
                    >
                      {isDone ? (
                        <CheckCircle2 className="w-4 h-4 text-success flex-shrink-0 mt-0.5" />
                      ) : (
                        <Circle className="w-4 h-4 text-text-muted flex-shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-bold text-accent leading-tight">{c.code}</span>
                          <span className="text-[11px] font-mono tabular-nums text-text-muted flex-shrink-0 whitespace-nowrap">
                            {c.credits} cr
                          </span>
                        </div>
                        <p
                          className={`text-xs mt-0.5 ${
                            isDone ? "line-through text-text-muted" : "text-text-primary"
                          }`}
                        >
                          {c.title}
                        </p>
                        {hasPrereq && (
                          <p className="text-[10px] text-text-muted mt-0.5">
                            Prereq: {c.prerequisite}
                          </p>
                        )}
                      </div>
                    </button>

                    <div className="flex flex-col gap-1 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => setModalCourse({ ...c, semester: sem.semester })}
                        aria-label={`View syllabus for ${c.code}`}
                        title="Inspect syllabus & prerequisites"
                        className="p-2 rounded-lg text-text-muted hover:text-accent hover:bg-bg-card-hover"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setFocusedCode((prev) => (prev === c.normCode ? null : c.normCode))
                        }
                        aria-label={`Highlight prerequisites and unlocks for ${c.code}`}
                        aria-pressed={focusedCode === c.normCode}
                        title="Trace prerequisites & unlocked courses"
                        className={`p-2 rounded-lg transition-colors ${
                          focusedCode === c.normCode
                            ? "text-accent bg-accent/15"
                            : "text-text-muted hover:text-accent hover:bg-bg-card-hover"
                        }`}
                      >
                        <GitBranch className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      )}

      {/* Footer Link to Catalog */}
      <div className="glass-card p-5 flex flex-col sm:flex-row items-center justify-between gap-3">
        <p className="text-xs text-text-secondary">
          Want full syllabus topics &amp; elective groups across all CSE courses?
        </p>
        <Link
          href="/tools/course-catalog"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-semibold hover:bg-amber-300 flex-shrink-0 whitespace-nowrap"
        >
          <Library className="w-3.5 h-3.5" /> Open Full Course Catalog
        </Link>
      </div>

      {/* Deep Syllabus & Prerequisite Modal */}
      {modalCourse && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Syllabus for ${modalCourse.code}`}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
          onClick={() => setModalCourse(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[88dvh] overflow-y-auto rounded-2xl bg-bg-card border border-border p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="px-2.5 py-0.5 rounded-lg bg-primary/15 font-mono text-xs font-bold text-accent">
                    {modalCourse.code}
                  </span>
                  <span className="text-xs text-text-muted">
                    Semester {modalCourse.semester} · {modalCourse.credits} Credits
                  </span>
                </div>
                <h3 className="text-base font-bold text-text-primary mt-1.5 break-words">
                  {modalCourse.title}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close syllabus modal"
                onClick={() => setModalCourse(null)}
                className="p-2 rounded-lg text-text-muted hover:text-text-primary flex-shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-bg-dark/60 border border-border min-w-0 break-words">
                <p className="text-[10px] font-bold uppercase text-text-muted mb-1">
                  Prerequisites
                </p>
                <p className="font-mono text-text-primary break-words">
                  {modalCourse.prerequisite && modalCourse.prerequisite.toLowerCase() !== "nil"
                    ? modalCourse.prerequisite
                    : "None required"}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-bg-dark/60 border border-border min-w-0 break-words">
                <p className="text-[10px] font-bold uppercase text-text-muted mb-1">
                  Unlocks Courses
                </p>
                <p className="font-mono text-text-primary break-words">
                  {modalUnlocks.length > 0 ? modalUnlocks.join(", ") : "Terminal / Elective"}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-text-muted">
                Syllabus Topics ({modalTopics.length})
              </p>
              {modalTopics.length > 0 ? (
                <ul className="list-disc pl-5 space-y-1 text-xs text-text-secondary leading-relaxed">
                  {modalTopics.map((t, i) => (
                    <li key={i}>{t}</li>
                  ))}
                </ul>
              ) : /^elective/i.test(modalCourse.code) ? (
                <p className="text-xs text-text-muted italic">
                  This is an elective placeholder slot. Browse Group A &amp; Group B electives in the
                  Course Catalog to pick specific syllabi.
                </p>
              ) : (
                <p className="text-xs text-text-muted italic">
                  Detailed syllabus topics for {modalCourse.code} are not yet listed. You can still
                  practice AI Smart Quizzes for this course below.
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border">
              <Link
                href={`/tools/course-catalog?q=${encodeURIComponent(modalCourse.code)}`}
                className="text-xs font-medium text-text-secondary hover:text-accent"
              >
                View in Course Catalog →
              </Link>
              <Link
                href={`/dashboard/ai?tab=quiz&code=${encodeURIComponent(modalCourse.code)}&topic=${encodeURIComponent(modalCourse.title)}`}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-accent to-accent-glow text-slate-950 text-xs font-bold hover:opacity-95"
              >
                <Sparkles className="w-3.5 h-3.5" /> Practice AI Smart Quiz
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
