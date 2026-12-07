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
      <div className="border border-gray-800 bg-[#0d1323] p-3.5 rounded-sm flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            {rankedCount > 0 ? (
              <>
                <span className="text-xs font-bold text-amber-400">
                  Routine #{activeIndex + 1} of {rankedCount}
                  {totalFound > rankedCount ? ` (top ${rankedCount} of ${totalFound})` : ""}
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded-sm border border-cyan-500/40 bg-cyan-500/10 text-cyan-300 uppercase tracking-wider whitespace-nowrap">
                  {SORT_LABELS[sortMode]}
                </span>
              </>
            ) : (
              <span className="text-xs text-gray-400">
                {hasSections
                  ? "Manual Selection — click Build & Rank to optimize"
                  : "Paste UMS table or load sample data to begin"}
              </span>
            )}
          </div>

          {/* Prev / Next + Export / Bookmark / Compare */}
          <div className="flex flex-wrap items-center gap-1.5 no-print">
            {rankedCount > 1 && (
              <div className="flex items-center border border-gray-700 rounded-sm overflow-hidden mr-1">
                <button
                  type="button"
                  onClick={onPrev}
                  aria-label="Previous routine"
                  className="px-2 py-1.5 bg-[#0a0f1c] hover:bg-amber-500/15 text-gray-300 hover:text-amber-400 transition-colors"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="px-2 py-1 text-[11px] text-gray-400 bg-[#0d1323] border-x border-gray-700">
                  {activeIndex + 1}/{rankedCount}
                </span>
                <button
                  type="button"
                  onClick={onNext}
                  aria-label="Next routine"
                  className="px-2 py-1.5 bg-[#0a0f1c] hover:bg-amber-500/15 text-gray-300 hover:text-amber-400 transition-colors"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <button
              type="button"
              disabled={!hasSections}
              onClick={onToggleBookmark}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold rounded-sm border transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                isBookmarked
                  ? "bg-amber-500/20 border-amber-500/60 text-amber-300"
                  : "bg-[#0a0f1c] border-gray-700 text-gray-300 hover:border-amber-500/50 hover:text-amber-400"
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
              className={`inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-bold rounded-sm border transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                isSlotA
                  ? "bg-blue-500/25 border-blue-400 text-blue-300"
                  : "bg-[#0a0f1c] border-gray-700 text-gray-300 hover:border-blue-400/50"
              }`}
              title="Assign to Compare Slot A"
            >
              <GitCompareArrows className="w-3 h-3" /> A
            </button>

            <button
              type="button"
              disabled={!hasSections}
              onClick={() => onAssignCompare("B")}
              className={`inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-bold rounded-sm border transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                isSlotB
                  ? "bg-purple-500/25 border-purple-400 text-purple-300"
                  : "bg-[#0a0f1c] border-gray-700 text-gray-300 hover:border-purple-400/50"
              }`}
              title="Assign to Compare Slot B"
            >
              <GitCompareArrows className="w-3 h-3" /> B
            </button>

            <button
              type="button"
              disabled={!hasSections}
              onClick={onExportPng}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold rounded-sm border border-gray-700 bg-[#0a0f1c] text-gray-300 hover:border-emerald-500/50 hover:text-emerald-400 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              title="Download weekly routine as PNG image"
            >
              <Download className="w-3.5 h-3.5" /> PNG
            </button>

            <button
              type="button"
              disabled={!hasSections}
              onClick={onPrint}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold rounded-sm border border-gray-700 bg-[#0a0f1c] text-gray-300 hover:border-cyan-500/50 hover:text-cyan-400 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              title="Print or Save as PDF"
            >
              <Printer className="w-3.5 h-3.5" /> PDF
            </button>
          </div>
        </div>

        {/* Stat pills */}
        {hasSections && (
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-2 pt-2 border-t border-gray-800/80 text-[11px]">
            <div className="bg-[#0a0f1c] border border-gray-800 px-2.5 py-1.5 rounded-sm min-w-0">
              <div className="text-[9px] uppercase tracking-widest text-gray-500">Campus Days</div>
              <div className="font-bold text-gray-200 mt-0.5">
                {metrics.activeDays.length}{" "}
                <span className="text-[10px] font-normal text-gray-500">
                  ({metrics.activeDays.join(", ")})
                </span>
              </div>
            </div>
            <div className="bg-[#0a0f1c] border border-gray-800 px-2.5 py-1.5 rounded-sm min-w-0">
              <div className="text-[9px] uppercase tracking-widest text-gray-500">Daily Window</div>
              <div className="font-bold text-gray-200 mt-0.5">
                {minutesToClock(metrics.earliestStart)}–{minutesToClock(metrics.latestEnd)}
              </div>
            </div>
            <div className="bg-[#0a0f1c] border border-gray-800 px-2.5 py-1.5 rounded-sm min-w-0">
              <div className="text-[9px] uppercase tracking-widest text-gray-500">Max Gap</div>
              <div className="font-bold text-gray-200 mt-0.5">
                {metrics.maxGapMinutes}m{" "}
                <span className="text-[10px] font-normal text-gray-500">
                  (total {metrics.totalGapMinutes}m)
                </span>
              </div>
            </div>
            <div className="bg-[#0a0f1c] border border-gray-800 px-2.5 py-1.5 rounded-sm min-w-0">
              <div className="text-[9px] uppercase tracking-widest text-gray-500">Credits</div>
              <div className="font-bold text-amber-400 mt-0.5">
                {metrics.totalCredits}{" "}
                <span className="text-[10px] font-normal text-gray-500">
                  ({currentSections.length} courses)
                </span>
              </div>
            </div>
            <div className="bg-[#0a0f1c] border border-gray-800 px-2.5 py-1.5 rounded-sm col-span-2 sm:col-span-1 min-w-0">
              <div className="text-[9px] uppercase tracking-widest text-gray-500">Match Score</div>
              <div className="font-bold text-cyan-300 mt-0.5">
                {activeRoutine ? activeRoutine.score : "Manual"}
                {activeRoutine && activeRoutine.favouriteHits > 0 && (
                  <span className="text-[10px] font-normal text-amber-400 ml-1">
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
        <div className="border border-amber-500/35 bg-amber-500/10 text-amber-300 px-3.5 py-2.5 rounded-sm text-xs flex items-start gap-2 no-print">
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
