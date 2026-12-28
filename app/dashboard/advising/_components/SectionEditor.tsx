"use client";

import { useEffect, useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import {
  checkSlotsConflict,
  ParsedSection,
  ParsedSlot,
  timeToMinutes,
} from "@/lib/routine-parser";
import { WEEK_DAYS } from "@/lib/routine-ranking";
import { normalizeCourseCodeKey } from "@/lib/course-faculty-utils";
import { acquireBodyScrollLock } from "@/lib/scroll-lock";

interface SectionEditorProps {
  initialSection: ParsedSection | null;
  onSave: (section: ParsedSection, previousId?: string) => void;
  onClose: () => void;
}

interface DraftSlot {
  day: string;
  startTime: string;
  endTime: string;
  room: string;
}

export function SectionEditor({ initialSection, onSave, onClose }: SectionEditorProps) {
  const [courseCode, setCourseCode] = useState(initialSection?.courseCode ?? "");
  const [sectionNum, setSectionNum] = useState(initialSection?.section ?? "1");
  const [title, setTitle] = useState(initialSection?.title ?? "");
  const [credits, setCredits] = useState(
    initialSection?.credits !== undefined ? String(initialSection.credits) : "3"
  );
  const [facultyInitials, setFacultyInitials] = useState(initialSection?.facultyInitials ?? "");
  const [facultyName, setFacultyName] = useState(initialSection?.facultyName ?? "");
  const [seats, setSeats] = useState(
    initialSection?.availableSeats !== undefined ? String(initialSection.availableSeats) : ""
  );
  const [slots, setSlots] = useState<DraftSlot[]>(
    initialSection?.slots.length
      ? initialSection.slots.map((s) => ({
          day: s.day,
          startTime: s.startTime,
          endTime: s.endTime,
          room: s.room,
        }))
      : [{ day: "SUN", startTime: "08:30", endTime: "09:50", room: "SEU301" }]
  );
  const [formError, setFormError] = useState("");

  useEffect(() => {
    const releaseLock = acquireBodyScrollLock();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      releaseLock();
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose]);

  const addSlot = () => {
    setSlots((prev) => [
      ...prev,
      { day: "TUE", startTime: "08:30", endTime: "09:50", room: prev[0]?.room || "SEU301" },
    ]);
  };

  const updateSlot = (idx: number, patch: Partial<DraftSlot>) => {
    setSlots((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  const removeSlot = (idx: number) => {
    setSlots((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    const cleanCode = normalizeCourseCodeKey(courseCode);
    const cleanSec = sectionNum.trim().replace(/[^A-Za-z0-9_-]/g, "").toUpperCase();
    if (!cleanCode || !cleanSec) {
      setFormError("Course code and section number are required.");
      return;
    }

    const parsedSlots: ParsedSlot[] = [];
    for (const sl of slots) {
      const startMin = timeToMinutes(sl.startTime);
      const endMin = timeToMinutes(sl.endTime);
      if (!Number.isFinite(startMin) || !Number.isFinite(endMin) || endMin <= startMin) {
        setFormError(`End time must be after start time on ${sl.day}.`);
        return;
      }
      parsedSlots.push({
        day: sl.day.toUpperCase(),
        startTime: sl.startTime,
        endTime: sl.endTime,
        startMin,
        endMin,
        room: sl.room.trim() || "TBA",
      });
    }

    if (parsedSlots.length === 0) {
      setFormError("At least one class slot is required.");
      return;
    }

    for (let i = 0; i < parsedSlots.length; i++) {
      for (let j = i + 1; j < parsedSlots.length; j++) {
        if (checkSlotsConflict(parsedSlots[i], parsedSlots[j])) {
          setFormError(
            `Slots #${i + 1} and #${j + 1} overlap on ${parsedSlots[i].day} (${parsedSlots[i].startTime}–${parsedSlots[i].endTime} vs ${parsedSlots[j].startTime}–${parsedSlots[j].endTime}).`
          );
          return;
        }
      }
    }

    const initials = (facultyInitials.trim() || "TBA").toUpperCase();
    const name = facultyName.trim() || initials;
    const parsedCredits = parseFloat(credits);
    const clampedCredits = Number.isFinite(parsedCredits)
      ? Math.max(0, Math.min(12, parsedCredits))
      : 3;
    const parsedSeats = seats.trim() === "" ? undefined : Math.max(0, parseInt(seats, 10));

    const nextSection: ParsedSection = {
      id: `${cleanCode}.${cleanSec}`,
      courseCode: cleanCode,
      section: cleanSec,
      facultyInitials: initials,
      hasExplicitInitials: Boolean(facultyInitials.trim() && initials !== "TBA"),
      facultyName: name,
      slots: parsedSlots,
      isLocked: initialSection?.isLocked ?? false,
      title: title.trim() || undefined,
      credits: clampedCredits,
      availableSeats: parsedSeats !== undefined && Number.isFinite(parsedSeats) ? parsedSeats : undefined,
      advisingType: initialSection?.advisingType,
    };

    onSave(nextSection, initialSection?.id);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={initialSection ? `Edit ${initialSection.id}` : "Add Course Section"}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/65 modal-safe backdrop-blur-sm no-print"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="modal-surface w-full max-w-xl max-h-[90dvh] flex flex-col overflow-hidden font-sans text-text-primary text-xs"
      >
        <div className="px-4 py-3.5 sm:px-5 border-b border-border/80 bg-bg-sidebar/80 flex items-center justify-between gap-2 flex-shrink-0">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-text-primary tracking-tight truncate">
              {initialSection ? `Edit ${initialSection.id}` : "Add Course Section"}
            </h3>
            <p className="text-[11px] text-text-muted mt-0.5">
              Configure course metadata, faculty, and weekly timetable slots
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close section editor"
            className="p-2 -mr-1 rounded-xl text-text-muted hover:text-text-primary hover:bg-bg-card transition-colors duration-150 flex-shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4">
          {formError && (
            <div
              role="alert"
              className="border border-danger/35 bg-danger/10 text-danger px-3.5 py-2.5 rounded-xl font-medium"
            >
              {formError}
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="col-span-2 min-w-0">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-text-muted mb-1.5">
                Course Code *
              </label>
              <input
                type="text"
                value={courseCode}
                onChange={(e) => setCourseCode(e.target.value)}
                placeholder="CSE261"
                className="studio-input w-full px-3 py-2 text-base sm:text-xs font-mono uppercase"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-text-muted mb-1.5">
                Section *
              </label>
              <input
                type="text"
                value={sectionNum}
                onChange={(e) => setSectionNum(e.target.value)}
                placeholder="1"
                className="studio-input w-full px-3 py-2 text-base sm:text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-text-muted mb-1.5">
                Credits
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                max="12"
                value={credits}
                onChange={(e) => setCredits(e.target.value)}
                className="studio-input w-full px-3 py-2 text-base sm:text-xs font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2 min-w-0">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-text-muted mb-1.5">
                Course Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Numerical Methods"
                className="studio-input w-full px-3 py-2 text-base sm:text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-text-muted mb-1.5">
                Seats
              </label>
              <input
                type="number"
                min="0"
                value={seats}
                onChange={(e) => setSeats(e.target.value)}
                placeholder="Optional"
                className="studio-input w-full px-3 py-2 text-base sm:text-xs font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-text-muted mb-1.5">
                Faculty Initials
              </label>
              <input
                type="text"
                value={facultyInitials}
                onChange={(e) => setFacultyInitials(e.target.value)}
                placeholder="FUZ"
                className="studio-input w-full px-3 py-2 text-base sm:text-xs font-mono uppercase"
              />
            </div>
            <div className="sm:col-span-2 min-w-0">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-text-muted mb-1.5">
                Faculty Name
              </label>
              <input
                type="text"
                value={facultyName}
                onChange={(e) => setFacultyName(e.target.value)}
                placeholder="Farhad Uz Zaman"
                className="studio-input w-full px-3 py-2 text-base sm:text-xs"
              />
            </div>
          </div>

          {/* Slots */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                Class Schedule Slots *
              </label>
              <button
                type="button"
                onClick={addSlot}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-accent/12 border border-accent/25 text-[11px] font-bold text-accent hover:bg-accent/20 transition-colors duration-150"
              >
                <Plus className="w-3 h-3" /> Add Slot
              </button>
            </div>
            {slots.map((sl, idx) => (
              <div
                key={idx}
                className="bg-bg-sidebar/50 p-3 border border-border/80 rounded-xl space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono tabular-nums uppercase tracking-wider text-text-muted font-bold">
                    Slot #{idx + 1}
                  </span>
                  <button
                    type="button"
                    disabled={slots.length === 1}
                    onClick={() => removeSlot(idx)}
                    aria-label={`Remove slot ${idx + 1}`}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-text-muted hover:text-danger hover:bg-danger/10 transition-colors duration-150 disabled:opacity-30 disabled:pointer-events-none"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Remove
                  </button>
                </div>
                <div className="grid grid-cols-1 min-[380px]:grid-cols-2 sm:grid-cols-4 gap-2">
                  <select
                    value={sl.day}
                    aria-label={`Slot ${idx + 1} day`}
                    onChange={(e) => updateSlot(idx, { day: e.target.value })}
                    className="studio-input w-full min-w-0 px-2.5 py-1.5 text-base sm:text-xs font-mono"
                  >
                    {WEEK_DAYS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                  <input
                    type="time"
                    value={sl.startTime}
                    aria-label={`Slot ${idx + 1} start time`}
                    onChange={(e) => updateSlot(idx, { startTime: e.target.value })}
                    className="studio-input w-full min-w-0 px-2.5 py-1.5 text-base sm:text-xs font-mono tabular-nums"
                  />
                  <input
                    type="time"
                    value={sl.endTime}
                    aria-label={`Slot ${idx + 1} end time`}
                    onChange={(e) => updateSlot(idx, { endTime: e.target.value })}
                    className="studio-input w-full min-w-0 px-2.5 py-1.5 text-base sm:text-xs font-mono tabular-nums"
                  />
                  <input
                    type="text"
                    value={sl.room}
                    aria-label={`Slot ${idx + 1} room`}
                    onChange={(e) => updateSlot(idx, { room: e.target.value })}
                    placeholder="Room"
                    className="studio-input w-full min-w-0 px-2.5 py-1.5 text-base sm:text-xs font-mono"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="px-4 py-3.5 sm:px-5 border-t border-border/80 bg-bg-sidebar/70 flex justify-end gap-2 flex-shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-border/80 bg-bg-card text-text-secondary hover:text-text-primary hover:border-border-hover rounded-xl font-semibold transition-colors duration-150"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-5 py-2 bg-gradient-to-r from-amber-400 to-amber-500 hover:opacity-95 text-slate-950 rounded-xl font-bold transition-opacity duration-150 shadow-xs"
          >
            Save Section
          </button>
        </div>
      </form>
    </div>
  );
}
