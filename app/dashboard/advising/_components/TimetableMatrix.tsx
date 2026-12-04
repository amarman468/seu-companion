"use client";

import { ParsedSection } from "@/lib/routine-parser";
import { MATRIX_PALETTE } from "@/lib/routine-export";
import { WEEK_DAYS } from "@/lib/routine-ranking";

interface ConflictPair {
  secA: ParsedSection;
  secB: ParsedSection;
}

interface TimetableMatrixProps {
  sections: ParsedSection[];
  courseOrder: string[];
  conflicts?: ConflictPair[];
  showFriday?: boolean;
  compact?: boolean;
}

const GRID_START = 8;

export function TimetableMatrix({
  sections,
  courseOrder,
  conflicts = [],
  showFriday,
  compact = false,
}: TimetableMatrixProps) {
  const hasFriday =
    showFriday ?? sections.some((s) => s.slots.some((sl) => sl.day.toUpperCase() === "FRI"));
  const gridDays: readonly string[] = hasFriday
    ? WEEK_DAYS
    : (["SUN", "MON", "TUE", "WED", "THU", "SAT"] as const);
  const gridEnd = Math.max(20, ...sections.flatMap((section) => section.slots.map((slot) => Math.ceil(slot.endMin / 60))));
  const totalHours = gridEnd - GRID_START;

  const rowHeightClass = compact ? "min-h-[56px]" : "min-h-[76px] sm:min-h-[82px]";
  const containerMinHeight = compact ? "min-h-[340px]" : "min-h-[460px] sm:min-h-[500px]";
  const minWidthClass = compact ? "min-w-[600px]" : "min-w-[760px]";

  return (
    <div className="bg-[#0a0f1c] border border-gray-800 rounded-sm overflow-x-auto shadow-2xl relative flex flex-col">
      <div className={`${minWidthClass} flex-1 flex flex-col`}>
        <div className="flex border-b border-gray-800 text-xs font-bold text-gray-400 bg-[#0d1323]">
          <div className="w-14 sm:w-20 sticky left-0 z-30 bg-[#0d1323] flex-shrink-0 border-r border-gray-800 p-2 sm:p-3 flex items-center justify-center tracking-widest text-[10px] sm:text-xs shadow-[2px_0_8px_rgba(0,0,0,0.4)]">
            DAY
          </div>
          {Array.from({ length: totalHours }).map((_, i) => (
            <div
              key={i}
              className="flex-1 text-center py-2.5 sm:py-3 border-r border-gray-800/50 last:border-0 relative text-[10px] sm:text-xs"
            >
              <span className="bg-[#0d1323] px-0.5 z-10 relative">
                {String(GRID_START + i).padStart(2, "0")}:00
              </span>
            </div>
          ))}
        </div>

        <div className={`flex-1 flex flex-col relative ${containerMinHeight}`}>
          <div className="absolute inset-0 flex pointer-events-none pl-14 sm:pl-20">
            {Array.from({ length: totalHours }).map((_, i) => (
              <div key={i} className="flex-1 border-r border-gray-800/30 h-full" />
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
                className={`flex-1 border-b border-gray-800 last:border-0 flex relative ${rowHeightClass}`}
              >
                <div className="w-14 sm:w-20 sticky left-0 z-30 flex-shrink-0 border-r border-gray-800 bg-[#0d1323] flex flex-col items-center justify-center py-1.5 shadow-[2px_0_8px_rgba(0,0,0,0.4)]">
                  <span className="font-bold text-gray-200 text-xs sm:text-sm">{day}</span>
                  <span className="text-[9px] sm:text-[10px] text-gray-500 mt-0.5">
                    {daySlots.length} {daySlots.length === 1 ? "Class" : "Classes"}
                  </span>
                </div>

                <div className="flex-1 relative">
                  {daySlots.length === 0 ? (
                    <div className="absolute inset-0 flex items-center justify-center text-gray-700 italic text-xs sm:text-sm font-mono opacity-50">
                      No Classes Scheduled
                    </div>
                  ) : (
                    daySlots.map((slot, i) => {
                      const startMinFrom8 = Math.max(0, slot.startMin - GRID_START * 60);
                      const endMinFrom8 = Math.min(
                        totalHours * 60,
                        slot.endMin - GRID_START * 60
                      );
                      const leftPerc = (startMinFrom8 / (totalHours * 60)) * 100;
                      const widthPerc = Math.max(
                        3,
                        ((endMinFrom8 - startMinFrom8) / (totalHours * 60)) * 100
                      );

                      const courseIndex = Math.max(0, courseOrder.indexOf(slot.section.courseCode));
                      const scheme = MATRIX_PALETTE[courseIndex % MATRIX_PALETTE.length];

                      const isConflicting = conflicts.some(
                        (c) =>
                          (c.secA.id === slot.section.id || c.secB.id === slot.section.id) &&
                          c.secA.slots.some(
                            (sa) =>
                              sa.day.toUpperCase() === day &&
                              c.secB.slots.some(
                                (sb) =>
                                  sb.day.toUpperCase() === day &&
                                  Math.max(sa.startMin, sb.startMin) <
                                    Math.min(sa.endMin, sb.endMin)
                              )
                          )
                      );

                      return (
                        <div
                          key={`${slot.section.id}-${i}`}
                          title={`${slot.section.courseCode}.${slot.section.section} (${slot.section.facultyName}) · ${slot.startTime}-${slot.endTime} @${slot.room}`}
                          className={`absolute top-1.5 bottom-1.5 border px-1.5 sm:px-2 py-1 flex flex-col justify-center overflow-hidden transition-all shadow-lg ${
                            isConflicting ? "border-red-500 bg-red-900/50 z-20 animate-pulse" : ""
                          }`}
                          style={{
                            left: `${leftPerc}%`,
                            width: `${widthPerc}%`,
                            backgroundColor: isConflicting ? undefined : `${scheme.bg}cc`,
                            borderColor: isConflicting ? undefined : scheme.border,
                          }}
                        >
                          <div className="flex justify-between items-start w-full">
                            <span
                              className="font-bold text-[11px] sm:text-xs truncate"
                              style={{ color: isConflicting ? "#fca5a5" : scheme.text }}
                            >
                              {slot.section.courseCode}.{slot.section.section}
                            </span>
                          </div>
                          {!compact && (
                            <div className="text-[10px] mt-0.5 flex justify-between text-gray-300/80">
                              <span className="truncate">@{slot.room}</span>
                              <span className="truncate ml-1">{slot.section.facultyInitials}</span>
                            </div>
                          )}
                          <div className="text-[9px] text-gray-400 mt-0.5 truncate">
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
