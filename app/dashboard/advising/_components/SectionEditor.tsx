"use client";

import { useEffect, useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { ParsedSection, ParsedSlot, timeToMinutes } from "@/lib/routine-parser";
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

    const initials = (facultyInitials.trim() || "TBA").toUpperCase();
    const name = facultyName.trim() || initials;
    const parsedCredits = parseFloat(credits);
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
      credits: Number.isFinite(parsedCredits) ? parsedCredits : 3,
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
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 modal-safe backdrop-blur-xs no-print"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[90dvh] overflow-y-auto bg-[#0d1323] border border-gray-700 rounded-md shadow-2xl p-4 sm:p-5 space-y-4 text-xs"
      >
        <div className="flex items-center justify-between border-b border-gray-800 pb-3">
          <h3 className="text-sm font-bold text-amber-400 tracking-wider uppercase">
            {initialSection ? `Edit ${initialSection.id}` : "Add Course Section"}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close section editor"
            className="p-1 text-gray-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {formError && (
          <div className="border border-red-500/50 bg-red-950/40 text-red-400 px-3 py-2 rounded-sm">
            {formError}
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="col-span-2 min-w-0">
            <label className="block text-[10px] uppercase text-gray-400 mb-1">Course Code *</label>
            <input
              type="text"
              value={courseCode}
              onChange={(e) => setCourseCode(e.target.value)}
              placeholder="CSE261"
              className="w-full bg-[#0a0f1c] border border-gray-700 rounded-sm px-2.5 py-2 text-gray-200 focus:outline-none focus:border-amber-500"
            />
          </div>
          <div>
            <label className="block text-[10px] uppercase text-gray-400 mb-1">Section *</label>
            <input
              type="text"
              value={sectionNum}
              onChange={(e) => setSectionNum(e.target.value)}
              placeholder="1"
              className="w-full bg-[#0a0f1c] border border-gray-700 rounded-sm px-2.5 py-2 text-gray-200 focus:outline-none focus:border-amber-500"
            />
          </div>
          <div>
            <label className="block text-[10px] uppercase text-gray-400 mb-1">Credits</label>
            <input
              type="number"
              step="0.5"
              min="0"
              max="6"
              value={credits}
              onChange={(e) => setCredits(e.target.value)}
              className="w-full bg-[#0a0f1c] border border-gray-700 rounded-sm px-2.5 py-2 text-gray-200 focus:outline-none focus:border-amber-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2 min-w-0">
            <label className="block text-[10px] uppercase text-gray-400 mb-1">Course Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Numerical Methods"
              className="w-full bg-[#0a0f1c] border border-gray-700 rounded-sm px-2.5 py-2 text-gray-200 focus:outline-none focus:border-amber-500"
            />
          </div>
          <div>
            <label className="block text-[10px] uppercase text-gray-400 mb-1">Seats</label>
            <input
              type="number"
              min="0"
              value={seats}
              onChange={(e) => setSeats(e.target.value)}
              placeholder="Optional"
              className="w-full bg-[#0a0f1c] border border-gray-700 rounded-sm px-2.5 py-2 text-gray-200 focus:outline-none focus:border-amber-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[10px] uppercase text-gray-400 mb-1">
              Faculty Initials
            </label>
            <input
              type="text"
              value={facultyInitials}
              onChange={(e) => setFacultyInitials(e.target.value)}
              placeholder="FUZ"
              className="w-full bg-[#0a0f1c] border border-gray-700 rounded-sm px-2.5 py-2 text-gray-200 focus:outline-none focus:border-amber-500"
            />
          </div>
          <div className="sm:col-span-2 min-w-0">
            <label className="block text-[10px] uppercase text-gray-400 mb-1">Faculty Name</label>
            <input
              type="text"
              value={facultyName}
              onChange={(e) => setFacultyName(e.target.value)}
              placeholder="Farhad Uz Zaman"
              className="w-full bg-[#0a0f1c] border border-gray-700 rounded-sm px-2.5 py-2 text-gray-200 focus:outline-none focus:border-amber-500"
            />
          </div>
        </div>

        {/* Slots */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-[10px] uppercase text-gray-400">Class Schedule Slots *</label>
            <button
              type="button"
              onClick={addSlot}
              className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-400 hover:text-amber-300"
            >
              <Plus className="w-3 h-3" /> Add Slot
            </button>
          </div>
          {slots.map((sl, idx) => (
            <div
              key={idx}
              className="bg-[#0a0f1c] p-2.5 border border-gray-800 rounded-sm space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] uppercase tracking-wider text-gray-500 font-bold">
                  Slot #{idx + 1}
                </span>
                <button
                  type="button"
                  disabled={slots.length === 1}
                  onClick={() => removeSlot(idx)}
                  aria-label={`Remove slot ${idx + 1}`}
                  className="inline-flex items-center gap-1 px-1.5 py-1 text-[10px] text-gray-500 hover:text-red-400 disabled:opacity-30"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Remove
                </button>
              </div>
              <div className="grid grid-cols-1 min-[380px]:grid-cols-2 sm:grid-cols-4 gap-2">
                <select
                  value={sl.day}
                  aria-label={`Slot ${idx + 1} day`}
                  onChange={(e) => updateSlot(idx, { day: e.target.value })}
                  className="w-full min-w-0 bg-[#0d1323] border border-gray-700 rounded-sm px-2 py-1.5 text-gray-200"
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
                  className="w-full min-w-0 bg-[#0d1323] border border-gray-700 rounded-sm px-2 py-1.5 text-gray-200"
                />
                <input
                  type="time"
                  value={sl.endTime}
                  aria-label={`Slot ${idx + 1} end time`}
                  onChange={(e) => updateSlot(idx, { endTime: e.target.value })}
                  className="w-full min-w-0 bg-[#0d1323] border border-gray-700 rounded-sm px-2 py-1.5 text-gray-200"
                />
                <input
                  type="text"
                  value={sl.room}
                  aria-label={`Slot ${idx + 1} room`}
                  onChange={(e) => updateSlot(idx, { room: e.target.value })}
                  placeholder="Room"
                  className="w-full min-w-0 bg-[#0d1323] border border-gray-700 rounded-sm px-2 py-1.5 text-gray-200"
                />
              </div>
            </div>
          ))}
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-gray-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-gray-700 text-gray-300 hover:text-white rounded-sm font-bold"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-black rounded-sm font-bold uppercase tracking-wider"
          >
            Save Section
          </button>
        </div>
      </form>
    </div>
  );
}
