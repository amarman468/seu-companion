"use client";

import { SlidersHorizontal, RotateCcw } from "lucide-react";
import {
  DEFAULT_PREFERENCES,
  GapPreference,
  LONG_GAP_MINUTES,
  PlannerPreferences,
  SortMode,
  TimePreference,
  WEEK_DAYS,
} from "@/lib/routine-ranking";

interface PreferencesPanelProps {
  preferences: PlannerPreferences;
  onChange: (updater: (prev: PlannerPreferences) => PlannerPreferences) => void;
  onReset: () => void;
  lockedCount: number;
}

const TIME_OPTIONS: { id: TimePreference; label: string; hint: string }[] = [
  { id: "any", label: "Any Time", hint: "All hours" },
  { id: "morning", label: "Morning", hint: "08:00–13:00" },
  { id: "midday", label: "Midday", hint: "09:50–16:30" },
  { id: "afternoon", label: "Afternoon", hint: "13:00+" },
];

const GAP_OPTIONS: { id: GapPreference; label: string }[] = [
  { id: "any", label: "Any Gap" },
  { id: "no_long_gap", label: `No Gap > ${LONG_GAP_MINUTES}m` },
];

const SORT_OPTIONS: { id: SortMode; label: string }[] = [
  { id: "best", label: "Best Match" },
  { id: "smallest_gap", label: "Smallest Gap" },
  { id: "finish_early", label: "Finish Early" },
  { id: "fewest_days", label: "Fewest Days" },
];

export function PreferencesPanel({
  preferences,
  onChange,
  onReset,
  lockedCount,
}: PreferencesPanelProps) {
  const favCount = Object.values(preferences.favouriteFaculty).reduce(
    (acc, list) => acc + list.length,
    0
  );
  const isDirty =
    preferences.timePreference !== DEFAULT_PREFERENCES.timePreference ||
    preferences.gapPreference !== DEFAULT_PREFERENCES.gapPreference ||
    preferences.sortMode !== DEFAULT_PREFERENCES.sortMode ||
    preferences.allowedDays.length !== WEEK_DAYS.length ||
    favCount > 0 ||
    lockedCount > 0;

  const toggleDay = (day: string) => {
    onChange((prev) => {
      const set = new Set(prev.allowedDays);
      if (set.has(day)) {
        if (set.size === 1) return prev; // keep at least one day active
        set.delete(day);
      } else {
        set.add(day);
      }
      return { ...prev, allowedDays: WEEK_DAYS.filter((d) => set.has(d)) };
    });
  };

  return (
    <div className="studio-card bg-none bg-[#0f1726] border-slate-800/90 p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-amber-400 font-bold flex items-center gap-2 tracking-wider text-xs sm:text-sm">
          <SlidersHorizontal className="w-4 h-4 flex-shrink-0" /> 2. PREFERENCES &amp; RANKING
        </h2>
        {isDirty && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-semibold text-slate-400 hover:text-amber-300 hover:bg-slate-800/70 transition-colors duration-150 uppercase tracking-wider"
            title="Reset preferences, favourite faculty, and section locks"
          >
            <RotateCcw className="w-3 h-3" /> Reset
          </button>
        )}
      </div>

      {/* Time Slot */}
      <div>
        <div className="text-[10px] uppercase tracking-widest text-slate-400 font-semibold mb-2">
          Time Window
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {TIME_OPTIONS.map((opt) => {
            const active = preferences.timePreference === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChange((prev) => ({ ...prev, timePreference: opt.id }))}
                className={`px-3 py-2 rounded-xl border text-left transition-colors duration-150 ${
                  active
                    ? "bg-amber-500/15 text-amber-300 border-amber-400/60 ring-1 ring-amber-400/20"
                    : "bg-[#0b1220] text-slate-300 border-slate-800 hover:border-slate-600 hover:text-slate-100"
                }`}
              >
                <div className="text-xs font-bold leading-tight">{opt.label}</div>
                <div
                  className={`text-[10px] font-mono tabular-nums mt-0.5 ${
                    active ? "text-amber-300/80" : "text-slate-500"
                  }`}
                >
                  {opt.hint}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Gap Preference */}
      <div>
        <div className="text-[10px] uppercase tracking-widest text-slate-400 font-semibold mb-2">
          Gap Between Classes
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {GAP_OPTIONS.map((opt) => {
            const active = preferences.gapPreference === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChange((prev) => ({ ...prev, gapPreference: opt.id }))}
                className={`px-3 py-2 rounded-xl border text-xs font-bold font-mono tabular-nums transition-colors duration-150 ${
                  active
                    ? "bg-amber-500/15 text-amber-300 border-amber-400/60 ring-1 ring-amber-400/20"
                    : "bg-[#0b1220] text-slate-300 border-slate-800 hover:border-slate-600 hover:text-slate-100"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Preferred Days */}
      <div>
        <div className="flex items-center justify-between text-[10px] uppercase tracking-widest text-slate-400 font-semibold mb-2">
          <span>Allowed Days</span>
          {preferences.allowedDays.length < WEEK_DAYS.length && (
            <button
              type="button"
              onClick={() => onChange((prev) => ({ ...prev, allowedDays: [...WEEK_DAYS] }))}
              className="text-amber-400 hover:text-amber-300 transition-colors duration-150"
            >
              All Days
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {WEEK_DAYS.map((day) => {
            const active = preferences.allowedDays.includes(day);
            return (
              <button
                key={day}
                type="button"
                onClick={() => toggleDay(day)}
                className={`px-2.5 py-1 text-[10px] font-bold font-mono transition-colors duration-150 border rounded-lg ${
                  active
                    ? "bg-amber-500/15 text-amber-300 border-amber-400/60"
                    : "bg-[#0b1220] text-slate-500 border-slate-800 hover:border-slate-600 hover:text-slate-300"
                }`}
              >
                {day}
              </button>
            );
          })}
        </div>
      </div>

      {/* Sort Mode */}
      <div>
        <div className="text-[10px] uppercase tracking-widest text-slate-400 font-semibold mb-2">
          Sort Routines By
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {SORT_OPTIONS.map((opt) => {
            const active = preferences.sortMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChange((prev) => ({ ...prev, sortMode: opt.id }))}
                className={`px-3 py-2 rounded-xl border text-[11px] font-bold transition-colors duration-150 ${
                  active
                    ? "bg-cyan-500/15 text-cyan-300 border-cyan-400/60 ring-1 ring-cyan-400/20"
                    : "bg-[#0b1220] text-slate-300 border-slate-800 hover:border-slate-600 hover:text-slate-100"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
