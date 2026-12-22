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
      className="fixed inset-0 z-[60] flex justify-end bg-black/65 backdrop-blur-sm no-print"
      onClick={onClose}
    >
      <div
        className="modal-surface rounded-none sm:rounded-l-2xl border-y-0 border-r-0 w-full max-w-md h-dvh pt-safe pb-safe pr-safe flex flex-col font-sans text-text-primary overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-border/80 bg-bg-sidebar/80 flex items-center justify-between gap-2 flex-shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-400 to-amber-500 text-slate-950 flex items-center justify-center flex-shrink-0 shadow-xs">
              <Bookmark className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex items-center gap-2">
              <h3 className="text-sm font-bold text-text-primary truncate">Saved Routines</h3>
              <span className="studio-pill font-mono tabular-nums">{savedRoutines.length}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close saved routines drawer"
            className="p-2 rounded-xl text-text-muted hover:text-text-primary hover:bg-bg-card transition-colors duration-150"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-3">
          {savedRoutines.length === 0 ? (
            <div className="text-center text-xs text-text-muted py-12 border border-dashed border-border/80 bg-bg-sidebar/40 rounded-2xl px-5 space-y-2">
              <div className="w-11 h-11 rounded-2xl bg-accent/12 text-accent flex items-center justify-center mx-auto">
                <Bookmark className="w-5 h-5" />
              </div>
              <p className="text-sm font-semibold text-text-primary">No saved routines yet</p>
              <p className="leading-relaxed">
                Click <span className="text-accent font-semibold">Bookmark</span> above the
                timetable to save candidate routines on this device.
              </p>
            </div>
          ) : (
            savedRoutines.map((rec) => {
              const m = computeMetrics(rec.sections);
              const isA = compareSlotAId === rec.id;
              const isB = compareSlotBId === rec.id;
              return (
                <div
                  key={rec.id}
                  className="studio-card p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-text-primary truncate">{rec.label}</div>
                      <div className="text-[11px] font-mono tabular-nums text-text-secondary mt-0.5">
                        {rec.sections.length} courses · {m.totalCredits} cr · {m.activeDays.length}{" "}
                        days ({m.activeDays.join(", ")})
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-text-muted mt-0.5">
                        Window {minutesToClock(m.earliestStart)}–{minutesToClock(m.latestEnd)} · Max
                        gap {m.maxGapMinutes}m
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDelete(rec.id)}
                      aria-label={`Delete ${rec.label}`}
                      className="p-1.5 rounded-lg flex-shrink-0 text-text-muted hover:text-danger hover:bg-danger/10 transition-colors duration-150"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {rec.sections.map((s) => (
                      <span
                        key={s.id}
                        className="text-[10px] font-mono px-2 py-0.5 bg-bg-sidebar/70 border border-border/80 text-text-primary rounded-md"
                      >
                        {s.courseCode}.{s.section}{" "}
                        <span className="text-text-muted">[{s.facultyInitials}]</span>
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
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-[11px] font-bold bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 hover:opacity-95 rounded-xl transition-opacity duration-150 shadow-xs"
                    >
                      <Upload className="w-3.5 h-3.5" /> Load
                    </button>
                    <button
                      type="button"
                      onClick={() => onAssignCompare("A", rec)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold rounded-xl border transition-colors duration-150 ${
                        isA
                          ? "bg-sky-500/18 border-sky-500/50 text-sky-600 dark:text-sky-300"
                          : "bg-bg-card border-border/80 text-text-secondary hover:border-sky-500/40 hover:text-text-primary"
                      }`}
                    >
                      <GitCompareArrows className="w-3 h-3" /> Set A
                    </button>
                    <button
                      type="button"
                      onClick={() => onAssignCompare("B", rec)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold rounded-xl border transition-colors duration-150 ${
                        isB
                          ? "bg-violet-500/18 border-violet-500/50 text-violet-600 dark:text-violet-300"
                          : "bg-bg-card border-border/80 text-text-secondary hover:border-violet-500/40 hover:text-text-primary"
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
