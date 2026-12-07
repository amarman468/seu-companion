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
    <div className="border border-gray-800 bg-[#0d1323] p-4 sm:p-5 rounded-md shadow-lg space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-amber-500 font-bold flex items-center gap-2 tracking-wider text-xs sm:text-sm">
          <SlidersHorizontal className="w-4 h-4 flex-shrink-0" /> 2. PREFERENCES &amp; RANKING
        </h2>
        {isDirty && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1 text-[10px] text-gray-400 hover:text-amber-400 transition-colors uppercase tracking-wider"
            title="Reset preferences, favourite faculty, and section locks"
          >
            <RotateCcw className="w-3 h-3" /> Reset
          </button>
        )}
      </div>

      {/* Time Slot */}
      <div>
        <div className="text-[10px] uppercase tracking-widest text-gray-400 mb-1.5">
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
                className={`px-2.5 py-2 rounded-sm border text-left transition-all ${
                  active
                    ? "bg-amber-500/20 text-amber-400 border-amber-500/60"
                    : "bg-[#0a0f1c] text-gray-400 border-gray-800 hover:border-gray-600"
                }`}
              >
                <div className="text-xs font-bold leading-tight">{opt.label}</div>
                <div className="text-[10px] text-gray-500 mt-0.5">{opt.hint}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Gap Preference */}
      <div>
        <div className="text-[10px] uppercase tracking-widest text-gray-400 mb-1.5">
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
                className={`px-2.5 py-2 rounded-sm border text-xs font-bold transition-all ${
                  active
                    ? "bg-amber-500/20 text-amber-400 border-amber-500/60"
                    : "bg-[#0a0f1c] text-gray-400 border-gray-800 hover:border-gray-600"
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
        <div className="flex items-center justify-between text-[10px] uppercase tracking-widest text-gray-400 mb-1.5">
          <span>Allowed Days</span>
          {preferences.allowedDays.length < WEEK_DAYS.length && (
            <button
              type="button"
              onClick={() => onChange((prev) => ({ ...prev, allowedDays: [...WEEK_DAYS] }))}
              className="text-amber-500/80 hover:text-amber-400"
            >
              All Days
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1">
          {WEEK_DAYS.map((day) => {
            const active = preferences.allowedDays.includes(day);
            return (
              <button
                key={day}
                type="button"
                onClick={() => toggleDay(day)}
                className={`px-2 py-1 text-[10px] font-bold transition-all border rounded-sm ${
                  active
                    ? "bg-amber-500/20 text-amber-400 border-amber-500/50"
                    : "bg-[#0a0f1c] text-gray-500 border-gray-800 hover:border-gray-600"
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
        <div className="text-[10px] uppercase tracking-widest text-gray-400 mb-1.5">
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
                className={`px-2.5 py-1.5 rounded-sm border text-[11px] font-bold transition-all ${
                  active
                    ? "bg-cyan-500/20 text-cyan-300 border-cyan-500/60"
                    : "bg-[#0a0f1c] text-gray-400 border-gray-800 hover:border-gray-600"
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
