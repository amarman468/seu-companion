"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { GraduationCap, Search, X, CheckCircle2, Circle, Library, RotateCcw } from "lucide-react";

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

export function CurriculumClient({ data }: { data: CurriculumData }) {
  const [query, setQuery] = useState("");
  const [yearFilter, setYearFilter] = useState<number>(0);
  const [completed, setCompleted] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        // eslint-disable-next-line react-hooks/set-state-in-effect
        if (Array.isArray(parsed)) setCompleted(parsed);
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
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const completedSet = useMemo(() => new Set(completed), [completed]);

  const toggleDone = (key: string) => {
    setCompleted((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const allCourses = useMemo(
    () =>
      data.semesters.flatMap((s) =>
        s.courses.map((c, idx) => ({
          key: `${s.semester}-${c.code}-${idx}`,
          credits: c.credits,
        }))
      ),
    [data]
  );

  const completedCredits = allCourses.reduce(
    (sum, item) => (completedSet.has(item.key) ? sum + item.credits : sum),
    0
  );
  const pct = data.total_credits > 0 ? Math.min(100, Math.round((completedCredits / data.total_credits) * 100)) : 0;

  const filteredSemesters = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.semesters
      .filter((s) => yearFilter === 0 || Math.ceil(s.semester / 3) === yearFilter)
      .map((s) => ({
        ...s,
        courses: s.courses
          .map((c, idx) => ({ ...c, key: `${s.semester}-${c.code}-${idx}` }))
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
            Click any course to mark it completed and track your graduation credit progress on this
            device.
          </p>
        </div>

        <div className="glass-card p-4 min-w-[260px] space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-text-muted">Degree Progress</span>
            <span className="font-mono font-bold text-accent">
              {completedCredits} / {data.total_credits} cr ({pct}%)
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-bg-dark overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-primary-light to-accent transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-text-muted">
            <span>
              {completed.length} / {allCourses.length} courses checked
            </span>
            {completed.length > 0 && (
              <button
                type="button"
                onClick={() => setCompleted([])}
                className="inline-flex items-center gap-1 hover:text-danger"
              >
                <RotateCcw className="w-3 h-3" /> Reset
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Sticky Search & Year Filter */}
      <div className="sticky top-14 sm:top-16 z-30 -mx-4 px-4 py-3 bg-bg-dark/90 backdrop-blur-md border-y border-border flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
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
          className="rounded-xl bg-bg-card border border-border px-3.5 py-2.5 text-sm text-text-primary focus:outline-none focus:border-accent"
        >
          <option value={0}>All 12 Semesters</option>
          <option value={1}>1st Year (Sem 1–3)</option>
          <option value={2}>2nd Year (Sem 4–6)</option>
          <option value={3}>3rd Year (Sem 7–9)</option>
          <option value={4}>4th Year (Sem 10–12)</option>
        </select>
      </div>

      {/* Semester Grid */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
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
              <span className="text-xs font-mono font-semibold px-2.5 py-1 rounded-lg bg-bg-dark/60 text-text-secondary">
                {sem.total_credits} cr
              </span>
            </div>

            <div className="space-y-1.5">
              {sem.courses.map((c) => {
                const isDone = completedSet.has(c.key);
                const hasPrereq = c.prerequisite && c.prerequisite.toLowerCase() !== "nil";
                return (
                  <button
                    key={c.key}
                    type="button"
                    onClick={() => toggleDone(c.key)}
                    className={`w-full text-left p-2.5 rounded-xl border transition-colors flex items-start gap-2.5 ${
                      isDone
                        ? "bg-success/10 border-success/30"
                        : "bg-bg-dark/45 border-border hover:border-border-hover"
                    }`}
                  >
                    {isDone ? (
                      <CheckCircle2 className="w-4 h-4 text-success flex-shrink-0 mt-0.5" />
                    ) : (
                      <Circle className="w-4 h-4 text-text-muted flex-shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-accent">{c.code}</span>
                        <span className="text-[11px] font-mono text-text-muted">{c.credits} cr</span>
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
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Footer Link to Catalog */}
      <div className="glass-card p-5 flex flex-col sm:flex-row items-center justify-between gap-3">
        <p className="text-xs text-text-secondary">
          Want full syllabus topics &amp; elective groups for every course?
        </p>
        <Link
          href="/tools/course-catalog"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-slate-950 text-xs font-semibold hover:opacity-90"
        >
          <Library className="w-3.5 h-3.5" /> Open Full Course Catalog
        </Link>
      </div>
    </div>
  );
}
