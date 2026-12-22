"use client";

import {
  Bookmark,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  Download,
  GitCompareArrows,
  Info,
  Printer,
} from "lucide-react";
import { ParsedSection } from "@/lib/routine-parser";
import {
  computeMetrics,
  minutesToClock,
  RankedRoutine,
  routineId,
  SortMode,
} from "@/lib/routine-ranking";

interface RoutineStatsProps {
  activeRoutine: RankedRoutine | null;
  currentSections: ParsedSection[];
  rankedCount: number;
  totalFound: number;
  activeIndex: number;
  sortMode: SortMode;
  notices: string[];
  onPrev: () => void;
  onNext: () => void;
  isBookmarked: boolean;
  onToggleBookmark: () => void;
  onExportPng: () => void;
  onPrint: () => void;
  compareSlotAId: string | null;
  compareSlotBId: string | null;
  onAssignCompare: (slot: "A" | "B") => void;
}

const SORT_LABELS: Record<SortMode, string> = {
  best: "Best Match",
  smallest_gap: "Smallest Gap",
  finish_early: "Finish Early",
  fewest_days: "Fewest Days",
};

export function RoutineStats({
  activeRoutine,
  currentSections,
  rankedCount,
  totalFound,
  activeIndex,
  sortMode,
  notices,
  onPrev,
  onNext,
  isBookmarked,
  onToggleBookmark,
  onExportPng,
  onPrint,
  compareSlotAId,
  compareSlotBId,
  onAssignCompare,
}: RoutineStatsProps) {
  const metrics = activeRoutine?.metrics ?? computeMetrics(currentSections);
  const currentId = routineId(currentSections);
  const isSlotA = currentId.length > 0 && compareSlotAId === currentId;
  const isSlotB = currentId.length > 0 && compareSlotBId === currentId;
  const hasSections = currentSections.length > 0;

  return (
    <div className="space-y-3">
      {/* Ranked routine navigation & quick actions */}
      <div className="studio-card bg-none bg-[#0f1726] border-slate-800/90 p-3.5 sm:p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            {rankedCount > 0 ? (
              <>
                <span className="text-xs font-bold text-amber-400 font-mono tabular-nums">
                  Routine #{activeIndex + 1} of {rankedCount}
                  {totalFound > rankedCount ? ` (top ${rankedCount} of ${totalFound})` : ""}
                </span>
                <span className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full border border-cyan-500/40 bg-cyan-500/12 text-cyan-300 uppercase tracking-wider whitespace-nowrap">
                  {SORT_LABELS[sortMode]}
                </span>
              </>
            ) : (
              <span className="text-xs text-slate-400">
                {hasSections
                  ? "Manual Selection — click Build & Rank to optimize"
                  : "Paste UMS table or load sample data to begin"}
              </span>
            )}
          </div>

          {/* Prev / Next + Export / Bookmark / Compare */}
          <div className="flex flex-wrap items-center gap-1.5 no-print">
            {rankedCount > 1 && (
              <div className="flex items-center border border-slate-700/80 rounded-xl overflow-hidden mr-1 bg-[#0b1220]">
                <button
                  type="button"
                  onClick={onPrev}
                  aria-label="Previous routine"
                  className="px-2 py-1.5 hover:bg-amber-500/15 text-slate-300 hover:text-amber-300 transition-colors duration-150"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="px-2.5 py-1 text-[11px] font-mono tabular-nums text-slate-300 bg-[#0f1726] border-x border-slate-700/80">
                  {activeIndex + 1}/{rankedCount}
                </span>
                <button
                  type="button"
                  onClick={onNext}
                  aria-label="Next routine"
                  className="px-2 py-1.5 hover:bg-amber-500/15 text-slate-300 hover:text-amber-300 transition-colors duration-150"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <button
              type="button"
              disabled={!hasSections}
              onClick={onToggleBookmark}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold rounded-xl border transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed ${
                isBookmarked
                  ? "bg-amber-500/18 border-amber-400/60 text-amber-300"
                  : "bg-[#0b1220] border-slate-700/80 text-slate-300 hover:border-amber-500/50 hover:text-amber-300"
              }`}
              title={isBookmarked ? "Remove bookmark" : "Bookmark this routine"}
            >
              {isBookmarked ? (
                <BookmarkCheck className="w-3.5 h-3.5" />
              ) : (
                <Bookmark className="w-3.5 h-3.5" />
              )}
              {isBookmarked ? "Saved" : "Bookmark"}
            </button>

            <button
              type="button"
              disabled={!hasSections}
              onClick={() => onAssignCompare("A")}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold rounded-xl border transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed ${
                isSlotA
                  ? "bg-sky-500/20 border-sky-400 text-sky-300"
                  : "bg-[#0b1220] border-slate-700/80 text-slate-300 hover:border-sky-400/50 hover:text-sky-300"
              }`}
              title="Assign to Compare Slot A"
            >
              <GitCompareArrows className="w-3 h-3" /> A
            </button>

            <button
              type="button"
              disabled={!hasSections}
              onClick={() => onAssignCompare("B")}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold rounded-xl border transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed ${
                isSlotB
                  ? "bg-violet-500/20 border-violet-400 text-violet-300"
                  : "bg-[#0b1220] border-slate-700/80 text-slate-300 hover:border-violet-400/50 hover:text-violet-300"
              }`}
              title="Assign to Compare Slot B"
            >
              <GitCompareArrows className="w-3 h-3" /> B
            </button>

            <button
              type="button"
              disabled={!hasSections}
              onClick={onExportPng}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold rounded-xl border border-slate-700/80 bg-[#0b1220] text-slate-300 hover:border-emerald-500/50 hover:text-emerald-300 transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed"
              title="Download weekly routine as PNG image"
            >
              <Download className="w-3.5 h-3.5" /> PNG
            </button>

            <button
              type="button"
              disabled={!hasSections}
              onClick={onPrint}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold rounded-xl border border-slate-700/80 bg-[#0b1220] text-slate-300 hover:border-cyan-500/50 hover:text-cyan-300 transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed"
              title="Print or Save as PDF"
            >
              <Printer className="w-3.5 h-3.5" /> PDF
            </button>
          </div>
        </div>

        {/* Stat pills */}
        {hasSections && (
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-2 pt-3 border-t border-slate-800/80 text-[11px]">
            <div className="bg-[#0b1220] border border-slate-800/80 px-3 py-2 rounded-xl min-w-0">
              <div className="text-[9px] font-semibold uppercase tracking-widest text-slate-400">
                Campus Days
              </div>
              <div className="font-bold font-mono tabular-nums text-slate-100 mt-0.5 truncate">
                {metrics.activeDays.length}{" "}
                <span className="text-[10px] font-normal text-slate-400">
                  ({metrics.activeDays.join(", ")})
                </span>
              </div>
            </div>
            <div className="bg-[#0b1220] border border-slate-800/80 px-3 py-2 rounded-xl min-w-0">
              <div className="text-[9px] font-semibold uppercase tracking-widest text-slate-400">
                Daily Window
              </div>
              <div className="font-bold font-mono tabular-nums text-slate-100 mt-0.5 truncate">
                {minutesToClock(metrics.earliestStart)}–{minutesToClock(metrics.latestEnd)}
              </div>
            </div>
            <div className="bg-[#0b1220] border border-slate-800/80 px-3 py-2 rounded-xl min-w-0">
              <div className="text-[9px] font-semibold uppercase tracking-widest text-slate-400">
                Max Gap
              </div>
              <div className="font-bold font-mono tabular-nums text-slate-100 mt-0.5 truncate">
                {metrics.maxGapMinutes}m{" "}
                <span className="text-[10px] font-normal text-slate-400">
                  (total {metrics.totalGapMinutes}m)
                </span>
              </div>
            </div>
            <div className="bg-[#0b1220] border border-slate-800/80 px-3 py-2 rounded-xl min-w-0">
              <div className="text-[9px] font-semibold uppercase tracking-widest text-slate-400">
                Credits
              </div>
              <div className="font-bold font-mono tabular-nums text-amber-300 mt-0.5 truncate">
                {metrics.totalCredits}{" "}
                <span className="text-[10px] font-normal text-slate-400">
                  ({currentSections.length} courses)
                </span>
              </div>
            </div>
            <div className="bg-[#0b1220] border border-slate-800/80 px-3 py-2 rounded-xl col-span-2 sm:col-span-1 min-w-0">
              <div className="text-[9px] font-semibold uppercase tracking-widest text-slate-400">
                Match Score
              </div>
              <div className="font-bold font-mono tabular-nums text-cyan-300 mt-0.5 truncate">
                {activeRoutine ? activeRoutine.score : "Manual"}
                {activeRoutine && activeRoutine.favouriteHits > 0 && (
                  <span className="text-[10px] font-normal text-amber-300 ml-1">
                    ★{activeRoutine.favouriteHits}
                  </span>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Fallback notices */}
      {notices.length > 0 && (
        <div className="border border-amber-500/35 bg-amber-500/10 text-amber-300 px-3.5 py-2.5 rounded-xl text-xs flex items-start gap-2 no-print">
          <Info className="w-4 h-4 flex-shrink-0 mt-0.5 text-amber-400" />
          <div className="space-y-1">
            {notices.map((n, i) => (
              <div key={i}>{n}</div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
