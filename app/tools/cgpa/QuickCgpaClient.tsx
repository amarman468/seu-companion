"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Calculator, Plus, Trash2, RotateCcw, Sparkles, ArrowRight } from "lucide-react";
import { toast } from "sonner";
import {
  CREDIT_OPTIONS,
  GRADING_SCALE,
  VALID_TRANSCRIPT_GRADES,
  calculateGPA,
  getGradePoint,
  isNonGpaGrade,
} from "@/lib/constants";
import { getCgpaRemark } from "@/lib/academic-tools";

interface QuickCourseRow {
  id: string;
  name: string;
  credits: number;
  grade: string;
}

const STORAGE_KEY = "seu_quick_cgpa_v1";

const INITIAL_ROWS: QuickCourseRow[] = [
  { id: "c1", name: "CSE141", credits: 3, grade: "A" },
  { id: "c2", name: "MAT141", credits: 3, grade: "A-" },
  { id: "c3", name: "ENG101", credits: 3, grade: "B+" },
  { id: "c4", name: "CSE162 Lab", credits: 1.5, grade: "A+" },
];

export function QuickCgpaClient() {
  const [rows, setRows] = useState<QuickCourseRow[]>(INITIAL_ROWS);
  const [prevCgpa, setPrevCgpa] = useState("");
  const [prevCredits, setPrevCredits] = useState("");
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === "object") {
          if (Array.isArray(parsed.rows) && parsed.rows.length > 0) {
            const validGrades = new Set<string>(VALID_TRANSCRIPT_GRADES);
            const validRows = parsed.rows
              .filter((r: unknown): r is Record<string, unknown> => Boolean(r && typeof r === "object"))
              .map((r: Record<string, unknown>, idx: number) => ({
                id: typeof r.id === "string" && r.id ? r.id : `c-${idx}`,
                name: typeof r.name === "string" ? r.name : "",
                credits:
                  typeof r.credits === "number" && Number.isFinite(r.credits)
                    ? Math.max(0, Math.min(12, r.credits))
                    : 3,
                grade:
                  typeof r.grade === "string" && validGrades.has(r.grade.toUpperCase())
                    ? r.grade.toUpperCase()
                    : "A",
              }));
            // eslint-disable-next-line react-hooks/set-state-in-effect
            if (validRows.length > 0) setRows(validRows);
          }
          if (typeof parsed.prevCgpa === "string") setPrevCgpa(parsed.prevCgpa);
          if (typeof parsed.prevCredits === "string") setPrevCredits(parsed.prevCredits);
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
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ rows, prevCgpa, prevCredits }));
    } catch {
      // Ignore storage errors
    }
  }, [rows, prevCgpa, prevCredits, hydrated]);

  useEffect(() => {
    if (!confirmClearOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setConfirmClearOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [confirmClearOpen]);

  const semesterGpa = calculateGPA(
    rows.map((r) => ({
      courseName: r.name,
      credits: r.credits,
      grade: r.grade,
      gradePoint: getGradePoint(r.grade),
    }))
  );

  const semesterCredits = rows.reduce(
    (s, r) => (isNonGpaGrade(r.grade) ? s : s + Math.max(0, r.credits)),
    0
  );
  const semesterPoints = rows.reduce(
    (s, r) => (isNonGpaGrade(r.grade) ? s : s + Math.max(0, r.credits) * getGradePoint(r.grade)),
    0
  );

  const hasPriorBoth = prevCgpa.trim() !== "" && prevCredits.trim() !== "";
  const hasPriorPartial = (prevCgpa.trim() !== "") !== (prevCredits.trim() !== "");
  const pCgpa = hasPriorBoth ? Math.max(0, Math.min(4, parseFloat(prevCgpa) || 0)) : 0;
  const pCreds = hasPriorBoth ? Math.max(0, parseFloat(prevCredits) || 0) : 0;
  const totalCredits = Number((pCreds + semesterCredits).toFixed(2));
  const cumulativeCgpa =
    totalCredits > 0 ? Number(((pCgpa * pCreds + semesterPoints) / totalCredits).toFixed(2)) : 0;

  const remarkInfo = getCgpaRemark(cumulativeCgpa);

  const addRow = () => {
    setRows((prev) => [
      ...prev,
      { id: `c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, name: "", credits: 3, grade: "A" },
    ]);
  };

  const updateRow = (id: string, patch: Partial<QuickCourseRow>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const removeRow = (id: string) => {
    setRows((prev) => (prev.length > 1 ? prev.filter((r) => r.id !== id) : prev));
  };

  const resetAll = () => {
    setRows([{ id: `c-${Date.now()}`, name: "", credits: 3, grade: "A" }]);
    setPrevCgpa("");
    setPrevCredits("");
    setConfirmClearOpen(false);
    toast.info("Cleared CGPA calculator.");
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-accent mb-2">
            <Calculator className="w-3.5 h-3.5" /> Official SEU UGC 4.00 Scale · No Sign-In Required
          </span>
          <h1 className="text-2xl sm:text-4xl font-bold">SEU CGPA Calculator</h1>
          <p className="text-sm text-text-secondary mt-1 max-w-xl">
            Calculate semester GPA &amp; cumulative CGPA instantly. Saved automatically on this device.
          </p>
        </div>
        <Link
          href="/dashboard/cgpa"
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-accent/15 border border-accent/30 text-xs font-semibold text-accent hover:bg-accent/20 transition-colors self-start sm:self-auto flex-shrink-0 whitespace-nowrap"
        >
          <Sparkles className="w-3.5 h-3.5 flex-shrink-0" />
          UMS Screenshot OCR &amp; Cloud Sync
          <ArrowRight className="w-3.5 h-3.5 flex-shrink-0" />
        </Link>
      </div>

      {/* Live Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        <div className="glass-card p-3 sm:p-5 min-w-0">
          <p className="text-[11px] uppercase tracking-wider text-text-muted font-medium">
            Cumulative CGPA
          </p>
          <p className="text-2xl min-[360px]:text-3xl sm:text-4xl font-bold font-mono tabular-nums gradient-text mt-1">
            {totalCredits > 0 ? cumulativeCgpa.toFixed(2) : "—"}
          </p>
          <p className="text-xs text-text-secondary mt-1">
            {totalCredits > 0 ? `${remarkInfo.letter} · ${remarkInfo.remark}` : "No GPA credits yet"}
          </p>
        </div>
        <div className="glass-card p-3 sm:p-5 min-w-0">
          <p className="text-[11px] uppercase tracking-wider text-text-muted font-medium">
            This Semester GPA
          </p>
          <p className="text-2xl min-[360px]:text-3xl sm:text-4xl font-bold font-mono tabular-nums text-text-primary mt-1">
            {semesterCredits > 0 ? semesterGpa.toFixed(2) : "—"}
          </p>
          <p className="text-xs text-text-secondary mt-1">
            {Number(semesterCredits.toFixed(2))} GPA credits
          </p>
        </div>
        <div className="glass-card p-3 sm:p-5 min-w-0">
          <p className="text-[11px] uppercase tracking-wider text-text-muted font-medium">
            Total Credits
          </p>
          <p className="text-2xl min-[360px]:text-3xl sm:text-4xl font-bold font-mono tabular-nums text-text-primary mt-1">
            {totalCredits}
          </p>
          <p className="text-xs text-text-secondary mt-1">
            {pCreds > 0
              ? `${Number(pCreds.toFixed(2))} prior + ${Number(semesterCredits.toFixed(2))} new`
              : "Current semester"}
          </p>
        </div>
        <div className="glass-card p-3 sm:p-5 min-w-0">
          <p className="text-[11px] uppercase tracking-wider text-text-muted font-medium">
            Semester Quality Points
          </p>
          <p className="text-2xl min-[360px]:text-3xl sm:text-4xl font-bold font-mono tabular-nums text-text-primary mt-1">
            {semesterPoints.toFixed(2)}
          </p>
          <p className="text-xs text-text-secondary mt-1">This semester (Cr × GP)</p>
        </div>
      </div>

      {/* Prior CGPA (Optional) */}
      <div className="glass-card p-4 sm:p-5">
        <h2 className="text-sm font-semibold text-text-primary mb-3">
          Previous Academic Record (Optional — for Cumulative CGPA)
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block">
            <span className="text-xs text-text-muted">Previous CGPA (0.00 – 4.00)</span>
            <input
              type="number"
              step="0.01"
              min="0"
              max="4"
              value={prevCgpa}
              onChange={(e) => setPrevCgpa(e.target.value)}
              placeholder="e.g. 3.45"
              className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent"
            />
          </label>
          <label className="block">
            <span className="text-xs text-text-muted">Completed Credits Before This Semester</span>
            <input
              type="number"
              step="0.5"
              min="0"
              max="200"
              value={prevCredits}
              onChange={(e) => setPrevCredits(e.target.value)}
              placeholder="e.g. 60"
              className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent"
            />
          </label>
        </div>
        {hasPriorPartial && (
          <p className="text-[11px] text-warning mt-2">
            Enter both Previous CGPA and Completed Credits to include your prior academic record.
          </p>
        )}
      </div>

      {/* Courses Table */}
      <div className="glass-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-text-primary">Current Semester Courses</h2>
          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs text-text-muted hover:text-danger hover:border-danger/40 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Clear All
            </button>
            <button
              type="button"
              onClick={addRow}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-semibold hover:opacity-90 transition-opacity whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" /> Add Course
            </button>
          </div>
        </div>

        <div className="space-y-2.5">
          {rows.map((row, idx) => {
            const gp = getGradePoint(row.grade);
            const contrib = isNonGpaGrade(row.grade) ? 0 : row.credits * gp;
            return (
              <div
                key={row.id}
                className="grid grid-cols-2 md:grid-cols-12 gap-2 items-center p-2.5 rounded-xl bg-bg-dark/45 border border-border"
              >
                <input
                  type="text"
                  value={row.name}
                  onChange={(e) => updateRow(row.id, { name: e.target.value })}
                  placeholder={`Course ${idx + 1} (optional)`}
                  className="col-span-2 md:col-span-5 w-full min-w-0 rounded-lg bg-bg-card border border-border px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
                />
                <select
                  aria-label="Course credits"
                  value={row.credits}
                  onChange={(e) => updateRow(row.id, { credits: parseFloat(e.target.value) })}
                  className="col-span-1 md:col-span-2 w-full min-w-0 rounded-lg bg-bg-card border border-border px-2.5 py-2 text-sm text-text-primary focus:outline-none focus:border-accent"
                >
                  {CREDIT_OPTIONS.map((c) => (
                    <option key={c} value={c}>
                      {c} cr
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Course grade"
                  value={row.grade}
                  onChange={(e) => updateRow(row.id, { grade: e.target.value })}
                  className="col-span-1 md:col-span-2 w-full min-w-0 rounded-lg bg-bg-card border border-border px-2.5 py-2 text-sm text-text-primary focus:outline-none focus:border-accent"
                >
                  {VALID_TRANSCRIPT_GRADES.map((g) => (
                    <option key={g} value={g}>
                      {g} {isNonGpaGrade(g) ? "(Non-GPA)" : `(${getGradePoint(g).toFixed(2)})`}
                    </option>
                  ))}
                </select>
                <div className="col-span-1 md:col-span-2 md:text-right pr-1 min-w-0">
                  <p className="text-xs font-mono font-semibold text-accent">
                    {isNonGpaGrade(row.grade) ? "Non-GPA" : `${contrib.toFixed(2)} pts`}
                  </p>
                  <p className="text-[10px] text-text-muted">
                    {isNonGpaGrade(row.grade) ? "Excluded" : `GP ${gp.toFixed(2)}`}
                  </p>
                </div>
                <div className="col-span-1 flex justify-end">
                  <button
                    type="button"
                    onClick={() => removeRow(row.id)}
                    disabled={rows.length <= 1}
                    aria-label="Remove course"
                    className="p-1.5 rounded-lg text-text-muted hover:text-danger disabled:opacity-30 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Reference UGC Scale */}
      <div className="glass-card p-4 sm:p-5">
        <h3 className="text-xs font-bold uppercase tracking-wider text-text-muted mb-3">
          Official SEU / Bangladesh UGC Grading Scale
        </h3>
        <div className="grid grid-cols-2 min-[480px]:grid-cols-3 md:grid-cols-5 gap-2">
          {GRADING_SCALE.map((g) => (
            <div
              key={g.grade}
              className="flex items-center justify-between gap-1 px-2.5 sm:px-3 py-2 rounded-lg bg-bg-dark/45 border border-border text-xs"
            >
              <span className="font-bold text-text-primary">{g.grade}</span>
              <span className="font-mono text-accent">{g.point.toFixed(2)}</span>
              <span className="text-[10px] text-text-muted">
                {g.minMarks}-{g.maxMarks}%
              </span>
            </div>
          ))}
        </div>
      </div>
      {/* Clear Confirmation Modal */}
      {confirmClearOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Clear All Courses"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
          onClick={() => setConfirmClearOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm max-h-[90dvh] overflow-y-auto rounded-2xl bg-bg-card border border-border p-5 space-y-4 shadow-2xl"
          >
            <h3 className="text-base font-bold text-text-primary">Clear All Courses?</h3>
            <p className="text-xs text-text-secondary">
              This resets all courses and your previous CGPA entry on this device.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmClearOpen(false)}
                className="px-4 py-2 rounded-xl border border-border text-xs text-text-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={resetAll}
                className="px-4 py-2 rounded-xl bg-danger text-white text-xs font-bold"
              >
                Clear All
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
