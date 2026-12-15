"use client";

import { useState, useMemo } from "react";
import { CheckSquare, Lock, Pencil, Plus, Search, Star, Trash2, Check } from "lucide-react";
import { ParsedCourse, ParsedSection } from "@/lib/routine-parser";

interface CourseListProps {
  courses: ParsedCourse[];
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
    <div className="border border-gray-800 bg-[#0d1323] p-4 sm:p-5 rounded-md shadow-lg space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-amber-500 font-bold flex items-center gap-2 tracking-wider text-xs sm:text-sm">
          <CheckSquare className="w-3.5 h-3.5 flex-shrink-0" /> 3. COURSES &amp; FACULTY
        </h2>
        <div className="flex items-center gap-2 flex-shrink-0">
          <span className="text-[11px] text-amber-500">{includedCount} Active</span>
          <button
            type="button"
            onClick={onAddSection}
            className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-bold uppercase tracking-wider rounded-sm border border-amber-500/40 bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 transition-colors"
            title="Manually add a course section"
          >
            <Plus className="w-3 h-3" /> Add
          </button>
        </div>
      </div>

      {/* Search courses or faculty */}
      {courses.length > 0 && (
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-gray-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search course, title, faculty, room..."
            className="w-full bg-[#0a0f1c] border border-gray-800 focus:border-amber-500/60 rounded-sm pl-8 pr-3 py-1.5 text-xs text-gray-200 placeholder-gray-500 focus:outline-none transition-colors"
          />
        </div>
      )}

      <div className="space-y-2.5 max-h-[360px] lg:max-h-[54dvh] overflow-y-auto pr-1">
        {courses.length === 0 && (
          <div className="text-center text-xs text-gray-500 py-5 border border-dashed border-gray-800 rounded-sm">
            Paste UMS data above or click <span className="text-amber-400">+ Add</span> to create a
            section.
          </div>
        )}

        {courses.length > 0 && visibleCourses.length === 0 && (
          <div className="text-center text-xs text-gray-500 py-4">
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
              className={`border rounded-sm overflow-hidden transition-opacity ${
                isIncluded
                  ? "border-gray-800 bg-[#0a0f1c]"
                  : "border-gray-800/60 bg-[#0a0f1c]/50 opacity-60"
              }`}
            >
              {/* Course header */}
              <div className="p-2.5 sm:p-3 border-b border-gray-800 flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onToggleCourseIncluded(course.courseCode)}
                  className="flex items-start gap-2.5 text-left min-w-0 flex-1"
                >
                  <span
                    className={`w-4 h-4 mt-0.5 rounded-sm flex items-center justify-center flex-shrink-0 border transition-colors ${
                      isIncluded
                        ? "bg-amber-500 border-amber-400 text-black"
                        : "bg-transparent border-gray-600 text-transparent"
                    }`}
                  >
                    <Check className="w-3 h-3 stroke-[3]" />
                  </span>
                  <div className="min-w-0">
                    <div className="font-bold text-gray-200 text-xs sm:text-sm flex items-center gap-1.5 flex-wrap">
                      <span>{course.courseCode}</span>
                      <span className="text-[10px] text-gray-500 font-normal">
                        ({course.matchingSections.length}/{course.sections.length} Sec)
                      </span>
                      {course.credits !== undefined && (
                        <span className="text-[10px] px-1.5 py-0.2 bg-gray-800 text-amber-400 rounded-sm font-normal">
                          {course.credits} cr
                        </span>
                      )}
                    </div>
                    {course.title && (
                      <div className="text-[10px] text-gray-400 truncate mt-0.5">
                        {course.title}
                      </div>
                    )}
                  </div>
                </button>

                {selectedSec && isIncluded && (
                  <button
                    type="button"
                    onClick={() => onToggleLock(selectedSec.id)}
                    className={`flex items-center gap-1 px-2 py-1 rounded-sm text-[10px] font-bold transition-colors border flex-shrink-0 ${
                      lockedSectionIds.has(selectedSec.id)
                        ? "bg-amber-500/20 text-amber-400 border-amber-500/60"
                        : "bg-slate-800/80 text-gray-400 hover:text-white border-gray-700"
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
              <div className="p-2.5 sm:p-3 bg-[#0d1323] space-y-2">
                {allExcludedByDays && isIncluded && (
                  <div className="text-[10px] text-red-400">
                    No section fits currently allowed days.
                  </div>
                )}

                <div className="flex items-center gap-1.5">
                  <select
                    disabled={!isIncluded}
                    className="flex-1 min-w-0 bg-[#0a0f1c] text-amber-400 text-[11px] border border-gray-700 rounded-sm px-2 py-1.5 focus:outline-none focus:border-amber-500 disabled:opacity-50"
                    value={selectedSec?.id || ""}
                    onChange={(e) => onSelectSection(course.courseCode, e.target.value)}
                  >
                    <option value="" disabled>
                      Select section...
                    </option>
                    {sectionsToList.map((s) => (
                      <option key={s.id} value={s.id}>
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
                        onClick={() => onEditSection(selectedSec)}
                        aria-label={`Edit ${selectedSec.id}`}
                        title="Edit section"
                        className="p-1.5 rounded-sm border border-gray-700 bg-[#0a0f1c] text-gray-400 hover:text-amber-400 hover:border-amber-500/50 transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSection(selectedSec.id)}
                        aria-label={`Delete ${selectedSec.id}`}
                        title="Remove section from catalog"
                        className="p-1.5 rounded-sm border border-gray-700 bg-[#0a0f1c] text-gray-400 hover:text-red-400 hover:border-red-500/50 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>

                {/* Selected section details */}
                {selectedSec && isIncluded && (
                  <div className="text-[10px] text-gray-400 leading-relaxed flex flex-wrap items-center justify-between gap-1">
                    <span className="truncate" title={selectedSec.facultyName}>
                      {selectedSec.facultyName}
                    </span>
                    <span className="text-gray-500">{summarizeSlots(selectedSec)}</span>
                  </div>
                )}

                {/* Favourite faculty chips */}
                {facultyList.length > 1 && isIncluded && (
                  <div className="pt-1.5 border-t border-gray-800/70">
                    <div className="text-[9px] uppercase tracking-widest text-gray-500 mb-1 flex items-center gap-1">
                      <Star className="w-2.5 h-2.5 text-amber-500" /> Favourite Faculty
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {facultyList.map(([initials, fullName]) => {
                        const starred = courseFavs.includes(initials);
                        return (
                          <button
                            key={initials}
                            type="button"
                            onClick={() => onToggleFavouriteFaculty(course.courseCode, initials)}
                            title={`${starred ? "Remove" : "Prefer"} ${fullName}`}
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm text-[10px] border transition-colors ${
                              starred
                                ? "bg-amber-500/20 border-amber-400/70 text-amber-300 font-bold"
                                : "bg-[#0a0f1c] border-gray-800 text-gray-400 hover:border-gray-600"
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
