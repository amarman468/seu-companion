"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import {
  Calculator,
  Plus,
  Trash2,
  RotateCcw,
  Sparkles,
  ArrowRight,
  Award,
  TrendingUp,
  BookOpen,
  BarChart3,
} from "lucide-react";
import { toast } from "sonner";
import { acquireBodyScrollLock } from "@/lib/scroll-lock";
import {
  CREDIT_OPTIONS,
  GRADING_SCALE,
  VALID_TRANSCRIPT_GRADES,
  calculateGPA,
  getGradePoint,
  isNonGpaGrade,
} from "@/lib/constants";
import { getCgpaRemark } from "@/lib/academic-tools";
import { usePageOverride } from "@/components/studio/StudioContext";
import {
  StudioPageHeader,
  StudioStatCard,
  StudioSection,
} from "@/components/studio/StudioUI";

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
  const page = usePageOverride("/tools/cgpa");
  const isReadOnly = page.isReadOnlyForUser;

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
    const releaseLock = acquireBodyScrollLock();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setConfirmClearOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      releaseLock();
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
    if (isReadOnly) return;
    setRows((prev) => [
      ...prev,
      { id: `c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, name: "", credits: 3, grade: "A" },
    ]);
  };

  const updateRow = (id: string, patch: Partial<QuickCourseRow>) => {
    if (isReadOnly) return;
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const removeRow = (id: string) => {
    if (isReadOnly) return;
    setRows((prev) => (prev.length > 1 ? prev.filter((r) => r.id !== id) : prev));
  };

  const resetAll = () => {
    if (isReadOnly) return;
    setRows([{ id: `c-${Date.now()}`, name: "", credits: 3, grade: "A" }]);
    setPrevCgpa("");
    setPrevCredits("");
    setConfirmClearOpen(false);
    toast.info("Cleared CGPA calculator.");
  };

  return (
    <div className="space-y-5 max-w-5xl mx-auto">
      <StudioPageHeader
        routePath="/tools/cgpa"
        icon={<Calculator className="w-5 h-5" />}
        iconAccent="from-amber-400 to-orange-500"
        title="SEU CGPA Calculator"
        subtitle="Calculate semester GPA & cumulative CGPA instantly using the official Bangladesh UGC 4.00 scale. Saved automatically on this device."
        badge={
          <span className="studio-pill text-accent border-accent/25 bg-accent/10">
            UGC 4.00 Scale
          </span>
        }
        actions={
          <Link
            href="/dashboard/cgpa"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-primary transition-colors duration-150 whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5 text-accent flex-shrink-0" />
            UMS OCR &amp; Cloud Sync
            <ArrowRight className="w-3.5 h-3.5 text-text-muted flex-shrink-0" />
          </Link>
        }
      />

      {/* Live Summary Stat Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StudioStatCard
          icon={<Award className="w-5 h-5" />}
          iconClassName="bg-amber-500/15 text-amber-600 dark:text-amber-400"
          label="Cumulative CGPA"
          value={
            <span className="gradient-text">
              {totalCredits > 0 ? cumulativeCgpa.toFixed(2) : "—"}
            </span>
          }
          hint={
            totalCredits > 0 ? `${remarkInfo.letter} · ${remarkInfo.remark}` : "No GPA credits yet"
          }
        />
        <StudioStatCard
          icon={<TrendingUp className="w-5 h-5" />}
          iconClassName="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
          label="This Semester GPA"
          value={semesterCredits > 0 ? semesterGpa.toFixed(2) : "—"}
          hint={`${Number(semesterCredits.toFixed(2))} GPA credits`}
        />
        <StudioStatCard
          icon={<BookOpen className="w-5 h-5" />}
          iconClassName="bg-sky-500/15 text-sky-700 dark:text-sky-400"
          label="Total Credits"
          value={totalCredits}
          hint={
            pCreds > 0
              ? `${Number(pCreds.toFixed(2))} prior + ${Number(semesterCredits.toFixed(2))} new`
              : "Current semester"
          }
        />
        <StudioStatCard
          icon={<BarChart3 className="w-5 h-5" />}
          iconClassName="bg-violet-500/15 text-violet-700 dark:text-violet-400"
          label="Quality Points"
          value={semesterPoints.toFixed(2)}
          hint="This semester (Cr × GP)"
        />
      </div>

      {/* Prior CGPA (Optional) */}
      <StudioSection
        title="Previous Academic Record"
        subtitle="Optional — combine completed credits with this semester for cumulative CGPA"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <label className="block">
            <span className="text-xs font-medium text-text-secondary">
              Previous CGPA (0.00 – 4.00)
            </span>
            <input
              type="number"
              step="0.01"
              min="0"
              max="4"
              disabled={isReadOnly}
              value={prevCgpa}
              onChange={(e) => setPrevCgpa(e.target.value)}
              placeholder="e.g. 3.45"
              className="studio-input mt-1.5 w-full px-3.5 py-2.5 text-base sm:text-sm font-mono tabular-nums disabled:opacity-55"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-text-secondary">
              Completed Credits Before This Semester
            </span>
            <input
              type="number"
              step="0.5"
              min="0"
              max="200"
              disabled={isReadOnly}
              value={prevCredits}
              onChange={(e) => setPrevCredits(e.target.value)}
              placeholder="e.g. 60"
              className="studio-input mt-1.5 w-full px-3.5 py-2.5 text-base sm:text-sm font-mono tabular-nums disabled:opacity-55"
            />
          </label>
        </div>
        {hasPriorPartial && (
          <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-xl px-3.5 py-2 mt-3">
            Enter both Previous CGPA and Completed Credits to include your prior academic record.
          </p>
        )}
      </StudioSection>

      {/* Courses Table */}
      <StudioSection
        title="Current Semester Courses"
        subtitle="Non-GPA grades (W, I, P, S, U, R) are automatically excluded from GPA credits"
        badge={
          <span className="studio-pill font-mono tabular-nums">
            {rows.length} {rows.length === 1 ? "course" : "courses"}
          </span>
        }
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isReadOnly}
              onClick={() => setConfirmClearOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-bg-card border border-border hover:border-danger/40 hover:text-danger text-xs font-semibold text-text-secondary transition-colors duration-150 disabled:opacity-45 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Clear All
            </button>
            <button
              type="button"
              disabled={isReadOnly}
              onClick={addRow}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold hover:opacity-95 transition-opacity duration-150 disabled:opacity-45 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" /> Add Course
            </button>
          </div>
        }
        bodyClassName="p-4 sm:p-5 space-y-2.5"
      >
        <div className="hidden md:grid md:grid-cols-12 gap-2 px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
          <span className="col-span-5">Course Code / Name</span>
          <span className="col-span-2">Credits</span>
          <span className="col-span-2">Grade</span>
          <span className="col-span-2 text-right">Points</span>
          <span className="col-span-1 text-right">Action</span>
        </div>

        <div className="space-y-2.5">
          {rows.map((row, idx) => {
            const gp = getGradePoint(row.grade);
            const contrib = isNonGpaGrade(row.grade) ? 0 : row.credits * gp;
            return (
              <div
                key={row.id}
                className="grid grid-cols-2 md:grid-cols-12 gap-2.5 items-center p-2.5 sm:p-3 rounded-xl bg-bg-sidebar/50 border border-border/80"
              >
                <input
                  type="text"
                  disabled={isReadOnly}
                  value={row.name}
                  onChange={(e) => updateRow(row.id, { name: e.target.value })}
                  placeholder={`Course ${idx + 1} (optional)`}
                  className="studio-input col-span-2 md:col-span-5 w-full min-w-0 px-3 py-2 text-base sm:text-sm disabled:opacity-55"
                />
                <select
                  aria-label="Course credits"
                  disabled={isReadOnly}
                  value={row.credits}
                  onChange={(e) => updateRow(row.id, { credits: parseFloat(e.target.value) })}
                  className="studio-input col-span-1 md:col-span-2 w-full min-w-0 px-2.5 py-2 text-base sm:text-sm font-mono tabular-nums disabled:opacity-55"
                >
                  {CREDIT_OPTIONS.map((c) => (
                    <option key={c} value={c}>
                      {c} cr
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Course grade"
                  disabled={isReadOnly}
                  value={row.grade}
                  onChange={(e) => updateRow(row.id, { grade: e.target.value })}
                  className="studio-input col-span-1 md:col-span-2 w-full min-w-0 px-2.5 py-2 text-base sm:text-sm font-mono tabular-nums disabled:opacity-55"
                >
                  {VALID_TRANSCRIPT_GRADES.map((g) => (
                    <option key={g} value={g}>
                      {g} {isNonGpaGrade(g) ? "(Non-GPA)" : `(${getGradePoint(g).toFixed(2)})`}
                    </option>
                  ))}
                </select>
                <div className="col-span-1 md:col-span-2 md:text-right pr-1 min-w-0">
                  <p className="text-xs font-mono font-bold tabular-nums text-accent">
                    {isNonGpaGrade(row.grade) ? "Non-GPA" : `${contrib.toFixed(2)} pts`}
                  </p>
                  <p className="text-[11px] text-text-muted font-mono tabular-nums">
                    {isNonGpaGrade(row.grade) ? "Excluded" : `GP ${gp.toFixed(2)}`}
                  </p>
                </div>
                <div className="col-span-1 flex justify-end">
                  <button
                    type="button"
                    onClick={() => removeRow(row.id)}
                    disabled={isReadOnly || rows.length <= 1}
                    aria-label="Remove course"
                    className="p-2 rounded-xl text-text-muted hover:text-danger hover:bg-danger/10 disabled:opacity-30 transition-colors duration-150"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </StudioSection>

      {/* Reference UGC Scale */}
      <StudioSection
        title="Official SEU / Bangladesh UGC Grading Scale"
        subtitle="Standard 4.00 grade point thresholds used across Southeast University"
      >
        <div className="grid grid-cols-2 min-[480px]:grid-cols-3 md:grid-cols-5 gap-2.5">
          {GRADING_SCALE.map((g) => (
            <div
              key={g.grade}
              className="flex items-center justify-between gap-1.5 px-3 py-2.5 rounded-xl bg-bg-sidebar/50 border border-border/80 text-xs"
            >
              <span className="font-bold text-text-primary">{g.grade}</span>
              <span className="font-mono font-semibold tabular-nums text-accent">
                {g.point.toFixed(2)}
              </span>
              <span className="text-[11px] font-mono tabular-nums text-text-muted">
                {g.minMarks}-{g.maxMarks}%
              </span>
            </div>
          ))}
        </div>
      </StudioSection>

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
            className="modal-surface w-full max-w-sm max-h-[90dvh] overflow-y-auto p-5 space-y-4"
          >
            <div className="space-y-1">
              <h3 className="text-base font-bold text-text-primary">Clear All Courses?</h3>
              <p className="text-xs text-text-secondary leading-relaxed">
                This resets all courses and your previous CGPA entry on this device.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmClearOpen(false)}
                className="px-4 py-2 rounded-xl bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-secondary transition-colors duration-150"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={resetAll}
                className="px-4 py-2 rounded-xl bg-danger text-white text-xs font-bold hover:opacity-90 transition-opacity duration-150"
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
