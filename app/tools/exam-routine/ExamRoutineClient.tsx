"use client";

import { useState, useEffect, useMemo } from "react";
import { useSession } from "next-auth/react";
import {
  CalendarCheck,
  Plus,
  Trash2,
  Printer,
  Clock,
  MapPin,
  User,
  Search,
  Download,
  Image as ImageIcon,
  ClipboardPaste,
  Sparkles,
  X,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { downloadExamRoutinePdf, downloadExamRoutinePng } from "@/lib/pdf-export";
import { getClasses } from "@/app/dashboard/routine/actions";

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

function sanitizeLoadedExams(raw: unknown): ExamEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === "object"))
    .map((x, idx) => ({
      id: typeof x.id === "string" && x.id ? x.id : `ex-${idx}`,
      courseCode: typeof x.courseCode === "string" ? x.courseCode : "",
      courseTitle: typeof x.courseTitle === "string" ? x.courseTitle : "",
      date: typeof x.date === "string" ? x.date : "",
      startTime: typeof x.startTime === "string" ? x.startTime : "09:00",
      endTime: typeof x.endTime === "string" ? x.endTime : "11:00",
      room: typeof x.room === "string" ? x.room : "TBA",
      faculty: typeof x.faculty === "string" ? x.faculty : "TBA",
    }))
    .filter((e) => Boolean(e.courseCode && e.date));
}

function parseBulkExamLines(text: string): ExamEntry[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const parsed: ExamEntry[] = [];
  let seq = 0;

  for (const line of lines) {
    // Match lines like: CSE261.2 | Data Structures | 2026-12-20 | 09:00-11:00 | SEU502 | RIC
    // or tab/comma separated UMS copy-paste rows containing a course code & YYYY-MM-DD date
    const codeMatch = line.match(/\b([A-Z]{2,5}\s?\d{3,4}(?:\.\d+)?)\b/i);
    const dateMatch = line.match(/\b(\d{4}-\d{2}-\d{2})\b/);
    if (!codeMatch || !dateMatch) continue;

    const times = [...line.matchAll(/\b(\d{1,2}:\d{2})\b/g)].map((m) =>
      m[1].length === 4 ? `0${m[1]}` : m[1]
    );
    const parts = line.split(/[|\t,]+/).map((p) => p.trim()).filter(Boolean);
    const courseCode = codeMatch[1].replace(/\s+/g, "").toUpperCase();
    const date = dateMatch[1];
    const roomPart = parts.find((p) => /room|seu\d+|lab|\b[a-z]?\d{3,4}\b/i.test(p) && !p.includes(courseCode) && !p.includes(date));
    const titlePart = parts.find(
      (p) =>
        p.length > 4 &&
        !p.toUpperCase().includes(courseCode) &&
        !p.includes(date) &&
        !/^\d{1,2}:\d{2}/.test(p) &&
        p !== roomPart
    );

    parsed.push({
      id: `bulk-${Date.now()}-${seq++}`,
      courseCode,
      courseTitle: titlePart || courseCode,
      date,
      startTime: times[0] || "09:00",
      endTime: times[1] || "11:00",
      room: roomPart ? roomPart.replace(/^room\s*/i, "") : "TBA",
      faculty: "TBA",
    });
  }
  return parsed;
}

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
  const { status } = useSession();
  const [exams, setExams] = useState<ExamEntry[]>([]);
  const [filterInput, setFilterInput] = useState("");
  const [courseChips, setCourseChips] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);

  // Add form
  const [courseCode, setCourseCode] = useState("");
  const [courseTitle, setCourseTitle] = useState("");
  const [date, setDate] = useState("");
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("11:00");
  const [room, setRoom] = useState("");
  const [faculty, setFaculty] = useState("");

  // Bulk paste & routine import
  const [showBulkPaste, setShowBulkPaste] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [importingRoutine, setImportingRoutine] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setExams(sanitizeLoadedExams(JSON.parse(saved)));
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

  const addChipFromInput = (raw: string) => {
    const tokens = raw
      .split(/[,\s]+/)
      .map((t) => t.trim().toUpperCase())
      .filter(Boolean);
    if (tokens.length === 0) return;
    setCourseChips((prev) => Array.from(new Set([...prev, ...tokens])));
    setFilterInput("");
  };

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
    toast.success(`Added ${code} to exam timeline!`);
  };

  const handleBulkImport = () => {
    const items = parseBulkExamLines(bulkText);
    if (items.length === 0) {
      toast.error("No exam rows detected. Include a course code (e.g. CSE261) and YYYY-MM-DD date per line.");
      return;
    }
    setExams((prev) => [...prev, ...items]);
    setBulkText("");
    setShowBulkPaste(false);
    toast.success(`Imported ${items.length} exam slot${items.length === 1 ? "" : "s"}!`);
  };

  const handleImportFromRoutine = async () => {
    setImportingRoutine(true);
    try {
      const res = await getClasses();
      if (!res.data || res.data.length === 0) {
        toast.info("No saved courses in your Class Routine yet.");
        return;
      }
      const uniqueByCode = new Map<string, { code: string; name: string; teacher: string; room: string }>();
      for (const c of res.data) {
        const code = (c.courseCode || c.courseName).trim().toUpperCase();
        if (!uniqueByCode.has(code)) {
          uniqueByCode.set(code, {
            code,
            name: c.courseName,
            teacher: c.teacher || "TBA",
            room: c.room || "TBA",
          });
        }
      }
      const base = new Date();
      let dayOffset = 7;
      const existingCodes = new Set(exams.map((e) => e.courseCode.toUpperCase()));
      const additions: ExamEntry[] = [];
      for (const item of uniqueByCode.values()) {
        if (existingCodes.has(item.code)) continue;
        const d = new Date(base.getTime() + dayOffset * 86400000);
        dayOffset += 2;
        additions.push({
          id: `rt-${Date.now()}-${dayOffset}`,
          courseCode: item.code,
          courseTitle: item.name,
          date: d.toISOString().slice(0, 10),
          startTime: "09:00",
          endTime: "11:00",
          room: item.room,
          faculty: item.teacher,
        });
      }
      if (additions.length === 0) {
        toast.info("All courses from your routine are already on the timeline.");
      } else {
        setExams((prev) => [...prev, ...additions]);
        toast.success(`Imported ${additions.length} courses from your Class Routine — adjust exam dates as needed!`);
      }
    } catch {
      toast.error("Could not load your Class Routine right now.");
    } finally {
      setImportingRoutine(false);
    }
  };

  const removeExam = (id: string) => {
    setExams((prev) => prev.filter((x) => x.id !== id));
    toast.info("Removed exam slot.");
  };

  const filteredFlat = useMemo(() => {
    const q = filterInput.trim().toLowerCase();
    return exams
      .filter((ex) => {
        const matchesChips =
          courseChips.length === 0 ||
          courseChips.some((chip) => ex.courseCode.toUpperCase().includes(chip));
        const matchesText =
          !q ||
          ex.courseCode.toLowerCase().includes(q) ||
          ex.courseTitle.toLowerCase().includes(q) ||
          ex.room.toLowerCase().includes(q) ||
          ex.faculty.toLowerCase().includes(q);
        return matchesChips && matchesText;
      })
      .sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`));
  }, [exams, filterInput, courseChips]);

  const groupedByDate = useMemo(() => {
    const map = new Map<string, ExamEntry[]>();
    for (const ex of filteredFlat) {
      const arr = map.get(ex.date) ?? [];
      arr.push(ex);
      map.set(ex.date, arr);
    }
    return [...map.entries()];
  }, [filteredFlat]);

  const handleExportPng = () => {
    downloadExamRoutinePng(filteredFlat, "SEU Personal Exam Routine");
    toast.success("High-res PNG exam poster downloaded!");
  };

  const handleExportPdf = async () => {
    setExportingPdf(true);
    try {
      await downloadExamRoutinePdf(filteredFlat, "SEU Personal Exam Routine");
      toast.success("Exam routine PDF downloaded!");
    } catch {
      toast.error("Could not generate PDF — try Print.");
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Print-only title */}
      <div className="hidden print:block border-b-2 border-slate-900 pb-3 mb-4">
        <h1 className="text-2xl font-bold text-slate-900">Southeast University — Exam Routine</h1>
        <p className="text-xs text-slate-600">
          {filteredFlat.length} scheduled exam{filteredFlat.length === 1 ? "" : "s"} · Generated with
          SEU Companion
        </p>
      </div>

      <div className="no-print flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-accent mb-2">
            <CalendarCheck className="w-3.5 h-3.5" /> Multi-Course Chips · Free PNG &amp; PDF Export
          </span>
          <h1 className="text-2xl sm:text-4xl font-bold">SEU Exam Routine &amp; Countdown</h1>
          <p className="text-sm text-text-secondary mt-1">
            Add exams manually, bulk paste rows, or import straight from your Class Routine—then
            download a crisp PNG poster or PDF slip 100% free.
          </p>
        </div>
        {filteredFlat.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
            <button
              type="button"
              onClick={handleExportPng}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-border bg-bg-card text-xs font-semibold text-text-primary hover:border-accent"
            >
              <ImageIcon className="w-3.5 h-3.5 text-accent" /> PNG Poster
            </button>
            <button
              type="button"
              disabled={exportingPdf}
              onClick={handleExportPdf}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-accent to-accent-glow text-slate-950 text-xs font-bold hover:opacity-95 disabled:opacity-50"
            >
              {exportingPdf ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              Download PDF
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-border bg-bg-card text-xs font-medium text-text-secondary hover:text-text-primary"
            >
              <Printer className="w-3.5 h-3.5" /> Print
            </button>
          </div>
        )}
      </div>

      {/* Add Exam Form */}
      <form onSubmit={handleAdd} className="no-print glass-card p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-text-primary">Add Exam Slot</h2>
          <div className="flex flex-wrap items-center gap-2">
            {status === "authenticated" && (
              <button
                type="button"
                disabled={importingRoutine}
                onClick={handleImportFromRoutine}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-accent/40 bg-accent/10 text-accent text-xs font-semibold hover:bg-accent/15 disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {importingRoutine ? "Importing..." : "Import My Routine Courses"}
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowBulkPaste((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-bg-dark/60 text-xs font-medium text-text-secondary hover:text-text-primary"
            >
              <ClipboardPaste className="w-3.5 h-3.5" /> Bulk Paste
            </button>
          </div>
        </div>

        {showBulkPaste && (
          <div className="p-3.5 rounded-xl bg-bg-dark/60 border border-border space-y-2.5">
            <p className="text-xs text-text-secondary">
              Paste one exam per line with course code and <code className="font-mono">YYYY-MM-DD</code>{" "}
              date (e.g. <code className="font-mono">CSE261.2 | Data Structures | 2026-12-20 | 09:00-11:00 | SEU502</code>):
            </p>
            <textarea
              rows={4}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={"CSE261.2 | Data Structures | 2026-12-20 | 09:00-11:00 | SEU502\nCSE383.1 | Database Systems | 2026-12-22 | 11:30-13:30 | SEU604"}
              className="w-full rounded-xl bg-bg-card border border-border p-2.5 text-xs font-mono text-text-primary"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowBulkPaste(false)}
                className="px-3 py-1.5 rounded-lg text-xs text-text-muted hover:text-text-primary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleBulkImport}
                className="px-4 py-1.5 rounded-lg bg-accent text-slate-950 text-xs font-bold"
              >
                Parse &amp; Add Rows
              </button>
            </div>
          </div>
        )}

        <div className="grid sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <input
            type="text"
            required
            value={courseCode}
            onChange={(e) => setCourseCode(e.target.value)}
            placeholder="Code (CSE261.2)"
            className="rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-xs font-mono text-text-primary uppercase"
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
          <div className="flex items-center gap-1 min-w-0">
            <input
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              aria-label="Exam start time"
              className="flex-1 min-w-0 rounded-xl bg-bg-dark/60 border border-border px-2 py-2 text-xs text-text-primary"
            />
            <input
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              aria-label="Exam end time"
              className="flex-1 min-w-0 rounded-xl bg-bg-dark/60 border border-border px-2 py-2 text-xs text-text-primary"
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

      {/* Multi-Course Chip Filter Bar */}
      {exams.length > 0 && (
        <div className="no-print space-y-2">
          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-bg-card border border-border px-3 py-2">
            <Search className="w-4 h-4 text-text-muted flex-shrink-0" />
            {courseChips.map((chip) => (
              <span
                key={chip}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-accent/15 border border-accent/30 text-accent text-xs font-mono font-bold"
              >
                {chip}
                <button
                  type="button"
                  aria-label={`Remove filter ${chip}`}
                  onClick={() => setCourseChips((prev) => prev.filter((c) => c !== chip))}
                  className="hover:text-danger"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
            <input
              type="text"
              value={filterInput}
              onChange={(e) => setFilterInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === ",") {
                  e.preventDefault();
                  addChipFromInput(filterInput);
                } else if (e.key === "Backspace" && !filterInput && courseChips.length > 0) {
                  setCourseChips((prev) => prev.slice(0, -1));
                }
              }}
              placeholder="Filter or type codes + Enter/comma for chips (e.g. CSE261, CSE383)..."
              className="flex-1 min-w-[180px] bg-transparent text-xs text-text-primary placeholder:text-text-muted focus:outline-none"
            />
            {(courseChips.length > 0 || filterInput) && (
              <button
                type="button"
                onClick={() => {
                  setCourseChips([]);
                  setFilterInput("");
                }}
                className="text-[11px] text-text-muted hover:text-text-primary"
              >
                Clear
              </button>
            )}
          </div>
        </div>
      )}

      {/* Chronological Timeline */}
      {groupedByDate.length === 0 ? (
        <div className="glass-card p-10 text-center space-y-2">
          <CalendarCheck className="w-10 h-10 text-text-muted mx-auto" />
          <h3 className="text-sm font-semibold text-text-primary">
            {exams.length === 0 ? "No exams scheduled yet" : "No exams match your filters"}
          </h3>
          <p className="text-xs text-text-secondary">
            {exams.length === 0
              ? "Add your midterm or final exam dates above, use Bulk Paste, or import your saved routine."
              : "Clear a course chip or search term to view all scheduled exams."}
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
                <div className="w-16 flex-shrink-0 text-center pt-1 tabular-nums">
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
                        <div className="flex flex-wrap items-center gap-3 text-xs text-text-secondary tabular-nums">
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
