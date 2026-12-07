"use client";

import { ArrowLeft, CheckCircle2, GitCompareArrows } from "lucide-react";
import { ParsedSection } from "@/lib/routine-parser";
import { computeMetrics, minutesToClock, RankedRoutine } from "@/lib/routine-ranking";
import { TimetableMatrix } from "./TimetableMatrix";
import { SavedRoutineRecord } from "./SavedRoutines";

export interface CompareOption {
  id: string;
  label: string;
  sections: ParsedSection[];
}

interface CompareViewProps {
  slotA: CompareOption | null;
  slotB: CompareOption | null;
  rankedRoutines: RankedRoutine[];
  savedRoutines: SavedRoutineRecord[];
  courseOrder: string[];
  favouriteFaculty: Record<string, string[]>;
  onSelectSlot: (slot: "A" | "B", option: CompareOption | null) => void;
  onApply: (sections: ParsedSection[]) => void;
  onBack: () => void;
}

export function CompareView({
  slotA,
  slotB,
  rankedRoutines,
  savedRoutines,
  courseOrder,
  favouriteFaculty,
  onSelectSlot,
  onApply,
  onBack,
}: CompareViewProps) {
  // Build unified deduplicated options from saved + generated routines
  const options: CompareOption[] = [];
  const seen = new Set<string>();
  for (const s of savedRoutines) {
    if (seen.has(s.id)) continue;
    seen.add(s.id);
    options.push({ id: s.id, label: `★ Saved: ${s.label}`, sections: s.sections });
  }
  rankedRoutines.forEach((r, idx) => {
    if (seen.has(r.id)) return;
    seen.add(r.id);
    options.push({
      id: r.id,
      label: `Routine #${idx + 1} (${r.metrics.activeDays.length}d · ${r.metrics.maxGapMinutes}m gap)`,
      sections: r.sections,
    });
  });
  for (const assigned of [slotA, slotB]) {
    if (assigned && !seen.has(assigned.id)) {
      seen.add(assigned.id);
      options.unshift(assigned);
    }
  }

  const mA = slotA ? computeMetrics(slotA.sections) : null;
  const mB = slotB ? computeMetrics(slotB.sections) : null;

  const favHits = (sections: ParsedSection[]) =>
    sections.filter((s) => favouriteFaculty[s.courseCode]?.includes(s.facultyInitials)).length;

  const rows =
    mA && mB && slotA && slotB
      ? [
          {
            label: "Campus Days",
            a: `${mA.activeDays.length} (${mA.activeDays.join(", ")})`,
            b: `${mB.activeDays.length} (${mB.activeDays.join(", ")})`,
            better:
              mA.activeDays.length < mB.activeDays.length
                ? "A"
                : mB.activeDays.length < mA.activeDays.length
                  ? "B"
                  : null,
          },
          {
            label: "Total Idle Gap",
            a: `${mA.totalGapMinutes} min`,
            b: `${mB.totalGapMinutes} min`,
            better:
              mA.totalGapMinutes < mB.totalGapMinutes
                ? "A"
                : mB.totalGapMinutes < mA.totalGapMinutes
                  ? "B"
                  : null,
          },
          {
            label: "Longest Single Gap",
            a: `${mA.maxGapMinutes} min`,
            b: `${mB.maxGapMinutes} min`,
            better:
              mA.maxGapMinutes < mB.maxGapMinutes
                ? "A"
                : mB.maxGapMinutes < mA.maxGapMinutes
                  ? "B"
                  : null,
          },
          {
            label: "Daily Window",
            a: `${minutesToClock(mA.earliestStart)} – ${minutesToClock(mA.latestEnd)}`,
            b: `${minutesToClock(mB.earliestStart)} – ${minutesToClock(mB.latestEnd)}`,
            better:
              (mA.latestEnd ?? 9999) < (mB.latestEnd ?? 9999)
                ? "A"
                : (mB.latestEnd ?? 9999) < (mA.latestEnd ?? 9999)
                  ? "B"
                  : null,
          },
          {
            label: "Total Credits",
            a: `${mA.totalCredits}`,
            b: `${mB.totalCredits}`,
            better: null,
          },
          {
            label: "Favourite Faculty Hits",
            a: `${favHits(slotA.sections)}`,
            b: `${favHits(slotB.sections)}`,
            better:
              favHits(slotA.sections) > favHits(slotB.sections)
                ? "A"
                : favHits(slotB.sections) > favHits(slotA.sections)
                  ? "B"
                  : null,
          },
        ]
      : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border border-gray-800 bg-[#0d1323] p-4 rounded-sm">
        <div className="flex items-center gap-2 text-amber-400 font-bold text-sm tracking-wider">
          <GitCompareArrows className="w-4 h-4" /> COMPARE ROUTINES (A vs B)
        </div>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold border border-gray-700 text-gray-300 hover:border-amber-500/60 hover:text-amber-400 rounded-sm transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Planner
        </button>
      </div>

      {/* Slot selectors */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {(["A", "B"] as const).map((slotKey) => {
          const current = slotKey === "A" ? slotA : slotB;
          const accent =
            slotKey === "A"
              ? "border-blue-500/40 text-blue-300"
              : "border-purple-500/40 text-purple-300";
          return (
            <div
              key={slotKey}
              className={`border ${accent} bg-[#0d1323] p-3.5 sm:p-4 rounded-sm space-y-3 min-w-0`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-widest">
                  Routine {slotKey}
                </span>
                {current && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onApply(current.sections);
                        onBack();
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold bg-emerald-600 hover:bg-emerald-500 text-white rounded-sm transition-colors"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Use Routine {slotKey}
                    </button>
                    <button type="button" onClick={() => onSelectSlot(slotKey, null)} className="text-[11px] text-gray-400 hover:text-white">Clear</button>
                  </div>
                )}
              </div>

              <select
                value={current?.id ?? ""}
                onChange={(e) => {
                  const found = options.find((o) => o.id === e.target.value);
                  if (found) onSelectSlot(slotKey, found);
                  else onSelectSlot(slotKey, null);
                }}
                className="w-full min-w-0 bg-[#0a0f1c] border border-gray-700 text-xs text-gray-200 px-2.5 py-2 rounded-sm focus:outline-none focus:border-amber-500"
              >
                <option value="">Choose a saved or generated routine...</option>
                {options.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>

              {current ? (
                <TimetableMatrix
                  sections={current.sections}
                  courseOrder={courseOrder}
                  compact
                />
              ) : (
                <div className="h-44 flex items-center justify-center text-xs text-gray-500 border border-dashed border-gray-800 rounded-sm">
                  Select a routine or click &ldquo;A&rdquo; / &ldquo;B&rdquo; on any routine to
                  compare.
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Metrics diff table */}
      {rows.length > 0 && (
        <div className="border border-gray-800 bg-[#0d1323] rounded-sm overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-gray-800 text-[10px] uppercase tracking-widest text-gray-400">
                <th className="p-3">Metric</th>
                <th className="p-3 text-blue-300">Routine A</th>
                <th className="p-3 text-purple-300">Routine B</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800/70">
              {rows.map((row) => (
                <tr key={row.label}>
                  <td className="p-3 text-gray-400 font-bold">{row.label}</td>
                  <td
                    className={`p-3 ${
                      row.better === "A" ? "text-emerald-400 font-bold" : "text-gray-300"
                    }`}
                  >
                    {row.a} {row.better === "A" ? "✓" : ""}
                  </td>
                  <td
                    className={`p-3 ${
                      row.better === "B" ? "text-emerald-400 font-bold" : "text-gray-300"
                    }`}
                  >
                    {row.b} {row.better === "B" ? "✓" : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
