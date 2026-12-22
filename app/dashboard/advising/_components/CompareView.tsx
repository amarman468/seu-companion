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
      <div className="studio-card bg-none bg-[#0f1726] border-slate-800/90 flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-2.5 text-amber-400 font-bold text-xs sm:text-sm tracking-wider">
          <span className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center flex-shrink-0">
            <GitCompareArrows className="w-4 h-4" />
          </span>
          <span>COMPARE ROUTINES (A vs B)</span>
        </div>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold border border-slate-700/80 bg-[#0b1220] text-slate-300 hover:border-amber-500/60 hover:text-amber-300 rounded-xl transition-colors duration-150"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Planner
        </button>
      </div>

      {/* Slot selectors */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {(["A", "B"] as const).map((slotKey) => {
          const current = slotKey === "A" ? slotA : slotB;
          const borderAccent =
            slotKey === "A" ? "border-sky-500/40" : "border-violet-500/40";
          const pillAccent =
            slotKey === "A"
              ? "bg-sky-500/15 border-sky-500/35 text-sky-300"
              : "bg-violet-500/15 border-violet-500/35 text-violet-300";
          return (
            <div
              key={slotKey}
              className={`studio-card bg-none bg-[#0f1726] ${borderAccent} p-3.5 sm:p-4 space-y-3 min-w-0`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-bold uppercase tracking-wider ${pillAccent}`}
                >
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
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold bg-gradient-to-r from-emerald-400 to-teal-500 hover:opacity-95 text-slate-950 rounded-xl transition-opacity duration-150"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Use Routine {slotKey}
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectSlot(slotKey, null)}
                      className="px-2 py-1 text-[11px] font-semibold rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800/80 transition-colors duration-150"
                    >
                      Clear
                    </button>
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
                className="studio-input w-full min-w-0 bg-[#0b1220] border-slate-700/80 text-base sm:text-xs text-slate-100 px-3 py-2 rounded-xl"
              >
                <option value="" className="bg-[#0b1220] text-slate-400">
                  Choose a saved or generated routine...
                </option>
                {options.map((opt) => (
                  <option key={opt.id} value={opt.id} className="bg-[#0b1220] text-slate-100">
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
                <div className="h-44 flex items-center justify-center text-center px-4 text-xs text-slate-400 border border-dashed border-slate-700/80 bg-[#0b1220]/50 rounded-xl">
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
        <div className="studio-card bg-none bg-[#0f1726] border-slate-800/90 overflow-x-auto">
          <table className="w-full text-xs text-left font-mono tabular-nums">
            <thead>
              <tr className="border-b border-slate-800/90 bg-[#0b1220]/70 text-[10px] uppercase tracking-widest text-slate-400">
                <th className="px-4 py-3 font-semibold">Metric</th>
                <th className="px-4 py-3 font-semibold text-sky-300">Routine A</th>
                <th className="px-4 py-3 font-semibold text-violet-300">Routine B</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {rows.map((row) => (
                <tr key={row.label} className="hover:bg-slate-800/25 transition-colors duration-150">
                  <td className="px-4 py-3 text-slate-400 font-semibold">{row.label}</td>
                  <td
                    className={`px-4 py-3 ${
                      row.better === "A" ? "text-emerald-300 font-bold" : "text-slate-200"
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <span>{row.a}</span>
                      {row.better === "A" && (
                        <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-[10px] text-emerald-300">
                          ✓
                        </span>
                      )}
                    </span>
                  </td>
                  <td
                    className={`px-4 py-3 ${
                      row.better === "B" ? "text-emerald-300 font-bold" : "text-slate-200"
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <span>{row.b}</span>
                      {row.better === "B" && (
                        <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-[10px] text-emerald-300">
                          ✓
                        </span>
                      )}
                    </span>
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
