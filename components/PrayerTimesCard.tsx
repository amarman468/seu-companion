"use client";

import { useEffect, useState } from "react";
import { MoonStar, Sunrise, Sun, Sunset, Clock } from "lucide-react";
import {
  calculateDhakaPrayerTimes,
  type DailyPrayerSchedule,
  type PrayerName,
} from "@/lib/prayer-times";

function PrayerIcon({ name, className }: { name: PrayerName; className?: string }) {
  switch (name) {
    case "Fajr":
    case "Isha":
      return <MoonStar className={className} />;
    case "Sunrise":
      return <Sunrise className={className} />;
    case "Maghrib":
      return <Sunset className={className} />;
    default:
      return <Sun className={className} />;
  }
}

export function PrayerTimesCard({ compact = false }: { compact?: boolean }) {
  const [schedule, setSchedule] = useState<DailyPrayerSchedule | null>(null);

  useEffect(() => {
    const update = () => setSchedule(calculateDhakaPrayerTimes(new Date()));
    const initTimer = window.setTimeout(update, 0);
    const interval = window.setInterval(update, 30_000);
    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(interval);
    };
  }, []);

  if (!schedule) {
    return (
      <div
        className="glass-card p-4 sm:p-5 space-y-3 animate-pulse min-h-[218px] sm:min-h-[154px]"
        aria-label="Loading Dhaka prayer times"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-bg-dark/60" />
            <div className="space-y-1.5">
              <div className="h-4 w-44 rounded bg-bg-dark/60" />
              <div className="h-3 w-32 rounded bg-bg-dark/50" />
            </div>
          </div>
          <div className="h-6 w-36 rounded-full bg-bg-dark/60" />
        </div>
        <div
          className={`grid gap-2 ${
            compact ? "grid-cols-3 sm:grid-cols-6" : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-6"
          }`}
        >
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="h-[58px] rounded-xl bg-bg-dark/50 border border-border/50" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="glass-card p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center flex-shrink-0">
            <MoonStar className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-text-primary leading-tight">
              Dhaka / SEU Campus Prayer Times
            </h3>
            <p className="text-[11px] text-text-muted">
              Tejgaon, Dhaka · Hanafi · {schedule.dateIso}
            </p>
          </div>
        </div>
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold tabular-nums">
          <Clock className="w-3.5 h-3.5" />
          Next: {schedule.nextPrayer.name} in {schedule.nextPrayer.countdownLabel}
        </div>
      </div>

      <div
        className={`grid gap-2 ${
          compact ? "grid-cols-3 sm:grid-cols-6" : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-6"
        }`}
      >
        {schedule.entries.map((entry) => {
          const isNext =
            !schedule.nextPrayer.isTomorrow && schedule.nextPrayer.name === entry.name;
          return (
            <div
              key={entry.name}
              className={`p-2.5 rounded-xl border text-center transition-colors ${
                isNext
                  ? "bg-emerald-500/12 border-emerald-500/40"
                  : "bg-bg-dark/45 border-border/70"
              }`}
            >
              <div className="flex items-center justify-center gap-1 text-[11px] font-semibold text-text-secondary">
                <PrayerIcon
                  name={entry.name}
                  className={`w-3 h-3 ${isNext ? "text-emerald-500" : "text-accent"}`}
                />
                {entry.name}
              </div>
              <p
                className={`text-xs sm:text-sm font-mono font-bold mt-1 tabular-nums ${
                  isNext ? "text-emerald-600 dark:text-emerald-400" : "text-text-primary"
                }`}
              >
                {entry.time12}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
