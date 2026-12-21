"use client";

import { useState, useEffect, useMemo } from "react";
import { Target, Plus, Trash2, Edit3, CheckCircle2, AlertTriangle, X } from "lucide-react";
import { toast } from "sonner";
import { GRADING_SCALE } from "@/lib/constants";
import { acquireBodyScrollLock } from "@/lib/scroll-lock";
import {
  CourseMarksComponents,
  DEFAULT_MARKS_COMPONENTS,
  SeuGradeLetter,
  calculateMarksTarget,
} from "@/lib/academic-tools";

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

  const openCreate = () => {
    setEditingId(null);
    setCourseName("");
    setTargetGrade("A+");
    setFinalMax(30);
    setDrafts(toDrafts(DEFAULT_MARKS_COMPONENTS));
    setModalOpen(true);
  };

  const openEdit = (course: TrackedMarksCourse) => {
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
    if (!confirmDeleteCourse) return;
    setCourses((prev) => prev.filter((c) => c.id !== confirmDeleteCourse.id));
    toast.info(`Removed ${confirmDeleteCourse.name}`);
    setConfirmDeleteCourse(null);
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-accent mb-2">
            <Target className="w-3.5 h-3.5" /> Unlimited Courses · SEU Assessment &amp; Final Exam
            Target
          </span>
          <h1 className="text-2xl sm:text-4xl font-bold">Semester Marks Tracker</h1>
          <p className="text-sm text-text-secondary mt-1 max-w-xl">
            Log Midterm, CT, Attendance, Assignment, and Presentation marks to see exactly how much
            you need in the Final to lock in your target grade—100% free with unlimited courses.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-semibold hover:opacity-90 transition-opacity self-start sm:self-auto flex-shrink-0 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" /> Add Course
        </button>
      </div>

      {courses.length === 0 ? (
        <div className="glass-card p-10 text-center space-y-3">
          <Target className="w-10 h-10 text-text-muted mx-auto" />
          <h2 className="text-base font-semibold text-text-primary">No courses tracked yet</h2>
          <p className="text-xs text-text-secondary max-w-md mx-auto">
            Add your courses for this semester and update your marks after every quiz or midterm.
          </p>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-semibold hover:bg-amber-300 transition-colors"
          >
            <Plus className="w-4 h-4" /> Add Your First Course
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {courses.map((course) => {
            const calc = calculateMarksTarget(course.components, course.targetGrade, course.finalMax);
            return (
              <div key={course.id} className="glass-card p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-text-primary truncate">
                      {course.name}
                    </h3>
                    <div className="flex flex-wrap items-center gap-2 mt-1">
                      <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-primary/15 text-accent">
                        Target: {course.targetGrade} ({calc.targetMinMarks}+)
                      </span>
                      <span
                        className={`text-xs font-semibold inline-flex items-center gap-1 tabular-nums ${
                          calc.achievable ? "text-success" : "text-danger"
                        }`}
                      >
                        {calc.achievable ? (
                          <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                        )}
                        {calc.alreadySecured
                          ? "Target secured!"
                          : calc.achievable
                            ? `Need ${calc.requiredFinalMarks}/${calc.finalMax} in Final`
                            : `Not achievable (best: ${calc.bestPossibleGrade})`}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(course)}
                      aria-label={`Edit ${course.name}`}
                      className="p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-card-hover"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteCourse(course)}
                      aria-label={`Delete ${course.name}`}
                      className="p-1.5 rounded-lg text-text-muted hover:text-danger hover:bg-danger/10"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* 6-component mini grid */}
                <div className="grid grid-cols-2 min-[400px]:grid-cols-3 gap-2">
                  {COMPONENT_LABELS.map(({ key, label }) => {
                    const comp = course.components[key];
                    return (
                      <div
                        key={key}
                        className="p-2 sm:p-2.5 min-w-0 rounded-xl bg-bg-dark/50 border border-border text-center"
                      >
                        <p className="text-[10px] uppercase tracking-normal sm:tracking-wider text-text-muted truncate">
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

                {/* Footer summary */}
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pt-2 border-t border-border text-xs tabular-nums">
                  <span className="text-text-secondary">
                    Pre-Final:{" "}
                    <strong className="text-text-primary font-mono">
                      {calc.nonFinalObtained} / {calc.nonFinalTotal}
                    </strong>
                  </span>
                  <span className="text-text-muted">
                    Max possible:{" "}
                    <strong className="text-text-primary">{calc.maxPossibleTotal}%</strong> (
                    {calc.bestPossibleGrade})
                  </span>
                </div>
              </div>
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
            className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl bg-bg-card border border-border p-4 sm:p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-text-primary">
                {editingId ? "Edit Course Marks" : "Track New Course"}
              </h2>
              <button
                type="button"
                aria-label="Close marks modal"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-text-muted hover:text-text-primary"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <label className="block">
                <span className="text-xs text-text-muted">Course Name / Code</span>
                <input
                  type="text"
                  required
                  value={courseName}
                  onChange={(e) => setCourseName(e.target.value)}
                  placeholder="e.g. CSE261 — Data Structures"
                  className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs text-text-muted">Target Grade</span>
                  <select
                    value={targetGrade}
                    onChange={(e) => setTargetGrade(e.target.value as SeuGradeLetter)}
                    className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent"
                  >
                    {GRADING_SCALE.filter((g) => g.grade !== "F").map((g) => (
                      <option key={g.grade} value={g.grade}>
                        {g.grade} ({g.minMarks}+ marks · {g.point.toFixed(2)})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="text-xs text-text-muted">Final Exam Weight</span>
                  <select
                    value={finalMax}
                    onChange={(e) => handleFinalMaxChange(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent"
                  >
                    <option value={30}>30 Marks (70 Pre-Final)</option>
                    <option value={40}>40 Marks (60 Pre-Final)</option>
                  </select>
                </label>
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap justify-between gap-2 text-xs text-text-muted tabular-nums">
                  <span>Assessment Components</span>
                  <span className={totalMismatch ? "text-warning font-semibold" : "text-success"}>
                    Sum: {livePreview.nonFinalTotal} / {expectedNonFinal}
                  </span>
                </div>
                {totalMismatch && (
                  <p className="text-[11px] text-warning bg-warning/10 border border-warning/25 rounded-lg px-2.5 py-1.5">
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
                    className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-center text-xs bg-bg-dark/45 p-2.5 rounded-xl border border-border"
                  >
                    <span className="col-span-2 sm:col-span-4 font-medium text-text-primary">
                      {label}
                    </span>
                    <label className="col-span-1 sm:col-span-4 flex flex-col min-[380px]:flex-row min-[380px]:items-center gap-1 min-[380px]:gap-1.5 min-w-0">
                      <span className="text-[10px] text-text-muted flex-shrink-0">Got</span>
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
                        className="w-full min-w-0 rounded-lg bg-bg-card border border-border px-2 py-1 text-text-primary font-mono"
                      />
                    </label>
                    <label className="col-span-1 sm:col-span-4 flex flex-col min-[380px]:flex-row min-[380px]:items-center gap-1 min-[380px]:gap-1.5 min-w-0">
                      <span className="text-[10px] text-text-muted flex-shrink-0">Out of</span>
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
                        className="w-full min-w-0 rounded-lg bg-bg-card border border-border px-2 py-1 text-text-primary font-mono"
                      />
                    </label>
                  </div>
                  );
                })}
              </div>

              {/* Live Calculation Preview */}
              <div
                className={`p-3.5 rounded-xl border text-xs tabular-nums ${
                  livePreview.achievable
                    ? "bg-success/10 border-success/30 text-success"
                    : "bg-danger/10 border-danger/30 text-danger"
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
                  className="px-4 py-2 rounded-xl border border-border text-xs font-medium text-text-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-semibold hover:bg-amber-300 transition-colors"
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
            className="w-full max-w-sm max-h-[90dvh] overflow-y-auto rounded-2xl bg-bg-card border border-border p-5 space-y-4 shadow-2xl"
          >
            <h3 className="text-base font-bold text-text-primary">Remove Course Marks?</h3>
            <p className="text-xs text-text-secondary">
              Delete <strong>{confirmDeleteCourse.name}</strong> from your saved semester tracker?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteCourse(null)}
                className="px-4 py-2 rounded-xl border border-border text-xs text-text-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="px-4 py-2 rounded-xl bg-danger text-white text-xs font-bold"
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
