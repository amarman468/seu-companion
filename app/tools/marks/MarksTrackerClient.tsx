"use client";

import { useState, useEffect, useMemo } from "react";
import {
  Target,
  Plus,
  Trash2,
  Edit3,
  CheckCircle2,
  AlertTriangle,
  X,
  BookOpen,
  Award,
  TrendingUp,
} from "lucide-react";
import { toast } from "sonner";
import { GRADING_SCALE } from "@/lib/constants";
import { acquireBodyScrollLock } from "@/lib/scroll-lock";
import {
  CourseMarksComponents,
  DEFAULT_MARKS_COMPONENTS,
  SeuGradeLetter,
  calculateMarksTarget,
} from "@/lib/academic-tools";
import { usePageOverride } from "@/components/studio/StudioContext";
import {
  StudioPageHeader,
  StudioStatCard,
  StudioEmptyState,
} from "@/components/studio/StudioUI";

interface TrackedMarksCourse {
  id: string;
  name: string;
  targetGrade: SeuGradeLetter;
  finalMax: number;
  components: CourseMarksComponents;
}

type ComponentKey = keyof CourseMarksComponents;
type ComponentDrafts = Record<ComponentKey, { total: string; obtained: string }>;

const STORAGE_KEY = "seu_marks_tracker_v1";

const COMPONENT_LABELS: Array<{ key: ComponentKey; label: string }> = [
  { key: "midterm", label: "Midterm" },
  { key: "ct", label: "CT / Quiz" },
  { key: "attendance", label: "Attendance" },
  { key: "assignment", label: "Assignment" },
  { key: "presentation", label: "Presentation" },
  { key: "classPerformance", label: "Class Perf." },
];

const VALID_GRADES = new Set<string>(
  GRADING_SCALE.filter((g) => g.grade !== "F").map((g) => g.grade)
);

const SAMPLE_COURSES: TrackedMarksCourse[] = [
  {
    id: "sample-1",
    name: "CSE261 — Data Structures",
    targetGrade: "A+",
    finalMax: 30,
    components: {
      midterm: { total: 20, obtained: 17 },
      ct: { total: 15, obtained: 13 },
      attendance: { total: 10, obtained: 9 },
      assignment: { total: 10, obtained: 9 },
      presentation: { total: 15, obtained: 12 },
      classPerformance: { total: 0, obtained: 0 },
    },
  },
];

function toDrafts(comp: CourseMarksComponents): ComponentDrafts {
  const out = {} as ComponentDrafts;
  for (const { key } of COMPONENT_LABELS) {
    out[key] = {
      total: String(comp[key].total),
      obtained: String(comp[key].obtained),
    };
  }
  return out;
}

function fromDrafts(drafts: ComponentDrafts): CourseMarksComponents {
  const out = {} as CourseMarksComponents;
  for (const { key } of COMPONENT_LABELS) {
    const tRaw = parseFloat(drafts[key].total);
    const oRaw = parseFloat(drafts[key].obtained);
    const total = Number.isFinite(tRaw) ? Math.max(0, tRaw) : 0;
    const obtained = Number.isFinite(oRaw) ? Math.max(0, Math.min(oRaw, total)) : 0;
    out[key] = { total, obtained };
  }
  return out;
}

function sanitizeLoadedCourses(raw: unknown): TrackedMarksCourse[] {
  if (!Array.isArray(raw)) return SAMPLE_COURSES;
  return raw
    .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === "object"))
    .map((x, idx) => {
      const rawComps = (x.components && typeof x.components === "object"
        ? x.components
        : {}) as Record<string, unknown>;
      const components = {} as CourseMarksComponents;
      for (const { key } of COMPONENT_LABELS) {
        const entry = rawComps[key] as Record<string, unknown> | undefined;
        const def = DEFAULT_MARKS_COMPONENTS[key];
        const total =
          typeof entry?.total === "number" && Number.isFinite(entry.total)
            ? Math.max(0, entry.total)
            : def.total;
        const obtained =
          typeof entry?.obtained === "number" && Number.isFinite(entry.obtained)
            ? Math.max(0, Math.min(entry.obtained, total))
            : def.obtained;
        components[key] = { total, obtained };
      }
      const gradeStr = typeof x.targetGrade === "string" && VALID_GRADES.has(x.targetGrade)
        ? (x.targetGrade as SeuGradeLetter)
        : "A+";
      return {
        id: typeof x.id === "string" && x.id ? x.id : `mk-${idx}`,
        name: typeof x.name === "string" && x.name.trim() ? x.name : `Course ${idx + 1}`,
        targetGrade: gradeStr,
        finalMax: x.finalMax === 40 ? 40 : 30,
        components,
      };
    });
}

export function MarksTrackerClient() {
  const page = usePageOverride("/tools/marks");
  const isReadOnly = page.isReadOnlyForUser;

  const [courses, setCourses] = useState<TrackedMarksCourse[]>(SAMPLE_COURSES);
  const [hydrated, setHydrated] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteCourse, setConfirmDeleteCourse] = useState<TrackedMarksCourse | null>(null);

  // Form state (string-backed component inputs so backspace & decimals like 12.5 work cleanly)
  const [courseName, setCourseName] = useState("");
  const [targetGrade, setTargetGrade] = useState<SeuGradeLetter>("A+");
  const [finalMax, setFinalMax] = useState(30);
  const [drafts, setDrafts] = useState<ComponentDrafts>(() => toDrafts(DEFAULT_MARKS_COMPONENTS));

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setCourses(sanitizeLoadedCourses(JSON.parse(saved)));
      }
    } catch {
      // Ignore storage errors
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!modalOpen && !confirmDeleteCourse) return;
    const releaseLock = acquireBodyScrollLock();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setModalOpen(false);
        setConfirmDeleteCourse(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      releaseLock();
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [modalOpen, confirmDeleteCourse]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(courses));
    } catch {
      // Ignore storage errors
    }
  }, [courses, hydrated]);

  const parsedComponents = useMemo(() => fromDrafts(drafts), [drafts]);
  const livePreview = useMemo(
    () => calculateMarksTarget(parsedComponents, targetGrade, finalMax),
    [parsedComponents, targetGrade, finalMax]
  );
  const expectedNonFinal = 100 - finalMax;
  const totalMismatch = Math.abs(livePreview.nonFinalTotal - expectedNonFinal) > 0.01;

  const summary = useMemo(() => {
    let achievable = 0;
    let secured = 0;
    let pctSum = 0;
    let pctCount = 0;
    for (const c of courses) {
      const calc = calculateMarksTarget(c.components, c.targetGrade, c.finalMax);
      if (calc.achievable) achievable++;
      if (calc.alreadySecured) secured++;
      if (calc.nonFinalTotal > 0) {
        pctSum += (calc.nonFinalObtained / calc.nonFinalTotal) * 100;
        pctCount++;
      }
    }
    return {
      achievable,
      secured,
      avgPreFinalPct: pctCount > 0 ? pctSum / pctCount : null,
    };
  }, [courses]);

  const openCreate = () => {
    if (isReadOnly) return;
    setEditingId(null);
    setCourseName("");
    setTargetGrade("A+");
    setFinalMax(30);
    setDrafts(toDrafts(DEFAULT_MARKS_COMPONENTS));
    setModalOpen(true);
  };

  const openEdit = (course: TrackedMarksCourse) => {
    if (isReadOnly) return;
    setEditingId(course.id);
    setCourseName(course.name);
    setTargetGrade(course.targetGrade);
    setFinalMax(course.finalMax);
    setDrafts(toDrafts(course.components));
    setModalOpen(true);
  };

  const handleFinalMaxChange = (nextFinal: number) => {
    setFinalMax(nextFinal);
    // If creating a fresh course with untouched default totals, auto-adjust presentation from 15->5 so total stays 100
    if (!editingId && nextFinal === 40 && drafts.presentation.total === "15") {
      setDrafts((prev) => ({
        ...prev,
        presentation: {
          total: "5",
          obtained: String(Math.min(parseFloat(prev.presentation.obtained) || 0, 5)),
        },
      }));
    } else if (!editingId && nextFinal === 30 && drafts.presentation.total === "5") {
      setDrafts((prev) => ({
        ...prev,
        presentation: { ...prev.presentation, total: "15" },
      }));
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;
    const trimmed = courseName.trim();
    if (!trimmed) return;

    const entry: TrackedMarksCourse = {
      id: editingId || `mk-${Date.now()}`,
      name: trimmed,
      targetGrade,
      finalMax,
      components: parsedComponents,
    };

    setCourses((prev) =>
      editingId ? prev.map((c) => (c.id === editingId ? entry : c)) : [entry, ...prev]
    );
    setModalOpen(false);
    toast.success(editingId ? `Updated ${trimmed}` : `Added ${trimmed} to Marks Tracker!`);
  };

  const confirmDelete = () => {
    if (isReadOnly || !confirmDeleteCourse) return;
    setCourses((prev) => prev.filter((c) => c.id !== confirmDeleteCourse.id));
    toast.info(`Removed ${confirmDeleteCourse.name}`);
    setConfirmDeleteCourse(null);
  };

  return (
    <div className="space-y-5 max-w-5xl mx-auto">
      <StudioPageHeader
        routePath="/tools/marks"
        icon={<Target className="w-5 h-5" />}
        iconAccent="from-violet-400 to-purple-500"
        title="Semester Marks Tracker"
        subtitle="Log Midterm, CT, Attendance, Assignment, and Presentation marks to see the exact Final exam score needed for your target grade."
        badge={
          <span className="studio-pill font-mono tabular-nums">
            {courses.length} {courses.length === 1 ? "Course" : "Courses"}
          </span>
        }
        actions={
          <button
            type="button"
            disabled={isReadOnly}
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold hover:opacity-95 transition-opacity duration-150 disabled:opacity-45 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" /> Add Course
          </button>
        }
      />

      {/* Summary Stat Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StudioStatCard
          icon={<BookOpen className="w-5 h-5" />}
          iconClassName="bg-violet-500/15 text-violet-700 dark:text-violet-400"
          label="Tracked Courses"
          value={courses.length}
          hint="Unlimited & saved locally"
        />
        <StudioStatCard
          icon={<CheckCircle2 className="w-5 h-5" />}
          iconClassName="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
          label="On Track"
          value={`${summary.achievable}/${courses.length}`}
          hint="Target grade achievable"
        />
        <StudioStatCard
          icon={<Award className="w-5 h-5" />}
          iconClassName="bg-amber-500/15 text-amber-600 dark:text-amber-400"
          label="Already Secured"
          value={summary.secured}
          hint="Locked before Final"
        />
        <StudioStatCard
          icon={<TrendingUp className="w-5 h-5" />}
          iconClassName="bg-sky-500/15 text-sky-700 dark:text-sky-400"
          label="Avg Pre-Final"
          value={summary.avgPreFinalPct !== null ? `${summary.avgPreFinalPct.toFixed(1)}%` : "—"}
          hint="Across assessment weight"
        />
      </div>

      {courses.length === 0 ? (
        <StudioEmptyState
          icon={<Target className="w-6 h-6" />}
          iconAccent="from-violet-400 to-purple-500"
          title="No courses tracked yet"
          description="Add your courses for this semester and update your marks after every quiz, assignment, or midterm."
          action={
            <button
              type="button"
              disabled={isReadOnly}
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold hover:opacity-95 transition-opacity duration-150 disabled:opacity-45"
            >
              <Plus className="w-4 h-4" /> Add Your First Course
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {courses.map((course) => {
            const calc = calculateMarksTarget(course.components, course.targetGrade, course.finalMax);
            const progressPct = Math.min(100, Math.max(0, calc.nonFinalObtained));
            return (
              <article key={course.id} className="studio-card overflow-hidden flex flex-col">
                <div className="px-4 py-3.5 border-b border-border/80 bg-bg-sidebar/40 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-sm sm:text-base font-bold text-text-primary truncate">
                      {course.name}
                    </h3>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1">
                      <span className="studio-pill text-[11px] font-mono tabular-nums text-accent border-accent/25 bg-accent/10">
                        Target: {course.targetGrade} ({calc.targetMinMarks}+)
                      </span>
                      <span className="studio-pill text-[11px] font-mono tabular-nums">
                        Final /{calc.finalMax}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <button
                      type="button"
                      disabled={isReadOnly}
                      onClick={() => openEdit(course)}
                      aria-label={`Edit ${course.name}`}
                      className="p-2 rounded-xl text-text-muted hover:text-text-primary hover:bg-bg-card-hover disabled:opacity-35 transition-colors duration-150"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={isReadOnly}
                      onClick={() => setConfirmDeleteCourse(course)}
                      aria-label={`Delete ${course.name}`}
                      className="p-2 rounded-xl text-text-muted hover:text-danger hover:bg-danger/10 disabled:opacity-35 transition-colors duration-150"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="p-4 space-y-3.5 flex-1">
                  {/* Target Verdict Callout */}
                  <div
                    className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold flex items-center gap-2 font-mono tabular-nums ${
                      calc.achievable
                        ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-400"
                        : "bg-rose-500/10 border-rose-500/25 text-rose-700 dark:text-rose-400"
                    }`}
                  >
                    {calc.achievable ? (
                      <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                    )}
                    <span>
                      {calc.alreadySecured
                        ? `Target ${course.targetGrade} already secured!`
                        : calc.achievable
                          ? `Need ${calc.requiredFinalMarks}/${calc.finalMax} in Final for ${course.targetGrade}`
                          : `Target unachievable · Best possible: ${calc.bestPossibleGrade}`}
                    </span>
                  </div>

                  {/* Marks progress bar vs target threshold */}
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] font-mono tabular-nums text-text-muted">
                      <span>Secured: {calc.nonFinalObtained}%</span>
                      <span className="text-accent font-semibold">
                        Goal: {calc.targetMinMarks}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-bg-input border border-border/80 overflow-hidden relative">
                      <div
                        className={`h-full rounded-full transition-[width] duration-200 ease-out ${
                          calc.achievable ? "bg-success" : "bg-danger"
                        }`}
                        style={{ width: `${progressPct}%` }}
                      />
                      <div
                        className="absolute top-0 bottom-0 w-0.5 bg-accent"
                        style={{ left: `${Math.min(100, calc.targetMinMarks)}%` }}
                        title={`${calc.targetMinMarks}% target`}
                      />
                    </div>
                  </div>

                  {/* 6-component mini grid */}
                  <div className="grid grid-cols-2 min-[400px]:grid-cols-3 gap-2">
                    {COMPONENT_LABELS.map(({ key, label }) => {
                      const comp = course.components[key];
                      return (
                        <div
                          key={key}
                          className="p-2.5 min-w-0 rounded-xl bg-bg-sidebar/50 border border-border/80 text-center"
                        >
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-text-muted truncate">
                            {label}
                          </p>
                          <p className="text-xs sm:text-sm font-mono font-bold tabular-nums text-text-primary mt-0.5 whitespace-nowrap">
                            {comp.obtained}
                            <span className="text-text-muted font-normal">/{comp.total}</span>
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Footer summary */}
                <div className="px-4 py-2.5 border-t border-border/80 bg-bg-sidebar/30 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs font-mono tabular-nums">
                  <span className="text-text-secondary">
                    Pre-Final:{" "}
                    <strong className="text-text-primary">
                      {calc.nonFinalObtained} / {calc.nonFinalTotal}
                    </strong>
                  </span>
                  <span className="text-text-muted">
                    Max possible:{" "}
                    <strong className="text-text-primary">{calc.maxPossibleTotal}%</strong> (
                    {calc.bestPossibleGrade})
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingId ? "Edit Course Marks" : "Track New Course"}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="modal-surface w-full max-w-lg max-h-[90dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-border/80 bg-bg-sidebar/50 flex items-center justify-between sticky top-0 z-10">
              <h2 className="text-sm sm:text-base font-bold text-text-primary">
                {editingId ? "Edit Course Marks" : "Track New Course"}
              </h2>
              <button
                type="button"
                aria-label="Close marks modal"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-xl text-text-muted hover:text-text-primary hover:bg-bg-card-hover transition-colors duration-150"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-4 sm:p-5 space-y-4">
              <label className="block">
                <span className="text-xs font-medium text-text-secondary">Course Name / Code</span>
                <input
                  type="text"
                  required
                  value={courseName}
                  onChange={(e) => setCourseName(e.target.value)}
                  placeholder="e.g. CSE261 — Data Structures"
                  className="studio-input mt-1.5 w-full px-3.5 py-2.5 text-base sm:text-sm"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs font-medium text-text-secondary">Target Grade</span>
                  <select
                    value={targetGrade}
                    onChange={(e) => setTargetGrade(e.target.value as SeuGradeLetter)}
                    className="studio-input mt-1.5 w-full px-3 py-2.5 text-base sm:text-sm"
                  >
                    {GRADING_SCALE.filter((g) => g.grade !== "F").map((g) => (
                      <option key={g.grade} value={g.grade}>
                        {g.grade} ({g.minMarks}+ marks · {g.point.toFixed(2)})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-text-secondary">Final Exam Weight</span>
                  <select
                    value={finalMax}
                    onChange={(e) => handleFinalMaxChange(Number(e.target.value))}
                    className="studio-input mt-1.5 w-full px-3 py-2.5 text-base sm:text-sm"
                  >
                    <option value={30}>30 Marks (70 Pre-Final)</option>
                    <option value={40}>40 Marks (60 Pre-Final)</option>
                  </select>
                </label>
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap justify-between gap-2 text-xs text-text-muted font-mono tabular-nums">
                  <span className="font-sans font-semibold text-text-secondary">
                    Assessment Components
                  </span>
                  <span
                    className={
                      totalMismatch
                        ? "text-amber-700 dark:text-amber-300 font-semibold"
                        : "text-emerald-700 dark:text-emerald-400 font-semibold"
                    }
                  >
                    Sum: {livePreview.nonFinalTotal} / {expectedNonFinal}
                  </span>
                </div>
                {totalMismatch && (
                  <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-xl px-3 py-2">
                    Tip: Pre-final totals sum to {livePreview.nonFinalTotal} instead of{" "}
                    {expectedNonFinal}. Adjust &ldquo;Out of&rdquo; weights so Pre-Final + Final =
                    100.
                  </p>
                )}
                {COMPONENT_LABELS.map(({ key, label }) => {
                  const parsedTotal = parseFloat(drafts[key].total);
                  const maxObtained = Number.isFinite(parsedTotal) ? Math.max(0, parsedTotal) : 100;
                  return (
                    <div
                      key={key}
                      className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-center text-xs bg-bg-sidebar/50 p-2.5 rounded-xl border border-border/80"
                    >
                      <span className="col-span-2 sm:col-span-4 font-semibold text-text-primary">
                        {label}
                      </span>
                      <label className="col-span-1 sm:col-span-4 flex flex-col min-[380px]:flex-row min-[380px]:items-center gap-1 min-[380px]:gap-1.5 min-w-0">
                        <span className="text-[11px] text-text-muted flex-shrink-0">Got</span>
                        <input
                          type="number"
                          inputMode="decimal"
                          min={0}
                          max={maxObtained}
                          step="any"
                          value={drafts[key].obtained}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [key]: { ...prev[key], obtained: e.target.value },
                            }))
                          }
                          className="studio-input w-full min-w-0 px-2.5 py-1.5 text-base sm:text-xs font-mono tabular-nums"
                        />
                      </label>
                      <label className="col-span-1 sm:col-span-4 flex flex-col min-[380px]:flex-row min-[380px]:items-center gap-1 min-[380px]:gap-1.5 min-w-0">
                        <span className="text-[11px] text-text-muted flex-shrink-0">Out of</span>
                        <input
                          type="number"
                          inputMode="decimal"
                          min={0}
                          max={70}
                          step="any"
                          value={drafts[key].total}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [key]: { ...prev[key], total: e.target.value },
                            }))
                          }
                          className="studio-input w-full min-w-0 px-2.5 py-1.5 text-base sm:text-xs font-mono tabular-nums"
                        />
                      </label>
                    </div>
                  );
                })}
              </div>

              {/* Live Calculation Preview */}
              <div
                className={`p-3.5 rounded-xl border text-xs font-mono tabular-nums ${
                  livePreview.achievable
                    ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-400"
                    : "bg-rose-500/10 border-rose-500/25 text-rose-700 dark:text-rose-400"
                }`}
              >
                <p className="font-semibold">
                  {livePreview.alreadySecured
                    ? `You've already locked in ${targetGrade}!`
                    : livePreview.achievable
                      ? `To get ${targetGrade}, you need ${livePreview.requiredFinalMarks} / ${finalMax} in the Final.`
                      : `${targetGrade} needs ${livePreview.requiredFinalMarks}/${finalMax} (exceeds max). Best possible: ${livePreview.bestPossibleGrade}.`}
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-secondary transition-colors duration-150"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold hover:opacity-95 transition-opacity duration-150"
                >
                  Save Course
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Course Confirmation Modal */}
      {confirmDeleteCourse && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Remove Course Marks"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
          onClick={() => setConfirmDeleteCourse(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="modal-surface w-full max-w-sm max-h-[90dvh] overflow-y-auto p-5 space-y-4"
          >
            <div className="space-y-1">
              <h3 className="text-base font-bold text-text-primary">Remove Course Marks?</h3>
              <p className="text-xs text-text-secondary leading-relaxed">
                Delete <strong className="text-text-primary">{confirmDeleteCourse.name}</strong>{" "}
                from your saved semester tracker?
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteCourse(null)}
                className="px-4 py-2 rounded-xl bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-secondary transition-colors duration-150"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="px-4 py-2 rounded-xl bg-danger text-white text-xs font-bold hover:opacity-90 transition-opacity duration-150"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
