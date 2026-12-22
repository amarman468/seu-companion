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
        className="studio-card p-4 sm:p-5 space-y-3.5 animate-pulse min-h-[218px] sm:min-h-[154px]"
        aria-label="Loading Dhaka prayer times"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-bg-sidebar/80" />
            <div className="space-y-1.5">
              <div className="h-4 w-44 rounded-md bg-bg-sidebar/80" />
              <div className="h-3 w-32 rounded-md bg-bg-sidebar/60" />
            </div>
          </div>
          <div className="h-7 w-40 rounded-full bg-bg-sidebar/80" />
        </div>
        <div
          className={`grid gap-2 ${
            compact ? "grid-cols-3 sm:grid-cols-6" : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-6"
          }`}
        >
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="h-[60px] rounded-xl bg-bg-sidebar/60 border border-border/60"
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="studio-card p-4 sm:p-5 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 text-slate-950 flex items-center justify-center flex-shrink-0 shadow-sm">
            <MoonStar className="w-4.5 h-4.5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold tracking-tight text-text-primary leading-tight truncate">
              Dhaka / SEU Campus Prayer Times
            </h3>
            <p className="text-[11px] text-text-muted mt-0.5">
              Tejgaon, Dhaka · Hanafi ·{" "}
              <span className="font-mono tabular-nums">{schedule.dateIso}</span>
            </p>
          </div>
        </div>
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/12 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold font-mono tabular-nums">
          <Clock className="w-3.5 h-3.5 flex-shrink-0" />
          <span>
            Next: {schedule.nextPrayer.name} in {schedule.nextPrayer.countdownLabel}
          </span>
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
              className={`px-2.5 py-2.5 rounded-xl border text-center transition-colors duration-150 ${
                isNext
                  ? "bg-emerald-500/12 border-emerald-500/40 ring-1 ring-emerald-500/20"
                  : "bg-bg-sidebar/60 border-border/80"
              }`}
            >
              <div className="flex items-center justify-center gap-1 text-[11px] font-semibold text-text-secondary">
                <PrayerIcon
                  name={entry.name}
                  className={`w-3.5 h-3.5 flex-shrink-0 ${
                    isNext ? "text-emerald-600 dark:text-emerald-400" : "text-accent"
                  }`}
                />
                <span>{entry.name}</span>
              </div>
              <p
                className={`text-xs sm:text-sm font-mono font-bold mt-1 tabular-nums ${
                  isNext ? "text-emerald-700 dark:text-emerald-300" : "text-text-primary"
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
