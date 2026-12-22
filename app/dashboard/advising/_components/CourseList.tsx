"use client";

import { useState, useMemo } from "react";
import { CheckSquare, Lock, Pencil, Plus, Search, Star, Trash2, Check } from "lucide-react";
import { ParsedCourse, ParsedSection } from "@/lib/routine-parser";

interface CourseListProps {
  courses: ParsedCourse[];
  isReadOnly?: boolean;
  allowedDays: string[];
  includedCourseCodes: Set<string>;
  selectedSections: ParsedSection[];
  lockedSectionIds: Set<string>;
  favouriteFaculty: Record<string, string[]>;
  onToggleCourseIncluded: (courseCode: string) => void;
  onSelectSection: (courseCode: string, sectionId: string) => void;
  onToggleLock: (sectionId: string) => void;
  onToggleFavouriteFaculty: (courseCode: string, initials: string) => void;
  onAddSection: () => void;
  onEditSection: (section: ParsedSection) => void;
  onDeleteSection: (sectionId: string) => void;
}

function summarizeSlots(sec: ParsedSection): string {
  return sec.slots
    .map((s) => `${s.day} ${s.startTime}-${s.endTime}${s.room ? ` @${s.room}` : ""}`)
    .join(" · ");
}

export function CourseList({
  courses,
  isReadOnly = false,
  allowedDays,
  includedCourseCodes,
  selectedSections,
  lockedSectionIds,
  favouriteFaculty,
  onToggleCourseIncluded,
  onSelectSection,
  onToggleLock,
  onToggleFavouriteFaculty,
  onAddSection,
  onEditSection,
  onDeleteSection,
}: CourseListProps) {
  const [query, setQuery] = useState("");
  const allowedSet = useMemo(() => new Set(allowedDays), [allowedDays]);

  const visibleCourses = useMemo(() => {
    const q = query.trim().toLowerCase();
    return courses
      .map((course) => {
        const dayMatched = course.sections.filter((sec) =>
          sec.slots.every((slot) => allowedSet.has(slot.day.toUpperCase()))
        );
        return { ...course, matchingSections: dayMatched };
      })
      .filter((course) => {
        if (!q) return true;
        if (course.courseCode.toLowerCase().includes(q)) return true;
        if (course.title?.toLowerCase().includes(q)) return true;
        return course.sections.some(
          (s) =>
            s.facultyInitials.toLowerCase().includes(q) ||
            s.facultyName.toLowerCase().includes(q) ||
            s.section.toLowerCase().includes(q) ||
            s.slots.some((sl) => sl.room.toLowerCase().includes(q))
        );
      });
  }, [courses, allowedSet, query]);

  const includedCount = courses.filter((c) => includedCourseCodes.has(c.courseCode)).length;

  return (
    <div className="studio-card bg-none bg-[#0f1726] border-slate-800/90 p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-amber-400 font-bold flex items-center gap-2 tracking-wider text-xs sm:text-sm">
          <CheckSquare className="w-3.5 h-3.5 flex-shrink-0" /> 3. COURSES &amp; FACULTY
        </h2>
        <div className="flex items-center gap-2 flex-shrink-0">
          <span className="font-mono tabular-nums text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/12 border border-amber-500/30 text-amber-300">
            {includedCount} Active
          </span>
          <button
            type="button"
            disabled={isReadOnly}
            onClick={onAddSection}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider rounded-lg border border-amber-500/40 bg-amber-500/12 text-amber-300 hover:bg-amber-500/20 transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed"
            title={isReadOnly ? "Workspace is read-only" : "Manually add a course section"}
          >
            <Plus className="w-3 h-3" /> Add
          </button>
        </div>
      </div>

      {/* Search courses or faculty */}
      {courses.length > 0 && (
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search course, title, faculty, room..."
            className="studio-input w-full bg-[#0b1220] border-slate-700/80 rounded-xl pl-8 pr-3 py-2 text-base sm:text-xs text-slate-100 placeholder:text-slate-500"
          />
        </div>
      )}

      <div className="space-y-2.5 max-h-[360px] lg:max-h-[54dvh] overflow-y-auto pr-1">
        {courses.length === 0 && (
          <div className="text-center text-xs text-slate-400 py-6 px-3 border border-dashed border-slate-700/80 bg-[#0b1220]/50 rounded-xl">
            Paste UMS data above or click <span className="text-amber-300 font-semibold">+ Add</span>{" "}
            to create a section.
          </div>
        )}

        {courses.length > 0 && visibleCourses.length === 0 && (
          <div className="text-center text-xs text-slate-400 py-5">
            No courses or faculty match &ldquo;{query}&rdquo;.
          </div>
        )}

        {visibleCourses.map((course) => {
          const isIncluded = includedCourseCodes.has(course.courseCode);
          const selectedSec = selectedSections.find((s) => s.courseCode === course.courseCode);
          const sectionsToList =
            course.matchingSections.length > 0 ? course.matchingSections : course.sections;
          const allExcludedByDays = course.matchingSections.length === 0;

          // Distinct faculty for favourite chips
          const facultyMap = new Map<string, string>();
          for (const sec of course.sections) {
            if (!facultyMap.has(sec.facultyInitials)) {
              facultyMap.set(sec.facultyInitials, sec.facultyName);
            }
          }
          const facultyList = Array.from(facultyMap.entries());
          const courseFavs = favouriteFaculty[course.courseCode] ?? [];

          return (
            <div
              key={course.courseCode}
              className={`border rounded-xl overflow-hidden transition-opacity duration-150 ${
                isIncluded
                  ? "border-slate-800/90 bg-[#0b1220]"
                  : "border-slate-800/60 bg-[#0b1220]/50 opacity-60"
              }`}
            >
              {/* Course header */}
              <div className="p-2.5 sm:p-3 border-b border-slate-800/80 flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onToggleCourseIncluded(course.courseCode)}
                  className="flex items-start gap-2.5 text-left min-w-0 flex-1"
                >
                  <span
                    className={`w-4 h-4 mt-0.5 rounded-md flex items-center justify-center flex-shrink-0 border transition-colors duration-150 ${
                      isIncluded
                        ? "bg-amber-400 border-amber-400 text-slate-950"
                        : "bg-transparent border-slate-600 text-transparent"
                    }`}
                  >
                    <Check className="w-3 h-3 stroke-[3]" />
                  </span>
                  <div className="min-w-0">
                    <div className="font-bold text-slate-100 text-xs sm:text-sm flex items-center gap-1.5 flex-wrap font-mono tabular-nums">
                      <span>{course.courseCode}</span>
                      <span className="text-[10px] text-slate-400 font-normal">
                        ({course.matchingSections.length}/{course.sections.length} Sec)
                      </span>
                      {course.credits !== undefined && (
                        <span className="text-[10px] px-1.5 py-0.5 bg-slate-800/90 border border-slate-700/70 text-amber-300 rounded-md font-semibold">
                          {course.credits} cr
                        </span>
                      )}
                    </div>
                    {course.title && (
                      <div className="text-[11px] text-slate-400 truncate mt-0.5">
                        {course.title}
                      </div>
                    )}
                  </div>
                </button>

                {selectedSec && isIncluded && (
                  <button
                    type="button"
                    onClick={() => onToggleLock(selectedSec.id)}
                    className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold transition-colors duration-150 border flex-shrink-0 ${
                      lockedSectionIds.has(selectedSec.id)
                        ? "bg-amber-500/18 text-amber-300 border-amber-400/60"
                        : "bg-slate-800/80 text-slate-300 hover:text-white border-slate-700/80"
                    }`}
                    title={
                      lockedSectionIds.has(selectedSec.id)
                        ? "Unlock this section"
                        : "Lock this section in solver"
                    }
                  >
                    <Lock className="w-3 h-3" />
                    {lockedSectionIds.has(selectedSec.id) ? "Locked" : "Lock"}
                  </button>
                )}
              </div>

              {/* Section picker + edit/delete */}
              <div className="p-2.5 sm:p-3 bg-[#0f1726]/80 space-y-2">
                {allExcludedByDays && isIncluded && (
                  <div className="text-[11px] text-red-400 font-medium">
                    No section fits currently allowed days.
                  </div>
                )}

                <div className="flex items-center gap-1.5">
                  <select
                    disabled={!isIncluded}
                    className="studio-input flex-1 min-w-0 bg-[#0b1220] text-amber-300 text-base sm:text-[11px] font-mono tabular-nums border-slate-700/80 rounded-lg px-2.5 py-1.5 disabled:opacity-50"
                    value={selectedSec?.id || ""}
                    onChange={(e) => onSelectSection(course.courseCode, e.target.value)}
                  >
                    <option value="" disabled className="bg-[#0b1220] text-slate-400">
                      Select section...
                    </option>
                    {sectionsToList.map((s) => (
                      <option key={s.id} value={s.id} className="bg-[#0b1220] text-slate-100">
                        Sec {s.section} [{s.facultyInitials}]{" "}
                        {s.slots.map((sl) => `${sl.day} ${sl.startTime}`).join("/")}
                        {s.availableSeats !== undefined ? ` (${s.availableSeats} seats)` : ""}
                      </option>
                    ))}
                  </select>

                  {selectedSec && (
                    <>
                      <button
                        type="button"
                        disabled={isReadOnly}
                        onClick={() => onEditSection(selectedSec)}
                        aria-label={`Edit ${selectedSec.id}`}
                        title={isReadOnly ? "Workspace is read-only" : "Edit section"}
                        className="p-1.5 rounded-lg border border-slate-700/80 bg-[#0b1220] text-slate-400 hover:text-amber-300 hover:border-amber-500/50 transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={isReadOnly}
                        onClick={() => onDeleteSection(selectedSec.id)}
                        aria-label={`Delete ${selectedSec.id}`}
                        title={isReadOnly ? "Workspace is read-only" : "Remove section from catalog"}
                        className="p-1.5 rounded-lg border border-slate-700/80 bg-[#0b1220] text-slate-400 hover:text-red-400 hover:border-red-500/50 transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>

                {/* Selected section details */}
                {selectedSec && isIncluded && (
                  <div className="text-[10px] text-slate-400 leading-relaxed flex flex-wrap items-center justify-between gap-1 font-mono tabular-nums">
                    <span className="truncate" title={selectedSec.facultyName}>
                      {selectedSec.facultyName}
                    </span>
                    <span className="text-slate-500">{summarizeSlots(selectedSec)}</span>
                  </div>
                )}

                {/* Favourite faculty chips */}
                {facultyList.length > 1 && isIncluded && (
                  <div className="pt-2 border-t border-slate-800/80">
                    <div className="text-[9px] uppercase tracking-widest text-slate-400 mb-1.5 flex items-center gap-1">
                      <Star className="w-2.5 h-2.5 text-amber-400" /> Favourite Faculty
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {facultyList.map(([initials, fullName]) => {
                        const starred = courseFavs.includes(initials);
                        return (
                          <button
                            key={initials}
                            type="button"
                            onClick={() => onToggleFavouriteFaculty(course.courseCode, initials)}
                            title={`${starred ? "Remove" : "Prefer"} ${fullName}`}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono border transition-colors duration-150 ${
                              starred
                                ? "bg-amber-500/18 border-amber-400/70 text-amber-300 font-bold"
                                : "bg-[#0b1220] border-slate-700/80 text-slate-400 hover:border-slate-500 hover:text-slate-200"
                            }`}
                          >
                            <Star
                              className={`w-2.5 h-2.5 ${starred ? "fill-amber-400 text-amber-400" : ""}`}
                            />
                            {initials}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
