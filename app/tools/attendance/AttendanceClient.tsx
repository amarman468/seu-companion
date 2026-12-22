"use client";

import { useState, useEffect } from "react";
import {
  Percent,
  CheckCircle2,
  AlertTriangle,
  Plus,
  Trash2,
  ShieldCheck,
  CalendarCheck,
  BookOpen,
} from "lucide-react";
import { toast } from "sonner";
import { calculateAttendance } from "@/lib/academic-tools";
import { usePageOverride } from "@/components/studio/StudioContext";
import {
  StudioPageHeader,
  StudioStatCard,
  StudioSection,
  StudioEmptyState,
} from "@/components/studio/StudioUI";

interface TrackedCourse {
  id: string;
  name: string;
  attended: number;
  total: number;
}

const STORAGE_KEY = "seu_attendance_courses_v1";
const TARGET_PRESETS = [
  { value: 75, label: "75% Standard" },
  { value: 80, label: "80% Buffer" },
  { value: 85, label: "85% High" },
  { value: 90, label: "90% Full Marks" },
] as const;

export function AttendanceClient() {
  const page = usePageOverride("/tools/attendance");
  const isReadOnly = page.isReadOnlyForUser;

  const [attendedStr, setAttendedStr] = useState("18");
  const [totalStr, setTotalStr] = useState("22");
  const [target, setTarget] = useState(75);
  const [courses, setCourses] = useState<TrackedCourse[]>([]);
  const [newCourseName, setNewCourseName] = useState("");
  const [hydrated, setHydrated] = useState(false);

  const rawAttended = Math.max(0, parseInt(attendedStr, 10) || 0);
  const total = Math.max(0, parseInt(totalStr, 10) || 0);
  const attendedExceedsTotal = total > 0 && rawAttended > total;
  const attended = Math.min(total, rawAttended);

  const formatSafePercent = (pct: number, isSafe: boolean, decimals: number) => {
    const factor = 10 ** decimals;
    // Never round a failing attendance (e.g. 74.67%) up to 75% inside a red badge
    const adjusted = isSafe ? pct : Math.floor(pct * factor) / factor;
    return adjusted.toFixed(decimals);
  };

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const clean = parsed
            .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === "object"))
            .map((x, idx) => {
              const totalVal =
                typeof x.total === "number" && Number.isFinite(x.total)
                  ? Math.max(0, Math.floor(x.total))
                  : 0;
              const rawAttendedVal =
                typeof x.attended === "number" && Number.isFinite(x.attended)
                  ? Math.max(0, Math.floor(x.attended))
                  : 0;
              return {
                id: typeof x.id === "string" && x.id ? x.id : `att-${idx}`,
                name: typeof x.name === "string" && x.name ? x.name : `Course ${idx + 1}`,
                attended: Math.min(totalVal, rawAttendedVal),
                total: totalVal,
              };
            });
          // eslint-disable-next-line react-hooks/set-state-in-effect
          setCourses(clean);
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
      localStorage.setItem(STORAGE_KEY, JSON.stringify(courses));
    } catch {
      // Ignore storage errors
    }
  }, [courses, hydrated]);

  const result = calculateAttendance(attended, total, target);
  const eligibleCoursesCount = courses.filter(
    (c) => c.total > 0 && calculateAttendance(c.attended, c.total, target).isSafe
  ).length;

  const addTrackedCourse = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;
    const trimmed = newCourseName.trim();
    if (!trimmed) return;
    setCourses((prev) => [
      ...prev,
      { id: `att-${Date.now()}`, name: trimmed, attended: 0, total: 0 },
    ]);
    setNewCourseName("");
    toast.success(`Added ${trimmed} to attendance tracker.`);
  };

  const markCourse = (id: string, present: boolean) => {
    if (isReadOnly) return;
    setCourses((prev) =>
      prev.map((c) =>
        c.id === id
          ? { ...c, total: c.total + 1, attended: c.attended + (present ? 1 : 0) }
          : c
      )
    );
  };

  const undoCourse = (id: string, present: boolean) => {
    if (isReadOnly) return;
    setCourses((prev) =>
      prev.map((c) => {
        if (c.id !== id || c.total <= 0) return c;
        if (present) {
          if (c.attended <= 0) return c;
          return { ...c, total: c.total - 1, attended: c.attended - 1 };
        }
        const absences = c.total - c.attended;
        if (absences <= 0) return c;
        return { ...c, total: c.total - 1 };
      })
    );
  };

  const removeCourse = (id: string) => {
    if (isReadOnly) return;
    setCourses((prev) => prev.filter((c) => c.id !== id));
  };

  return (
    <div className="space-y-5 max-w-5xl mx-auto">
      <StudioPageHeader
        routePath="/tools/attendance"
        icon={<Percent className="w-5 h-5" />}
        iconAccent="from-emerald-400 to-teal-500"
        title="Attendance Calculator & Tracker"
        subtitle={`Find out instantly how many classes you can safely skip—or how many consecutive classes you must attend to stay at or above ${target}% eligibility.`}
        badge={
          <span className="studio-pill text-emerald-700 dark:text-emerald-400 border-emerald-500/25 bg-emerald-500/10 font-mono tabular-nums">
            SEU {target}% Rule
          </span>
        }
      />

      {/* Executive Summary Stat Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StudioStatCard
          icon={<Percent className="w-5 h-5" />}
          iconClassName={
            result.total === 0
              ? "bg-bg-sidebar text-text-muted"
              : result.isSafe
                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                : "bg-rose-500/15 text-rose-700 dark:text-rose-400"
          }
          label="Current Rate"
          value={
            result.total === 0
              ? "—"
              : `${formatSafePercent(result.percentage, result.isSafe, 1)}%`
          }
          hint={result.total === 0 ? "Enter classes below" : `${attended} / ${total} attended`}
        />
        <StudioStatCard
          icon={
            result.total > 0 && !result.isSafe ? (
              <AlertTriangle className="w-5 h-5" />
            ) : (
              <ShieldCheck className="w-5 h-5" />
            )
          }
          iconClassName={
            result.total === 0
              ? "bg-bg-sidebar text-text-muted"
              : result.isSafe
                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                : "bg-rose-500/15 text-rose-700 dark:text-rose-400"
          }
          label="Exam Status"
          value={
            result.total === 0
              ? "Pending"
              : result.isSafe
                ? "Eligible"
                : "At Risk"
          }
          hint={`Minimum target: ${target}%`}
        />
        <StudioStatCard
          icon={<CalendarCheck className="w-5 h-5" />}
          iconClassName={
            result.total === 0
              ? "bg-bg-sidebar text-text-muted"
              : result.isSafe
                ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                : "bg-rose-500/15 text-rose-700 dark:text-rose-400"
          }
          label={result.total === 0 || result.isSafe ? "Safe Skips" : "Must Attend"}
          value={
            result.total === 0
              ? "—"
              : result.isSafe
                ? `${result.safeSkips}`
                : `${result.classesNeeded}`
          }
          hint={
            result.total === 0
              ? "No classes logged"
              : result.isSafe
                ? `Without dropping under ${target}%`
                : "Consecutive classes needed"
          }
        />
        <StudioStatCard
          icon={<BookOpen className="w-5 h-5" />}
          iconClassName="bg-sky-500/15 text-sky-700 dark:text-sky-400"
          label="Tracked Courses"
          value={courses.length}
          hint={
            courses.length > 0
              ? `${eligibleCoursesCount} of ${courses.length} eligible`
              : "Saved on this device"
          }
        />
      </div>

      {/* Instant Calculator + Verdict */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 sm:gap-5">
        <StudioSection
          title="Quick Eligibility Check"
          subtitle="Adjust attended classes, total classes held, and target threshold"
          className="lg:col-span-3 min-w-0"
          bodyClassName="p-4 sm:p-5 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-text-secondary">Classes Attended</span>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={total}
                disabled={isReadOnly}
                value={attendedStr}
                onChange={(e) => setAttendedStr(e.target.value)}
                className="studio-input mt-1.5 w-full px-3.5 py-2.5 text-base sm:text-sm font-mono font-semibold tabular-nums disabled:opacity-55"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-text-secondary">Total Classes Held</span>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                disabled={isReadOnly}
                value={totalStr}
                onChange={(e) => setTotalStr(e.target.value)}
                className="studio-input mt-1.5 w-full px-3.5 py-2.5 text-base sm:text-sm font-mono font-semibold tabular-nums disabled:opacity-55"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-text-secondary">Required Target (%)</span>
              <select
                disabled={isReadOnly}
                value={target}
                onChange={(e) => setTarget(Number(e.target.value))}
                className="studio-input mt-1.5 w-full px-3 py-2.5 text-base sm:text-sm font-semibold disabled:opacity-55"
              >
                <option value={75}>75% (SEU Standard)</option>
                <option value={80}>80% (Safe Buffer)</option>
                <option value={85}>85% (High)</option>
                <option value={90}>90% (Full Marks)</option>
              </select>
            </label>
          </div>

          {/* Segmented Quick Target Rail */}
          <div className="flex flex-wrap items-center gap-1.5">
            {TARGET_PRESETS.map((preset) => {
              const active = target === preset.value;
              return (
                <button
                  key={preset.value}
                  type="button"
                  disabled={isReadOnly}
                  onClick={() => setTarget(preset.value)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors duration-150 disabled:opacity-45 ${
                    active
                      ? "bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 border-amber-400"
                      : "bg-bg-card border-border text-text-secondary hover:text-text-primary hover:border-border-hover"
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          {attendedExceedsTotal && (
            <p
              role="alert"
              className="text-xs text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-xl px-3.5 py-2.5"
            >
              Classes attended ({rawAttended}) exceeds total classes held ({total}) — capped at{" "}
              {total}/{total} for calculation.
            </p>
          )}

          {/* Progress Bar */}
          <div className="space-y-2 pt-1">
            <div className="flex justify-between text-xs">
              <span className="text-text-secondary font-medium">Current Attendance</span>
              <span className="font-mono font-bold tabular-nums text-text-primary">
                {total === 0 ? "—" : `${formatSafePercent(result.percentage, result.isSafe, 2)}%`}
              </span>
            </div>
            <div className="h-3 rounded-full bg-bg-input border border-border/80 overflow-hidden relative">
              <div
                className={`h-full rounded-full transition-[width] duration-200 ease-out ${
                  total === 0 ? "bg-border" : result.isSafe ? "bg-success" : "bg-danger"
                }`}
                style={{ width: `${total === 0 ? 0 : Math.min(100, result.percentage)}%` }}
              />
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-accent"
                style={{ left: `${target}%` }}
                title={`${target}% threshold`}
              />
            </div>
            <div className="flex justify-between text-[11px] font-mono tabular-nums text-text-muted">
              <span>0%</span>
              <span className="text-accent font-semibold">{target}% minimum</span>
              <span>100%</span>
            </div>
          </div>
        </StudioSection>

        {/* Verdict Card */}
        <div
          className={`lg:col-span-2 min-w-0 studio-card p-5 flex flex-col justify-between gap-4 border ${
            result.total === 0
              ? "border-border/80"
              : result.isSafe
                ? "border-emerald-500/35"
                : "border-rose-500/35"
          }`}
        >
          <div className="flex items-start gap-3.5">
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center flex-shrink-0 ${
                result.total === 0
                  ? "bg-bg-sidebar text-text-muted"
                  : result.isSafe
                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                    : "bg-rose-500/15 text-rose-700 dark:text-rose-400"
              }`}
            >
              {result.total === 0 ? (
                <Percent className="w-5 h-5" />
              ) : result.isSafe ? (
                <CheckCircle2 className="w-5 h-5" />
              ) : (
                <AlertTriangle className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-[11px] uppercase tracking-wider font-semibold text-text-muted">
                {result.total === 0
                  ? "No Classes Logged"
                  : result.isSafe
                    ? "Eligible for Exams"
                    : "Below Minimum"}
              </p>
              <p className="text-3xl font-bold text-text-primary mt-0.5 font-mono tabular-nums">
                {result.total === 0
                  ? "—"
                  : `${formatSafePercent(result.percentage, result.isSafe, 1)}%`}
              </p>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-bg-sidebar/60 border border-border/80 text-sm leading-relaxed">
            {result.total === 0 ? (
              <p className="text-text-secondary">
                Enter your classes held and attended to see your skip buffer or recovery streak.
              </p>
            ) : result.isSafe ? (
              <p className="text-text-primary">
                You can safely miss{" "}
                <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 text-base tabular-nums">
                  {result.safeSkips} {result.safeSkips === 1 ? "class" : "classes"}
                </span>{" "}
                and still stay at or above <strong className="font-mono tabular-nums">{target}%</strong>.
              </p>
            ) : (
              <p className="text-text-primary">
                Attend the next{" "}
                <span className="font-mono font-bold text-rose-700 dark:text-rose-400 text-base tabular-nums">
                  {result.classesNeeded} consecutive{" "}
                  {result.classesNeeded === 1 ? "class" : "classes"}
                </span>{" "}
                without missing any to reach <strong className="font-mono tabular-nums">{target}%</strong>.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Multi-Course Local Attendance Tracker */}
      <StudioSection
        title="Semester Course Attendance Tracker"
        subtitle="Log Present or Absent after every lecture — automatically saved on this device"
        badge={
          <span className="studio-pill font-mono tabular-nums">
            {courses.length} {courses.length === 1 ? "course" : "courses"}
          </span>
        }
        bodyClassName="p-4 sm:p-5 space-y-4"
      >
        <form onSubmit={addTrackedCourse} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            disabled={isReadOnly}
            value={newCourseName}
            onChange={(e) => setNewCourseName(e.target.value)}
            placeholder="Add course code or name (e.g. CSE261 — Data Structures)"
            className="studio-input px-3.5 py-2.5 text-base sm:text-sm flex-1 min-w-0 disabled:opacity-55"
          />
          <button
            type="submit"
            disabled={isReadOnly || !newCourseName.trim()}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold hover:opacity-95 transition-opacity duration-150 disabled:opacity-45 flex-shrink-0 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" /> Add Course
          </button>
        </form>

        {courses.length === 0 ? (
          <StudioEmptyState
            icon={<Percent className="w-6 h-6" />}
            iconAccent="from-emerald-400 to-teal-500"
            title="No tracked courses yet"
            description="Add your current semester courses above to tap Present or Absent after every class."
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {courses.map((c) => {
              const stats = calculateAttendance(c.attended, c.total, target);
              return (
                <div
                  key={c.id}
                  className="p-4 rounded-xl bg-bg-sidebar/50 border border-border/80 space-y-3 min-w-0 flex flex-col justify-between"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-text-primary truncate">{c.name}</h3>
                        <p className="text-xs font-mono tabular-nums text-text-muted mt-0.5">
                          {c.attended} / {c.total} attended
                        </p>
                      </div>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <span
                          className={`text-xs font-mono font-bold tabular-nums px-2.5 py-0.5 rounded-full border ${
                            c.total === 0
                              ? "bg-bg-card border-border text-text-muted"
                              : stats.isSafe
                                ? "bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-400"
                                : "bg-rose-500/12 border-rose-500/30 text-rose-700 dark:text-rose-400"
                          }`}
                        >
                          {c.total === 0
                            ? "—"
                            : `${formatSafePercent(stats.percentage, stats.isSafe, 0)}%`}
                        </span>
                        <button
                          type="button"
                          disabled={isReadOnly}
                          onClick={() => removeCourse(c.id)}
                          aria-label={`Remove ${c.name}`}
                          className="p-1.5 rounded-lg text-text-muted hover:text-danger hover:bg-danger/10 disabled:opacity-35 transition-colors duration-150"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="h-1.5 rounded-full bg-bg-input overflow-hidden relative">
                      <div
                        className={`h-full rounded-full transition-[width] duration-200 ease-out ${
                          c.total === 0 ? "bg-border" : stats.isSafe ? "bg-success" : "bg-danger"
                        }`}
                        style={{ width: `${c.total === 0 ? 0 : Math.min(100, stats.percentage)}%` }}
                      />
                    </div>

                    <p className="text-xs text-text-secondary">
                      {c.total === 0
                        ? "Log your first class below"
                        : stats.isSafe
                          ? `Can skip ${stats.safeSkips} more`
                          : `Must attend next ${stats.classesNeeded} in a row`}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2 pt-1">
                    <div className="flex gap-1">
                      <button
                        type="button"
                        disabled={isReadOnly}
                        onClick={() => markCourse(c.id, true)}
                        className="flex-1 px-2 py-2 sm:py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/25 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/25 text-xs font-semibold whitespace-nowrap transition-colors duration-150 disabled:opacity-40"
                      >
                        + Present
                      </button>
                      <button
                        type="button"
                        disabled={isReadOnly || c.attended <= 0}
                        onClick={() => undoCourse(c.id, true)}
                        title="Undo 1 Present"
                        aria-label={`Undo 1 present class for ${c.name}`}
                        className="px-2.5 sm:px-2 py-2 sm:py-1.5 rounded-xl bg-bg-card border border-border text-text-muted hover:text-text-primary hover:border-border-hover text-xs font-mono tabular-nums disabled:opacity-30 flex-shrink-0 transition-colors duration-150"
                      >
                        -1
                      </button>
                    </div>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        disabled={isReadOnly}
                        onClick={() => markCourse(c.id, false)}
                        className="flex-1 px-2 py-2 sm:py-1.5 rounded-xl bg-rose-500/15 border border-rose-500/25 text-rose-700 dark:text-rose-400 hover:bg-rose-500/25 text-xs font-semibold whitespace-nowrap transition-colors duration-150 disabled:opacity-40"
                      >
                        + Absent
                      </button>
                      <button
                        type="button"
                        disabled={isReadOnly || c.total - c.attended <= 0}
                        onClick={() => undoCourse(c.id, false)}
                        title="Undo 1 Absent"
                        aria-label={`Undo 1 absent class for ${c.name}`}
                        className="px-2.5 sm:px-2 py-2 sm:py-1.5 rounded-xl bg-bg-card border border-border text-text-muted hover:text-text-primary hover:border-border-hover text-xs font-mono tabular-nums disabled:opacity-30 flex-shrink-0 transition-colors duration-150"
                      >
                        -1
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </StudioSection>
    </div>
  );
}
