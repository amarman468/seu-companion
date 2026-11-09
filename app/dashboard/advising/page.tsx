"use client";

import { useState, useEffect, useMemo } from "react";
import { parseSEUData, checkSectionsConflict, generateAllConflictFreeRoutines, ParsedCourse, ParsedSection } from "@/lib/routine-parser";
import { AlertCircle, RefreshCw, Save, Lock, Sparkles, Folder, CalendarDays } from "lucide-react";
import { importBulkClasses } from "../routine/actions";

// Professional vibrant colors for the dark theme matrix
const MATRIX_COLORS = [
  { bg: "#1e3a8a", border: "#3b82f6", text: "#93c5fd" }, // Blue
  { bg: "#064e3b", border: "#10b981", text: "#6ee7b7" }, // Green
  { bg: "#4c1d95", border: "#8b5cf6", text: "#c4b5fd" }, // Purple
  { bg: "#7f1d1d", border: "#ef4444", text: "#fca5a5" }, // Red
  { bg: "#78350f", border: "#f59e0b", text: "#fcd34d" }, // Amber/Orange
  { bg: "#083344", border: "#06b6d4", text: "#67e8f9" }, // Cyan
];

export default function AdvisingPlannerPage() {
  const [rawText, setRawText] = useState("");
  const [courses, setCourses] = useState<ParsedCourse[]>([]);
  const [selectedSections, setSelectedSections] = useState<ParsedSection[]>([]);
  const [lockedSectionIds, setLockedSectionIds] = useState<Set<string>>(new Set());
  const [allowedDays, setAllowedDays] = useState<Set<string>>(new Set(["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"]));
  
  // States for all generated permutations
  const [allGeneratedRoutines, setAllGeneratedRoutines] = useState<ParsedSection[][]>([]);
  const [currentRoutineIndex, setCurrentRoutineIndex] = useState(0);

  const [isSaving, setIsSaving] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAllGeneratedRoutines([]); // Clear permutations when text changes
    if (!rawText.trim()) {
      setCourses([]);
      return;
    }
    try {
      const parsed = parseSEUData(rawText);
      setCourses(parsed);
      setSelectedSections(prev => {
        const newSelected = [...prev];
        parsed.forEach(course => {
          if (!newSelected.find(s => s.courseCode === course.courseCode)) {
            if (course.sections.length > 0) newSelected.push(course.sections[0]);
          }
        });
        return newSelected.filter(s => parsed.find(c => c.courseCode === s.courseCode));
      });
    } catch (e) {
      console.error("Failed to parse", e);
    }
  }, [rawText]);

  const filteredCourses = useMemo(() => {
    return courses.map(course => ({
      ...course,
      sections: course.sections.filter(sec => 
        sec.slots.every(slot => allowedDays.has(slot.day.toUpperCase()))
      )
    })).filter(course => course.sections.length > 0);
  }, [courses, allowedDays]);

  const currentSections = selectedSections.map(s => ({
    ...s,
    isLocked: lockedSectionIds.has(s.id)
  }));

  const conflicts = useMemo(() => {
    const overlapping: Array<{ secA: ParsedSection; secB: ParsedSection }> = [];
    for (let i = 0; i < currentSections.length; i++) {
      for (let j = i + 1; j < currentSections.length; j++) {
        const res = checkSectionsConflict(currentSections[i], currentSections[j]);
        if (res.conflict) {
          overlapping.push({ secA: currentSections[i], secB: currentSections[j] });
        }
      }
    }
    return overlapping;
  }, [currentSections]);

  const handleSectionSelect = (courseCode: string, sectionId: string) => {
    setAllGeneratedRoutines([]); // Clear permutations on manual change
    const course = courses.find(c => c.courseCode === courseCode);
    if (!course) return;
    const section = course.sections.find(s => s.id === sectionId);
    if (!section) return;
    setSelectedSections(prev => {
      const filtered = prev.filter(s => s.courseCode !== courseCode);
      return [...filtered, section];
    });
  };

  const toggleLock = (sectionId: string) => {
    setAllGeneratedRoutines([]); // Clear permutations on manual change
    setLockedSectionIds(prev => {
      const next = new Set(prev);
      if (next.has(sectionId)) next.delete(sectionId);
      else next.add(sectionId);
      return next;
    });
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsExtracting(true);
    setError("");
    const reader = new FileReader();
    reader.onload = async (event) => {
      const base64 = event.target?.result;
      try {
        const res = await fetch("/api/ai/extract-routine", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ imageBase64: base64 })
        });
        const data = await res.json();
        if (data.text) {
          setRawText(prev => prev ? prev + "\n" + data.text : data.text);
          setSuccess("Extracted text from image!");
          setTimeout(() => setSuccess(""), 3000);
        } else {
          setError(data.error || "Failed to extract.");
        }
      } catch {
        setError("Network error.");
      }
      setIsExtracting(false);
    };
    reader.readAsDataURL(file);
  };

  const runAutoSolver = () => {
    const coursesWithLocks = filteredCourses.map(c => ({
      ...c,
      sections: c.sections.map(s => ({
        ...s,
        isLocked: lockedSectionIds.has(s.id)
      }))
    }));
    const results = generateAllConflictFreeRoutines(coursesWithLocks);
    if (results.length > 0) {
      setAllGeneratedRoutines(results);
      setCurrentRoutineIndex(0);
      setSelectedSections(results[0]);
      setError("");
    } else {
      setAllGeneratedRoutines([]);
      setError("No conflict-free schedule found.");
    }
  };

  const nextCombination = () => {
    if (allGeneratedRoutines.length === 0) return;
    const nextIdx = (currentRoutineIndex + 1) % allGeneratedRoutines.length;
    setCurrentRoutineIndex(nextIdx);
    setSelectedSections(allGeneratedRoutines[nextIdx]);
  };

  const saveToRoutine = async () => {
    if (conflicts.length > 0) return;
    setIsSaving(true);
    setError("");
    const formattedData = currentSections.flatMap((section, index) => {
      // Use fallback tailwind colors for DB logic just in case
      const color = ["#ef4444", "#3b82f6", "#10b981", "#f59e0b", "#8b5cf6", "#06b6d4"][index % 6];
      return section.slots.map(slot => {
        const days = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
        const dayOfWeek = days.indexOf(slot.day.toUpperCase());
        return {
          courseCode: section.courseCode,
          courseName: `${section.courseCode}.${section.section}`,
          teacher: section.facultyName,
          room: slot.room,
          dayOfWeek: dayOfWeek >= 0 ? dayOfWeek : 0,
          startTime: slot.startTime,
          endTime: slot.endTime,
          color,
          alarmEnabled: true,
          alarmMinutesBefore: 15
        };
      });
    });
    const res = await importBulkClasses(formattedData);
    if (res.success) {
      setSuccess("Successfully saved!");
      setTimeout(() => setSuccess(""), 5000);
    } else {
      setError(res.error || "Failed to save.");
    }
    setIsSaving(false);
  };

  const GRID_START = 8;
  const GRID_END = 19;
  const totalHours = GRID_END - GRID_START;
  const DAYS = ["SUN", "MON", "TUE", "WED", "THU", "SAT"];

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#0a0f1c] text-gray-300 font-mono p-4 lg:p-8 relative overflow-hidden">
      {/* Background Grid Pattern */}
      <div className="absolute inset-0 z-0 pointer-events-none opacity-20 bg-[linear-gradient(to_right,#80808012_1px,transparent_1px),linear-gradient(to_bottom,#80808012_1px,transparent_1px)] bg-[size:24px_24px]" />

      <div className="max-w-[1400px] mx-auto relative z-10 space-y-6">
        
        {/* Alerts */}
        {allGeneratedRoutines.length > 0 && conflicts.length === 0 && (
          <div className="border border-amber-500/30 bg-transparent text-amber-500 p-4 rounded-sm shadow-[0_0_10px_rgba(245,158,11,0.05)] mb-6 flex justify-between items-center">
            <div className="text-xs">
              Success! Combination #{currentRoutineIndex + 1} of {allGeneratedRoutines.length} conflict-free routines has been applied.
            </div>
            {allGeneratedRoutines.length > 1 && (
              <button 
                onClick={nextCombination}
                className="text-xs border border-amber-500/30 hover:bg-amber-500/10 px-3 py-1.5 rounded-sm transition-colors"
              >
                Next Combination ({currentRoutineIndex + 1}/{allGeneratedRoutines.length}) &rarr;
              </button>
            )}
          </div>
        )}
        {conflicts.length > 0 && (
          <div className="border border-red-500/50 bg-red-950/40 text-red-400 p-4 rounded-md shadow-[0_0_15px_rgba(239,68,68,0.2)] mb-6">
            <div className="font-bold flex items-center gap-2">
              <AlertCircle className="w-5 h-5" /> TIME CONFLICT DETECTED! ({conflicts.length} overlapping classes)
            </div>
            <ul className="mt-2 text-sm ml-7 list-disc">
              {conflicts.map((c, i) => (
                <li key={i}>{c.secA.courseCode} (Sec {c.secA.section}) & {c.secB.courseCode} (Sec {c.secB.section}) overlap on {c.secA.slots.find(s => c.secB.slots.some(sb => sb.day === s.day))?.day}.</li>
              ))}
            </ul>
          </div>
        )}
        {error && conflicts.length === 0 && (
          <div className="border border-red-500/50 bg-red-950/40 text-red-400 p-4 rounded-md shadow-[0_0_15px_rgba(239,68,68,0.2)] mb-6">
            <div className="font-bold flex items-center gap-2"><AlertCircle className="w-5 h-5" /> ERROR</div>
            <div className="mt-1 text-sm ml-7">{error}</div>
          </div>
        )}
        {success && (
          <div className="border border-green-500/50 bg-green-950/40 text-green-400 p-4 rounded-md shadow-[0_0_15px_rgba(16,185,129,0.2)] mb-6">
            <div className="font-bold">{success}</div>
          </div>
        )}

        <div className="grid lg:grid-cols-12 gap-6">
          
          {/* LEFT COLUMN */}
          <div className="lg:col-span-4 xl:col-span-3 space-y-6">
            
            {/* Panel 1: Input */}
            <div className="border border-gray-800 bg-[#0d1323] p-5 rounded-md shadow-lg">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-amber-500 font-bold flex items-center gap-2 tracking-wider text-sm">
                  <Folder className="w-4 h-4" /> 1. PASTE PORTAL DATA
                </h2>
                <button 
                  onClick={() => setRawText("CSE383.3 [MNAR] Namirah Rasul 0 MON # 10:00 ~ 11:20 @ SEU611 WED # 10:00 ~ 11:20 @ SEU611\nCSE346.20 [TAJU] Md. Taju 1 SUN # 08:00 ~ 10:00 @ SEU804\nCSE415.1 [SMK] 2 MON # 10:00 ~ 11:20 @ SEU412 WED # 10:00 ~ 11:20 @ SEU412\nENG101.5 [FAB] 3 SUN # 13:00 ~ 14:20 @ SEU205 TUE # 13:00 ~ 14:20 @ SEU205")}
                  className="text-[10px] text-gray-400 hover:text-amber-500 transition-colors uppercase tracking-widest"
                >
                  Load Sample
                </button>
              </div>
              <textarea
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                className="w-full h-40 bg-[#0a0f1c] border border-amber-500/30 rounded-sm p-3 text-xs text-amber-500 focus:outline-none focus:border-amber-500 transition-colors resize-none scrollbar-thin scrollbar-thumb-gray-800"
                spellCheck={false}
              />
              <div className="flex gap-2 mt-3">
                <button 
                  className="flex-1 border border-amber-500/50 text-amber-500 hover:bg-amber-500/10 font-bold py-2 rounded-sm text-xs transition-colors uppercase tracking-widest"
                >
                  PARSE & FILTER
                </button>
                <button 
                  onClick={() => setRawText("")}
                  className="border border-gray-700 text-gray-400 hover:text-gray-200 hover:border-gray-500 px-4 py-2 rounded-sm text-xs transition-colors"
                >
                  Clear
                </button>
              </div>
              
              <div className="mt-4 pt-4 border-t border-gray-800">
                <label className={`w-full flex items-center justify-center gap-2 border border-blue-500/30 text-blue-400 hover:bg-blue-500/10 font-bold py-2 rounded-sm text-xs transition-colors cursor-pointer uppercase tracking-widest ${isExtracting ? "opacity-50 pointer-events-none" : ""}`}>
                  <Sparkles className="w-4 h-4" /> {isExtracting ? "EXTRACTING..." : "AI EXTRACT IMAGE"}
                  <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} disabled={isExtracting} />
                </label>
              </div>
            </div>

            {/* Panel 2: Select Courses */}
            <div className="border border-gray-800 bg-[#0d1323] p-5 rounded-md shadow-lg">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-amber-500 font-bold flex items-center gap-2 tracking-wider text-sm">
                  <span className="text-amber-500">☑</span> 2. SELECT & PIN COURSES
                </h2>
                <span className="text-xs text-amber-500">{currentSections.length} Selected</span>
              </div>

              {courses.length > 0 && (
                <div className="mb-4">
                  <div className="flex flex-wrap gap-1">
                    {["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"].map(day => (
                      <button
                        key={day}
                        onClick={() => {
                          setAllGeneratedRoutines([]);
                          setAllowedDays(prev => {
                            const next = new Set(prev);
                            if (next.has(day)) next.delete(day); else next.add(day);
                            return next;
                          });
                        }}
                        className={`px-2 py-1 text-[10px] font-bold transition-all border rounded-sm ${
                          allowedDays.has(day)
                            ? "bg-amber-500/20 text-amber-500 border-amber-500/50"
                            : "bg-[#0a0f1c] text-gray-500 border-gray-800 hover:border-gray-600"
                        }`}
                      >
                        {day}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-3 max-h-[50vh] overflow-y-auto pr-1 scrollbar-thin scrollbar-thumb-gray-800">
                {filteredCourses.length === 0 && courses.length > 0 && (
                  <div className="text-center text-xs text-gray-500 py-4">No sections match selected days.</div>
                )}
                {filteredCourses.map(course => {
                  const selectedSec = currentSections.find(s => s.courseCode === course.courseCode);
                  return (
                    <div key={course.courseCode} className="border border-gray-800 rounded-sm overflow-hidden bg-[#0a0f1c]">
                      <div className="p-3 border-b border-gray-800 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-4 h-4 rounded-sm bg-amber-500 flex items-center justify-center">
                            <span className="text-black text-[10px] font-bold">✓</span>
                          </div>
                          <span className="font-bold text-gray-200 text-sm">{course.courseCode} <span className="text-gray-500 font-normal">({course.sections.length} Sec)</span></span>
                        </div>
                        {selectedSec && (
                          <button
                            onClick={() => toggleLock(selectedSec.id)}
                            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-sm text-xs font-medium transition-colors border ${
                              lockedSectionIds.has(selectedSec.id)
                                ? "bg-amber-500/20 text-amber-400 border-amber-500/50"
                                : "bg-slate-800 text-gray-400 hover:text-white border-gray-700"
                            }`}
                          >
                            <Lock className="w-3 h-3" />
                            {lockedSectionIds.has(selectedSec.id) ? "Locked" : "Lock"}
                          </button>
                        )}
                      </div>
                      <div className="p-3 bg-[#0d1323] flex items-center justify-between">
                        <span className="text-xs text-gray-500">Section:</span>
                        <select
                          className="bg-[#0a0f1c] text-amber-500 text-xs border border-gray-700 rounded-sm px-2 py-1 focus:outline-none focus:border-amber-500 max-w-[150px] truncate"
                          value={selectedSec?.id || ""}
                          onChange={(e) => handleSectionSelect(course.courseCode, e.target.value)}
                        >
                          <option value="" disabled>Select...</option>
                          {course.sections.map(s => (
                            <option key={s.id} value={s.id}>
                              Sec {s.section} ({s.facultyInitials})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

          </div>

          {/* RIGHT COLUMN */}
          <div className="lg:col-span-8 xl:col-span-9 flex flex-col h-full">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-gray-300 font-bold flex items-center gap-2 text-sm tracking-wider">
                <CalendarDays className="w-5 h-5 text-amber-500" /> TIMETABLE MATRIX GRID (08:00 AM ~ 18:30 PM)
              </h2>
            </div>
            <p className="text-xs text-gray-500 mb-4">Classes are dynamically positioned in time slots. Click &quot;Swap Routine&quot; below to explore conflict-free options.</p>

            {/* Grid Container */}
            <div className="flex-1 bg-[#0a0f1c] border border-gray-800 rounded-sm overflow-x-auto shadow-2xl relative flex flex-col">
              <div className="min-w-[800px] flex-1 flex flex-col">
                
                {/* Grid Header */}
                <div className="flex border-b border-gray-800 text-xs font-bold text-gray-400 bg-[#0d1323]">
                  <div className="w-20 flex-shrink-0 border-r border-gray-800 p-3 flex items-center justify-center tracking-widest">DAY/TIME</div>
                  {Array.from({ length: totalHours }).map((_, i) => (
                    <div key={i} className="flex-1 text-center py-3 border-r border-gray-800/50 last:border-0 relative">
                      <span className="bg-[#0d1323] px-1 z-10 relative">{(GRID_START + i).toString().padStart(2, '0')}:00</span>
                    </div>
                  ))}
                </div>

                {/* Grid Body */}
                <div className="flex-1 flex flex-col relative min-h-[500px]">
                  {/* Vertical hour lines */}
                  <div className="absolute inset-0 flex pointer-events-none pl-20">
                    {Array.from({ length: totalHours }).map((_, i) => (
                      <div key={i} className="flex-1 border-r border-gray-800/30 h-full" />
                    ))}
                  </div>

                  {DAYS.map(day => {
                    const daySlots = currentSections.flatMap(section =>
                      section.slots.filter(s => s.day.toUpperCase() === day).map(s => ({ ...s, section }))
                    );
                    return (
                      <div key={day} className="flex-1 border-b border-gray-800 last:border-0 flex relative min-h-[80px]">
                        {/* Day Label */}
                        <div className="w-20 flex-shrink-0 border-r border-gray-800 bg-[#0d1323] flex flex-col items-center justify-center py-2">
                          <span className="font-bold text-gray-200">{day}</span>
                          <span className="text-[10px] text-gray-500 mt-1">{daySlots.length} Classes</span>
                        </div>
                        
                        {/* Timeline Area for the day */}
                        <div className="flex-1 relative">
                          {daySlots.length === 0 ? (
                            <div className="absolute inset-0 flex items-center justify-center text-gray-700 italic text-sm font-mono opacity-50">
                              No Classes Scheduled
                            </div>
                          ) : (
                            daySlots.map((slot, i) => {
                              const startMinFrom8 = slot.startMin - (GRID_START * 60);
                              const endMinFrom8 = slot.endMin - (GRID_START * 60);
                              const leftPerc = (startMinFrom8 / (totalHours * 60)) * 100;
                              const widthPerc = ((endMinFrom8 - startMinFrom8) / (totalHours * 60)) * 100;
                              
                              const courseIndex = courses.findIndex(c => c.courseCode === slot.section.courseCode);
                              const scheme = MATRIX_COLORS[courseIndex % MATRIX_COLORS.length];

                              // Conflicting visually
                              const isConflicting = conflicts.some(c => 
                                (c.secA.id === slot.section.id || c.secB.id === slot.section.id) &&
                                c.secA.slots.some(sa => sa.day === day && c.secB.slots.some(sb => sb.day === day && Math.max(sa.startMin, sb.startMin) < Math.min(sa.endMin, sb.endMin)))
                              );

                              return (
                                <div
                                  key={i}
                                  className={`absolute top-2 bottom-2 border px-2 py-1.5 flex flex-col justify-center overflow-hidden transition-all shadow-lg ${isConflicting ? 'border-red-500 bg-red-900/50 z-20 animate-pulse' : ''}`}
                                  style={{
                                    left: `${leftPerc}%`,
                                    width: `${widthPerc}%`,
                                    backgroundColor: isConflicting ? undefined : scheme.bg + 'cc',
                                    borderColor: isConflicting ? undefined : scheme.border,
                                  }}
                                >
                                  <div className="flex justify-between items-start w-full">
                                    <span className="font-bold text-xs truncate" style={{ color: isConflicting ? '#fca5a5' : scheme.text }}>
                                      {slot.section.courseCode}.{slot.section.section}
                                    </span>
                                  </div>
                                  <div className="text-[10px] mt-1 flex justify-between text-gray-400">
                                    <span className="truncate">@{slot.room}</span>
                                    <span className="truncate ml-1">{slot.section.facultyInitials}</span>
                                  </div>
                                  <div className="text-[9px] text-gray-500 mt-0.5">
                                    {slot.startTime}-{slot.endTime}
                                  </div>
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>

            {/* Bottom Actions */}
            <div className="mt-4 flex gap-4">
              <button 
                onClick={runAutoSolver}
                className="flex-1 bg-amber-500 hover:bg-amber-400 text-black font-bold py-3 rounded-sm flex justify-center items-center gap-2 transition-colors uppercase tracking-widest text-sm shadow-[0_0_15px_rgba(245,158,11,0.3)]"
              >
                <RefreshCw className="w-4 h-4" /> SWAP ROUTINE (CONFLICT-FREE)
              </button>
              <button 
                onClick={saveToRoutine}
                disabled={isSaving || currentSections.length === 0 || conflicts.length > 0}
                className="bg-green-600 hover:bg-green-500 disabled:bg-gray-800 disabled:text-gray-500 disabled:cursor-not-allowed text-white font-bold px-8 py-3 rounded-sm flex justify-center items-center gap-2 transition-colors uppercase tracking-widest text-sm"
              >
                <Save className="w-4 h-4" /> SAVE
              </button>
            </div>

            {/* Legend */}
            <div className="mt-4 flex items-center gap-3 text-xs bg-[#0d1323] p-3 border border-gray-800 rounded-sm">
              <span className="font-bold text-gray-500 tracking-widest">LEGEND:</span>
              <div className="flex flex-wrap gap-4">
                {currentSections.map((sec) => {
                  const scheme = MATRIX_COLORS[courses.findIndex(c => c.courseCode === sec.courseCode) % MATRIX_COLORS.length];
                  return (
                    <div key={sec.id} className="flex items-center gap-2">
                      <div className="w-3 h-3 border" style={{ backgroundColor: scheme.bg, borderColor: scheme.border }}></div>
                      <span className="text-gray-300 font-bold">{sec.courseCode} <span className="text-gray-500 font-normal">(Sec {sec.section})</span></span>
                    </div>
                  );
                })}
              </div>
            </div>

          </div>
        </div>

        {/* Footer Credit */}
        <footer className="mt-12 pt-6 border-t border-gray-800/50 text-center text-[10px] text-gray-500 font-mono pb-8 uppercase tracking-widest">
          <p>
            Inspired by the <a href="https://seuroutineplan.netlify.app/" target="_blank" rel="noopener noreferrer" className="text-amber-500/60 hover:text-amber-500 transition-colors underline decoration-amber-500/30 underline-offset-4 font-bold">SEU Course Routine Generator</a> created by Imtiaj Ahmed
          </p>
        </footer>

      </div>
    </div>
  );
}
