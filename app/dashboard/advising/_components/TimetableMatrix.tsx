"use client";

import { ParsedSection } from "@/lib/routine-parser";
import { MATRIX_PALETTE } from "@/lib/routine-export";
import { WEEK_DAYS } from "@/lib/routine-ranking";

interface TimetableMatrixProps {
  sections: ParsedSection[];
  courseOrder: string[];
  hasConflicts?: boolean;
  showFriday?: boolean;
  compact?: boolean;
}

const DEFAULT_GRID_START = 8;

function colorIndexForCourse(courseCode: string, courseOrder: string[]): number {
  const idx = courseOrder.indexOf(courseCode);
  if (idx >= 0) return idx;
  let hash = 0;
  for (let i = 0; i < courseCode.length; i++) {
    hash = (hash * 31 + courseCode.charCodeAt(i)) >>> 0;
  }
  return hash;
}

export function TimetableMatrix({
  sections,
  courseOrder,
  hasConflicts = false,
  showFriday,
  compact = false,
}: TimetableMatrixProps) {
  const hasFriday =
    showFriday ?? sections.some((s) => s.slots.some((sl) => sl.day.toUpperCase() === "FRI"));
  const gridDays: readonly string[] = hasFriday
    ? WEEK_DAYS
    : (["SUN", "MON", "TUE", "WED", "THU", "SAT"] as const);
  const validStartHours = sections.flatMap((section) =>
    section.slots
      .map((slot) => (Number.isFinite(slot.startMin) ? Math.floor(slot.startMin / 60) : DEFAULT_GRID_START))
      .filter((h) => h >= 0 && h <= 23)
  );
  const validEndHours = sections.flatMap((section) =>
    section.slots
      .map((slot) => (Number.isFinite(slot.endMin) ? Math.ceil(slot.endMin / 60) : 20))
      .filter((h) => h >= 1 && h <= 24)
  );
  const gridStart = Math.min(DEFAULT_GRID_START, ...(validStartHours.length ? validStartHours : [DEFAULT_GRID_START]));
  const gridEnd = Math.max(20, gridStart + 1, ...(validEndHours.length ? validEndHours : [20]));
  const totalHours = gridEnd - gridStart;

  const rowHeightClass = compact ? "min-h-[56px]" : "min-h-[76px] sm:min-h-[82px]";
  const containerMinHeight = compact ? "min-h-[340px]" : "min-h-[460px] sm:min-h-[500px]";
  const minWidthClass = compact ? "min-w-[600px] print:min-w-0" : "min-w-[760px] print:min-w-0";

  return (
    <div className="studio-card bg-none bg-[#0b1220] border-slate-800/90 overflow-x-auto print:overflow-visible print:shadow-none print:rounded-none relative flex flex-col">
      <div className={`${minWidthClass} flex-1 flex flex-col`}>
        <div className="flex border-b border-slate-800/90 text-xs font-bold text-slate-400 bg-[#0f1726]">
          <div className="w-14 sm:w-20 sticky print:static left-0 z-20 bg-[#0f1726] flex-shrink-0 border-r border-slate-800/90 p-2 sm:p-3 flex items-center justify-center tracking-widest text-[10px] sm:text-xs shadow-[2px_0_8px_rgba(0,0,0,0.4)] print:shadow-none">
            DAY
          </div>
          {Array.from({ length: totalHours }).map((_, i) => (
            <div
              key={i}
              className="flex-1 text-center py-2.5 sm:py-3 border-r border-slate-800/50 last:border-0 relative text-[10px] sm:text-xs font-mono tabular-nums"
            >
              <span className="bg-[#0f1726] px-0.5 z-10 relative">
                {String(gridStart + i).padStart(2, "0")}:00
              </span>
            </div>
          ))}
        </div>

        <div className={`flex-1 flex flex-col relative ${containerMinHeight}`}>
          <div className="absolute inset-0 flex pointer-events-none pl-14 sm:pl-20">
            {Array.from({ length: totalHours }).map((_, i) => (
              <div key={i} className="flex-1 border-r border-slate-800/35 h-full" />
            ))}
          </div>

          {gridDays.map((day) => {
            const daySlots = sections.flatMap((section) =>
              section.slots
                .filter((s) => s.day.toUpperCase() === day)
                .map((s) => ({ ...s, section }))
            );

            return (
              <div
                key={day}
                className={`flex-1 border-b border-slate-800/80 last:border-0 flex relative ${rowHeightClass}`}
              >
                <div className="w-14 sm:w-20 sticky print:static left-0 z-20 flex-shrink-0 border-r border-slate-800/90 bg-[#0f1726] flex flex-col items-center justify-center py-1.5 shadow-[2px_0_8px_rgba(0,0,0,0.4)] print:shadow-none">
                  <span className="font-bold text-slate-100 text-xs sm:text-sm font-mono">
                    {day}
                  </span>
                  <span className="text-[9px] sm:text-[10px] text-slate-400 font-mono tabular-nums mt-0.5">
                    {daySlots.length} {daySlots.length === 1 ? "Class" : "Classes"}
                  </span>
                </div>

                <div className="flex-1 relative">
                  {daySlots.length === 0 ? (
                    <div className="absolute inset-0 flex items-center justify-center text-slate-600 italic text-xs sm:text-sm font-mono opacity-60">
                      No Classes Scheduled
                    </div>
                  ) : (
                    daySlots.map((slot, i) => {
                      if (!Number.isFinite(slot.startMin) || !Number.isFinite(slot.endMin)) {
                        return null;
                      }
                      const startMinFromGrid = Math.max(0, slot.startMin - gridStart * 60);
                      const endMinFromGrid = Math.min(
                        totalHours * 60,
                        slot.endMin - gridStart * 60
                      );
                      if (endMinFromGrid <= startMinFromGrid) return null;
                      const leftPerc = (startMinFromGrid / (totalHours * 60)) * 100;
                      const widthPerc = Math.max(
                        3,
                        ((endMinFromGrid - startMinFromGrid) / (totalHours * 60)) * 100
                      );

                      const courseIndex = colorIndexForCourse(slot.section.courseCode, courseOrder);
                      const scheme = MATRIX_PALETTE[courseIndex % MATRIX_PALETTE.length];

                      // Only highlight the specific slot that actually overlaps another displayed slot on this day
                      const isConflicting =
                        hasConflicts &&
                        daySlots.some(
                          (other, otherIdx) =>
                            otherIdx !== i &&
                            other.section.id !== slot.section.id &&
                            Number.isFinite(other.startMin) &&
                            Number.isFinite(other.endMin) &&
                            Math.max(slot.startMin, other.startMin) <
                              Math.min(slot.endMin, other.endMin)
                        );

                      return (
                        <div
                          key={`${slot.section.id}-${i}`}
                          title={`${slot.section.courseCode}.${slot.section.section} (${slot.section.facultyName}) · ${slot.startTime}-${slot.endTime} @${slot.room}`}
                          className={`advising-slot-block absolute top-1.5 bottom-1.5 rounded-lg border px-1.5 sm:px-2 py-1 flex flex-col justify-center overflow-hidden transition-colors duration-150 shadow-sm ${
                            isConflicting
                              ? "border-red-500 bg-red-900/60 ring-1 ring-red-400/50 z-10 animate-pulse"
                              : ""
                          }`}
                          style={{
                            left: `${leftPerc}%`,
                            width: `${widthPerc}%`,
                            backgroundColor: isConflicting ? undefined : `${scheme.bg}dd`,
                            borderColor: isConflicting ? undefined : scheme.border,
                          }}
                        >
                          <div className="flex justify-between items-start w-full">
                            <span
                              className="font-bold text-[11px] sm:text-xs font-mono tabular-nums truncate"
                              style={{ color: isConflicting ? "#fca5a5" : scheme.text }}
                            >
                              {slot.section.courseCode}.{slot.section.section}
                            </span>
                          </div>
                          {!compact && (
                            <div className="text-[10px] mt-0.5 flex justify-between text-slate-100/85 font-mono">
                              <span className="truncate">@{slot.room}</span>
                              <span className="truncate ml-1">{slot.section.facultyInitials}</span>
                            </div>
                          )}
                          <div className="text-[9px] text-slate-200/80 font-mono tabular-nums mt-0.5 truncate">
                            {slot.startTime}-{slot.endTime}
                            {compact ? ` · ${slot.section.facultyInitials}` : ""}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
