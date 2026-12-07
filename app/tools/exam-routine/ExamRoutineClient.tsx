"use client";

import { useState, useEffect, useMemo } from "react";
import { CalendarCheck, Plus, Trash2, Printer, Clock, MapPin, User, Search } from "lucide-react";

interface ExamEntry {
  id: string;
  courseCode: string;
  courseTitle: string;
  date: string; // YYYY-MM-DD
  startTime: string;
  endTime: string;
  room: string;
  faculty: string;
}

const STORAGE_KEY = "seu_exam_routine_v1";

function getCountdown(dateStr: string): { label: string; state: "today" | "soon" | "future" | "done" } {
  if (!dateStr) return { label: "TBD", state: "future" };
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(target.getTime())) return { label: "TBD", state: "future" };
  const diffDays = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return { label: "Done", state: "done" };
  if (diffDays === 0) return { label: "Today", state: "today" };
  if (diffDays === 1) return { label: "Tomorrow", state: "soon" };
  return { label: `In ${diffDays} days`, state: diffDays <= 3 ? "soon" : "future" };
}

function formatDateHeading(dateStr: string): { day: string; month: string; weekday: string } {
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return { day: "--", month: "TBD", weekday: "" };
  return {
    day: String(d.getDate()).padStart(2, "0"),
    month: d.toLocaleDateString("en-US", { month: "short" }).toUpperCase(),
    weekday: d.toLocaleDateString("en-US", { weekday: "short" }),
  };
}

export function ExamRoutineClient() {
  const [exams, setExams] = useState<ExamEntry[]>([]);
  const [filter, setFilter] = useState("");
  const [hydrated, setHydrated] = useState(false);

  // Add form
  const [courseCode, setCourseCode] = useState("");
  const [courseTitle, setCourseTitle] = useState("");
  const [date, setDate] = useState("");
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("11:00");
  const [room, setRoom] = useState("");
  const [faculty, setFaculty] = useState("");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        // eslint-disable-next-line react-hooks/set-state-in-effect
        if (Array.isArray(parsed)) setExams(parsed);
      }
    } catch {
      // Ignore storage errors
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(exams));
    } catch {
      // Ignore storage errors
    }
  }, [exams, hydrated]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const code = courseCode.trim().toUpperCase();
    if (!code || !date) return;
    setExams((prev) => [
      ...prev,
      {
        id: `ex-${Date.now()}`,
        courseCode: code,
        courseTitle: courseTitle.trim() || code,
        date,
        startTime,
        endTime,
        room: room.trim() || "TBA",
        faculty: faculty.trim() || "TBA",
      },
    ]);
    setCourseCode("");
    setCourseTitle("");
    setRoom("");
    setFaculty("");
  };

  const removeExam = (id: string) => {
    setExams((prev) => prev.filter((x) => x.id !== id));
  };

  const groupedByDate = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const filtered = exams
      .filter(
        (ex) =>
          !q ||
          ex.courseCode.toLowerCase().includes(q) ||
          ex.courseTitle.toLowerCase().includes(q) ||
          ex.room.toLowerCase().includes(q) ||
          ex.faculty.toLowerCase().includes(q)
      )
      .sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`));

    const map = new Map<string, ExamEntry[]>();
    for (const ex of filtered) {
      const arr = map.get(ex.date) ?? [];
      arr.push(ex);
      map.set(ex.date, arr);
    }
    return [...map.entries()];
  }, [exams, filter]);

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="no-print flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-accent mb-2">
            <CalendarCheck className="w-3.5 h-3.5" /> Chronological Exam Timeline &amp; Countdowns
          </span>
          <h1 className="text-2xl sm:text-4xl font-bold">SEU Exam Routine &amp; Countdown</h1>
          <p className="text-sm text-text-secondary mt-1">
            Build your personal midterm/final exam timeline by course &amp; section, track day
            countdowns, and print an offline exam slip.
          </p>
        </div>
        {exams.length > 0 && (
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-accent text-slate-950 text-xs font-bold hover:opacity-90 self-start sm:self-auto"
          >
            <Printer className="w-4 h-4" /> Print / Save PDF
          </button>
        )}
      </div>

      {/* Add Exam Form */}
      <form onSubmit={handleAdd} className="no-print glass-card p-5 space-y-3">
        <h2 className="text-sm font-semibold text-text-primary">Add Exam Slot</h2>
        <div className="grid sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <input
            type="text"
            required
            value={courseCode}
            onChange={(e) => setCourseCode(e.target.value)}
            placeholder="Code (CSE261.2)"
            className="rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-xs text-text-primary uppercase"
          />
          <input
            type="text"
            value={courseTitle}
            onChange={(e) => setCourseTitle(e.target.value)}
            placeholder="Course Title"
            className="rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-xs text-text-primary sm:col-span-2"
          />
          <input
            type="date"
            required
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-xs text-text-primary"
          />
          <div className="flex items-center gap-1">
            <input
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              aria-label="Exam start time"
              className="w-full rounded-xl bg-bg-dark/60 border border-border px-2 py-2 text-xs text-text-primary"
            />
            <input
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              aria-label="Exam end time"
              className="w-full rounded-xl bg-bg-dark/60 border border-border px-2 py-2 text-xs text-text-primary"
            />
          </div>
          <input
            type="text"
            value={room}
            onChange={(e) => setRoom(e.target.value)}
            placeholder="Room (SEU502)"
            className="rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-xs text-text-primary"
          />
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
          <input
            type="text"
            value={faculty}
            onChange={(e) => setFaculty(e.target.value)}
            placeholder="Faculty Name / Initials (optional)"
            className="rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-xs text-text-primary sm:w-72"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-slate-950 text-xs font-semibold hover:opacity-90"
          >
            <Plus className="w-4 h-4" /> Add to Timeline
          </button>
        </div>
      </form>

      {/* Filter Bar */}
      {exams.length > 0 && (
        <div className="no-print relative max-w-sm">
          <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter exams by code, room, or faculty..."
            className="w-full rounded-xl bg-bg-card border border-border pl-9 pr-3 py-2 text-xs text-text-primary focus:outline-none focus:border-accent"
          />
        </div>
      )}

      {/* Chronological Timeline */}
      {groupedByDate.length === 0 ? (
        <div className="glass-card p-10 text-center space-y-2">
          <CalendarCheck className="w-10 h-10 text-text-muted mx-auto" />
          <h3 className="text-sm font-semibold text-text-primary">No exams scheduled yet</h3>
          <p className="text-xs text-text-secondary">
            Add your midterm or final exam dates above to generate a live countdown timeline.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {groupedByDate.map(([examDate, list]) => {
            const parts = formatDateHeading(examDate);
            const cd = getCountdown(examDate);
            const pillClass =
              cd.state === "today"
                ? "bg-accent text-slate-950 font-bold"
                : cd.state === "soon"
                  ? "bg-danger/15 text-danger border border-danger/30 font-semibold"
                  : cd.state === "done"
                    ? "bg-bg-dark text-text-muted border border-border"
                    : "bg-primary/15 text-accent border border-primary/25 font-medium";

            return (
              <div
                key={examDate}
                className={`flex gap-4 items-start ${cd.state === "done" ? "opacity-60" : ""}`}
              >
                {/* Date Rail */}
                <div className="w-16 flex-shrink-0 text-center pt-1">
                  <div className="text-2xl font-extrabold text-text-primary leading-none">
                    {parts.day}
                  </div>
                  <div className="text-[11px] font-bold text-accent mt-1">{parts.month}</div>
                  <div className="text-[10px] text-text-muted">{parts.weekday}</div>
                </div>

                {/* Vertical Line + Cards */}
                <div className="flex-1 border-l-2 border-border pl-4 space-y-3 pb-2">
                  <span className={`inline-block text-[11px] px-2.5 py-0.5 rounded-full ${pillClass}`}>
                    {cd.label}
                  </span>

                  <div className="grid sm:grid-cols-2 gap-3">
                    {list.map((ex) => (
                      <div key={ex.id} className="glass-card p-4 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-primary/15 text-accent">
                              {ex.courseCode}
                            </span>
                            <h3 className="text-sm font-bold text-text-primary mt-1.5 truncate">
                              {ex.courseTitle}
                            </h3>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeExam(ex.id)}
                            aria-label={`Remove ${ex.courseCode}`}
                            className="no-print p-1 text-text-muted hover:text-danger"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-xs text-text-secondary">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-accent" />
                            {ex.startTime} – {ex.endTime}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-accent" />
                            Room {ex.room}
                          </span>
                          {ex.faculty !== "TBA" && (
                            <span className="inline-flex items-center gap-1">
                              <User className="w-3.5 h-3.5 text-text-muted" />
                              {ex.faculty}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
