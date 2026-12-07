"use client";

import { useState, useEffect } from "react";
import { Percent, CheckCircle2, AlertTriangle, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { calculateAttendance } from "@/lib/academic-tools";

interface TrackedCourse {
  id: string;
  name: string;
  attended: number;
  total: number;
}

const STORAGE_KEY = "seu_attendance_courses_v1";

export function AttendanceClient() {
  const [attendedStr, setAttendedStr] = useState("18");
  const [totalStr, setTotalStr] = useState("22");
  const [target, setTarget] = useState(75);
  const [courses, setCourses] = useState<TrackedCourse[]>([]);
  const [newCourseName, setNewCourseName] = useState("");
  const [hydrated, setHydrated] = useState(false);

  const total = Math.max(0, parseInt(totalStr, 10) || 0);
  const attended = Math.max(0, Math.min(total, parseInt(attendedStr, 10) || 0));

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const clean = parsed
            .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === "object"))
            .map((x, idx) => ({
              id: typeof x.id === "string" && x.id ? x.id : `att-${idx}`,
              name: typeof x.name === "string" && x.name ? x.name : `Course ${idx + 1}`,
              attended: typeof x.attended === "number" && Number.isFinite(x.attended) ? Math.max(0, Math.floor(x.attended)) : 0,
              total: typeof x.total === "number" && Number.isFinite(x.total) ? Math.max(0, Math.floor(x.total)) : 0,
            }));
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

  const addTrackedCourse = (e: React.FormEvent) => {
    e.preventDefault();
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
    setCourses((prev) =>
      prev.map((c) =>
        c.id === id
          ? { ...c, total: c.total + 1, attended: c.attended + (present ? 1 : 0) }
          : c
      )
    );
  };

  const removeCourse = (id: string) => {
    setCourses((prev) => prev.filter((c) => c.id !== id));
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div>
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-accent mb-2">
          <Percent className="w-3.5 h-3.5" /> SEU 75% Attendance Rule
        </span>
        <h1 className="text-2xl sm:text-4xl font-bold">Attendance Calculator &amp; Tracker</h1>
        <p className="text-sm text-text-secondary mt-1">
          Find out instantly how many classes you can safely miss—or how many consecutive classes
          you need to reach {target}% eligibility.
        </p>
      </div>

      {/* Instant Calculator */}
      <div className="grid lg:grid-cols-5 gap-5">
        <div className="lg:col-span-3 glass-card p-5 space-y-4">
          <h2 className="text-sm font-semibold text-text-primary">Quick Eligibility Check</h2>

          <div className="grid sm:grid-cols-3 gap-3">
            <label className="block">
              <span className="text-xs text-text-muted">Classes Attended</span>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={total}
                value={attendedStr}
                onChange={(e) => setAttendedStr(e.target.value)}
                className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2.5 text-base font-mono font-semibold tabular-nums text-text-primary focus:outline-none focus:border-accent"
              />
            </label>
            <label className="block">
              <span className="text-xs text-text-muted">Total Classes Held</span>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={totalStr}
                onChange={(e) => {
                  setTotalStr(e.target.value);
                  const nextTotal = Math.max(0, parseInt(e.target.value, 10) || 0);
                  if (attended > nextTotal && e.target.value !== "") {
                    setAttendedStr(String(nextTotal));
                  }
                }}
                className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2.5 text-base font-mono font-semibold tabular-nums text-text-primary focus:outline-none focus:border-accent"
              />
            </label>
            <label className="block">
              <span className="text-xs text-text-muted">Required Target (%)</span>
              <select
                value={target}
                onChange={(e) => setTarget(Number(e.target.value))}
                className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2.5 text-base font-semibold text-text-primary focus:outline-none focus:border-accent"
              >
                <option value={75}>75% (SEU Standard)</option>
                <option value={80}>80% (Safe Buffer)</option>
                <option value={85}>85% (High)</option>
                <option value={90}>90% (Full Marks)</option>
              </select>
            </label>
          </div>

          {/* Progress Bar */}
          <div className="space-y-1.5 pt-1">
            <div className="flex justify-between text-xs">
              <span className="text-text-secondary">Current Attendance</span>
              <span className="font-mono font-bold text-text-primary">
                {result.percentage.toFixed(2)}%
              </span>
            </div>
            <div className="h-3 rounded-full bg-bg-dark overflow-hidden relative">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  result.isSafe ? "bg-success" : "bg-danger"
                }`}
                style={{ width: `${Math.min(100, result.percentage)}%` }}
              />
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-accent"
                style={{ left: `${target}%` }}
                title={`${target}% threshold`}
              />
            </div>
            <div className="flex justify-between text-[11px] text-text-muted">
              <span>0%</span>
              <span className="text-accent font-medium">{target}% minimum</span>
              <span>100%</span>
            </div>
          </div>
        </div>

        {/* Verdict Card */}
        <div
          className={`lg:col-span-2 glass-card p-5 flex flex-col justify-between gap-4 border ${
            result.isSafe ? "border-success/30" : "border-danger/30"
          }`}
        >
          <div className="flex items-start gap-3">
            {result.isSafe ? (
              <CheckCircle2 className="w-7 h-7 text-success flex-shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-7 h-7 text-danger flex-shrink-0 mt-0.5" />
            )}
            <div>
              <p className="text-xs uppercase tracking-wider font-semibold text-text-muted">
                {result.isSafe ? "Eligible for Exams" : "Below Minimum"}
              </p>
              <p className="text-3xl font-bold text-text-primary mt-1">
                {result.percentage.toFixed(1)}%
              </p>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-bg-dark/60 border border-border text-sm leading-relaxed">
            {result.total === 0 ? (
              <p className="text-text-secondary">Enter your classes held and attended to calculate.</p>
            ) : result.isSafe ? (
              <p className="text-text-primary">
                You can safely miss{" "}
                <span className="font-bold text-success text-base">
                  {result.safeSkips} {result.safeSkips === 1 ? "class" : "classes"}
                </span>{" "}
                and still stay at or above <strong>{target}%</strong>.
              </p>
            ) : (
              <p className="text-text-primary">
                Attend the next{" "}
                <span className="font-bold text-danger text-base">
                  {result.classesNeeded} consecutive{" "}
                  {result.classesNeeded === 1 ? "class" : "classes"}
                </span>{" "}
                without missing any to reach <strong>{target}%</strong>.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Multi-Course Local Attendance Tracker */}
      <div className="glass-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-text-primary">
              Semester Course Attendance Tracker
            </h2>
            <p className="text-xs text-text-secondary">
              Track attendance per course on this device—tap Present or Absent after every class.
            </p>
          </div>
          <form onSubmit={addTrackedCourse} className="flex gap-2">
            <input
              type="text"
              value={newCourseName}
              onChange={(e) => setNewCourseName(e.target.value)}
              placeholder="e.g. CSE261"
              className="rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent w-40 sm:w-48"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-accent text-slate-950 text-xs font-semibold hover:opacity-90"
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </form>
        </div>

        {courses.length === 0 ? (
          <div className="py-8 text-center text-xs text-text-muted border border-dashed border-border rounded-xl">
            No tracked courses yet. Add your current semester courses above to log attendance daily.
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {courses.map((c) => {
              const stats = calculateAttendance(c.attended, c.total, target);
              return (
                <div
                  key={c.id}
                  className="p-4 rounded-xl bg-bg-dark/50 border border-border space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-text-primary truncate">{c.name}</h3>
                      <p className="text-xs text-text-muted">
                        {c.attended} / {c.total} attended
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`text-xs font-mono font-bold px-2 py-0.5 rounded-full ${
                          stats.isSafe
                            ? "bg-success/15 text-success"
                            : "bg-danger/15 text-danger"
                        }`}
                      >
                        {c.total === 0 ? "—" : `${stats.percentage.toFixed(0)}%`}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeCourse(c.id)}
                        aria-label={`Remove ${c.name}`}
                        className="p-1 text-text-muted hover:text-danger"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-[11px] text-text-secondary">
                    {c.total === 0
                      ? "Log your first class below"
                      : stats.isSafe
                        ? `Can skip ${stats.safeSkips} more`
                        : `Must attend next ${stats.classesNeeded} in a row`}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => markCourse(c.id, true)}
                      className="py-1.5 rounded-lg bg-success/15 text-success hover:bg-success/25 text-xs font-semibold transition-colors"
                    >
                      + Present
                    </button>
                    <button
                      type="button"
                      onClick={() => markCourse(c.id, false)}
                      className="py-1.5 rounded-lg bg-danger/15 text-danger hover:bg-danger/25 text-xs font-semibold transition-colors"
                    >
                      + Absent
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
