"use client";

import { useEffect } from "react";
import { Bookmark, GitCompareArrows, Trash2, X, Upload } from "lucide-react";
import { ParsedSection } from "@/lib/routine-parser";
import { computeMetrics, minutesToClock } from "@/lib/routine-ranking";
import { acquireBodyScrollLock } from "@/lib/scroll-lock";

export interface SavedRoutineRecord {
  id: string;
  label: string;
  sections: ParsedSection[];
}

interface SavedRoutinesProps {
  open: boolean;
  onClose: () => void;
  savedRoutines: SavedRoutineRecord[];
  compareSlotAId: string | null;
  compareSlotBId: string | null;
  onLoad: (record: SavedRoutineRecord) => void;
  onDelete: (id: string) => void;
  onAssignCompare: (slot: "A" | "B", record: SavedRoutineRecord) => void;
}

export function SavedRoutines({
  open,
  onClose,
  savedRoutines,
  compareSlotAId,
  compareSlotBId,
  onLoad,
  onDelete,
  onAssignCompare,
}: SavedRoutinesProps) {
  useEffect(() => {
    if (!open) return;
    const releaseLock = acquireBodyScrollLock();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      releaseLock();
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Saved Routines"
      className="fixed inset-0 z-[60] flex justify-end bg-black/70 backdrop-blur-xs no-print"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#0d1323] border-l border-gray-800 h-dvh pt-safe pb-safe pr-safe flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 border-b border-gray-800 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-2 text-amber-400 font-bold text-sm tracking-wider">
            <Bookmark className="w-4 h-4" /> SAVED ROUTINES ({savedRoutines.length})
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close saved routines drawer"
            className="p-2 rounded-sm text-gray-400 hover:text-white hover:bg-gray-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-3">
          {savedRoutines.length === 0 ? (
            <div className="text-center text-xs text-gray-500 py-12 border border-dashed border-gray-800 rounded-sm px-4">
              No saved routines yet. Click <span className="text-amber-400">Bookmark</span> above
              the timetable to save candidate routines on this device.
            </div>
          ) : (
            savedRoutines.map((rec) => {
              const m = computeMetrics(rec.sections);
              const isA = compareSlotAId === rec.id;
              const isB = compareSlotBId === rec.id;
              return (
                <div
                  key={rec.id}
                  className="border border-gray-800 bg-[#0a0f1c] rounded-sm p-3 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-gray-200 truncate">{rec.label}</div>
                      <div className="text-[10px] text-gray-500 mt-0.5">
                        {rec.sections.length} courses · {m.totalCredits} cr · {m.activeDays.length}{" "}
                        days ({m.activeDays.join(", ")})
                      </div>
                      <div className="text-[10px] text-gray-400 mt-0.5">
                        Window {minutesToClock(m.earliestStart)}–{minutesToClock(m.latestEnd)} · Max
                        gap {m.maxGapMinutes}m
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDelete(rec.id)}
                      aria-label={`Delete ${rec.label}`}
                      className="p-1.5 flex-shrink-0 text-gray-500 hover:text-red-400 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1">
                    {rec.sections.map((s) => (
                      <span
                        key={s.id}
                        className="text-[10px] px-1.5 py-0.5 bg-[#0d1323] border border-gray-800 text-gray-300 rounded-sm"
                      >
                        {s.courseCode}.{s.section}{" "}
                        <span className="text-gray-500">[{s.facultyInitials}]</span>
                      </span>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        onLoad(rec);
                        onClose();
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-[11px] font-bold bg-amber-500/15 border border-amber-500/50 text-amber-400 hover:bg-amber-500/25 rounded-sm transition-colors"
                    >
                      <Upload className="w-3 h-3" /> Load
                    </button>
                    <button
                      type="button"
                      onClick={() => onAssignCompare("A", rec)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold rounded-sm border transition-colors ${
                        isA
                          ? "bg-blue-500/25 border-blue-400 text-blue-300"
                          : "bg-[#0d1323] border-gray-700 text-gray-300 hover:border-blue-400/50"
                      }`}
                    >
                      <GitCompareArrows className="w-3 h-3" /> Set A
                    </button>
                    <button
                      type="button"
                      onClick={() => onAssignCompare("B", rec)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold rounded-sm border transition-colors ${
                        isB
                          ? "bg-purple-500/25 border-purple-400 text-purple-300"
                          : "bg-[#0d1323] border-gray-700 text-gray-300 hover:border-purple-400/50"
                      }`}
                    >
                      <GitCompareArrows className="w-3 h-3" /> Set B
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
