"use client";

import { useState, useEffect } from "react";
import { Target, Plus, Trash2, Edit3, CheckCircle2, AlertTriangle, X } from "lucide-react";
import { GRADING_SCALE } from "@/lib/constants";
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

const STORAGE_KEY = "seu_marks_tracker_v1";

const COMPONENT_LABELS: Array<{ key: keyof CourseMarksComponents; label: string }> = [
  { key: "midterm", label: "Midterm" },
  { key: "ct", label: "CT / Quiz" },
  { key: "attendance", label: "Attendance" },
  { key: "assignment", label: "Assignment" },
  { key: "presentation", label: "Presentation" },
  { key: "classPerformance", label: "Class Perf." },
];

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

export function MarksTrackerClient() {
  const [courses, setCourses] = useState<TrackedMarksCourse[]>(SAMPLE_COURSES);
  const [hydrated, setHydrated] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Form state
  const [courseName, setCourseName] = useState("");
  const [targetGrade, setTargetGrade] = useState<SeuGradeLetter>("A+");
  const [finalMax, setFinalMax] = useState(30);
  const [components, setComponents] = useState<CourseMarksComponents>(DEFAULT_MARKS_COMPONENTS);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        // eslint-disable-next-line react-hooks/set-state-in-effect
        if (Array.isArray(parsed)) setCourses(parsed);
      }
    } catch {
      // Ignore storage errors
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(courses));
    } catch {
      // Ignore storage errors
    }
  }, [courses, hydrated]);

  const openCreate = () => {
    setEditingId(null);
    setCourseName("");
    setTargetGrade("A+");
    setFinalMax(30);
    setComponents(structuredClone(DEFAULT_MARKS_COMPONENTS));
    setModalOpen(true);
  };

  const openEdit = (course: TrackedMarksCourse) => {
    setEditingId(course.id);
    setCourseName(course.name);
    setTargetGrade(course.targetGrade);
    setFinalMax(course.finalMax);
    setComponents(structuredClone(course.components));
    setModalOpen(true);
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
      components,
    };

    setCourses((prev) =>
      editingId ? prev.map((c) => (c.id === editingId ? entry : c)) : [entry, ...prev]
    );
    setModalOpen(false);
  };

  const removeCourse = (id: string) => {
    setCourses((prev) => prev.filter((c) => c.id !== id));
  };

  const livePreview = calculateMarksTarget(components, targetGrade, finalMax);
  const expectedNonFinal = 100 - finalMax;

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-accent mb-2">
            <Target className="w-3.5 h-3.5" /> SEU Assessment &amp; Final Exam Target Calculator
          </span>
          <h1 className="text-2xl sm:text-4xl font-bold">Semester Marks Tracker</h1>
          <p className="text-sm text-text-secondary mt-1">
            Log Midterm, CT, Attendance, Assignment, and Presentation marks to see exactly how much
            you need in the Final to lock in your target grade.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-accent text-slate-950 text-xs font-semibold hover:opacity-90 transition-opacity self-start sm:self-auto"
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
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-slate-950 text-xs font-semibold"
          >
            <Plus className="w-4 h-4" /> Add Your First Course
          </button>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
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
                        className={`text-xs font-semibold inline-flex items-center gap-1 ${
                          calc.achievable ? "text-success" : "text-danger"
                        }`}
                      >
                        {calc.achievable ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5" />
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
                      onClick={() => removeCourse(course.id)}
                      aria-label={`Delete ${course.name}`}
                      className="p-1.5 rounded-lg text-text-muted hover:text-danger hover:bg-danger/10"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* 6-component mini grid */}
                <div className="grid grid-cols-3 gap-2">
                  {COMPONENT_LABELS.map(({ key, label }) => {
                    const comp = course.components[key];
                    return (
                      <div
                        key={key}
                        className="p-2.5 rounded-xl bg-bg-dark/50 border border-border text-center"
                      >
                        <p className="text-[10px] uppercase tracking-wider text-text-muted truncate">
                          {label}
                        </p>
                        <p className="text-sm font-mono font-bold text-text-primary mt-0.5">
                          {comp.obtained}
                          <span className="text-text-muted font-normal">/{comp.total}</span>
                        </p>
                      </div>
                    );
                  })}
                </div>

                {/* Footer summary */}
                <div className="flex items-center justify-between pt-2 border-t border-border text-xs">
                  <span className="text-text-secondary">
                    Pre-Final:{" "}
                    <strong className="text-text-primary font-mono">
                      {calc.nonFinalObtained} / {calc.nonFinalTotal}
                    </strong>
                  </span>
                  <span className="text-text-muted">
                    Max possible: <strong className="text-text-primary">{calc.maxPossibleTotal}%</strong> (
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
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl bg-bg-card border border-border p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-text-primary">
                {editingId ? "Edit Course Marks" : "Track New Course"}
              </h2>
              <button
                type="button"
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

              <div className="grid grid-cols-2 gap-3">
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
                    onChange={(e) => setFinalMax(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent"
                  >
                    <option value={30}>30 Marks (70 Pre-Final)</option>
                    <option value={40}>40 Marks (60 Pre-Final)</option>
                  </select>
                </label>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between text-xs text-text-muted">
                  <span>Assessment Components</span>
                  <span
                    className={
                      livePreview.nonFinalTotal > expectedNonFinal
                        ? "text-warning font-semibold"
                        : ""
                    }
                  >
                    Sum: {livePreview.nonFinalTotal} / {expectedNonFinal}
                  </span>
                </div>
                {COMPONENT_LABELS.map(({ key, label }) => (
                  <div
                    key={key}
                    className="grid grid-cols-12 gap-2 items-center text-xs bg-bg-dark/45 p-2 rounded-xl border border-border"
                  >
                    <span className="col-span-4 font-medium text-text-primary">{label}</span>
                    <label className="col-span-4 flex items-center gap-1.5">
                      <span className="text-[10px] text-text-muted">Got</span>
                      <input
                        type="number"
                        min={0}
                        max={components[key].total}
                        step="0.5"
                        value={components[key].obtained}
                        onChange={(e) => {
                          const val = Math.max(0, parseFloat(e.target.value) || 0);
                          setComponents((prev) => ({
                            ...prev,
                            [key]: { ...prev[key], obtained: val },
                          }));
                        }}
                        className="w-full rounded-lg bg-bg-card border border-border px-2 py-1 text-text-primary font-mono"
                      />
                    </label>
                    <label className="col-span-4 flex items-center gap-1.5">
                      <span className="text-[10px] text-text-muted">Out of</span>
                      <input
                        type="number"
                        min={0}
                        max={70}
                        step="0.5"
                        value={components[key].total}
                        onChange={(e) => {
                          const val = Math.max(0, parseFloat(e.target.value) || 0);
                          setComponents((prev) => ({
                            ...prev,
                            [key]: {
                              total: val,
                              obtained: Math.min(prev[key].obtained, val),
                            },
                          }));
                        }}
                        className="w-full rounded-lg bg-bg-card border border-border px-2 py-1 text-text-primary font-mono"
                      />
                    </label>
                  </div>
                ))}
              </div>

              {/* Live Calculation Preview */}
              <div
                className={`p-3.5 rounded-xl border text-xs ${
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
                  className="px-5 py-2 rounded-xl bg-accent text-slate-950 text-xs font-semibold"
                >
                  Save Course
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
