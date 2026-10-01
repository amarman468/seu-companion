"use client";

import React, { useState, useEffect,  } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Plus,
  X,
  Trash2,
  TrendingUp,
  ChevronDown,
  ChevronUp,
  Calculator,
  Download,
  Lightbulb,
  Wand2,
  Loader2,
} from "lucide-react";
import { GRADING_SCALE, getGradePoint, calculateGPA } from "@/lib/constants";
import { getSemesters, syncSemesters } from "./actions";
import { getCourses } from "../routine/actions";

interface CourseGrade {
  id: string;
  courseName: string;
  credits: number;
  grade: string;
  gradePoint: number;
}

interface Semester {
  id: string;
  name: string;
  courses: CourseGrade[];
  isOpen: boolean;
}




export default function CGPAPage() {
  const [semesters, setSemesters] = useState<Semester[]>([]);
  const [courses, setCourses] = useState<{code: string, title: string, credits: number}[]>([]);
  const [whatIfMode, setWhatIfMode] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  useEffect(() => {
    Promise.all([getSemesters(), getCourses()]).then(([semRes, crsRes]) => {
      if (semRes.data && semRes.data.length > 0) {
        setSemesters(semRes.data as Semester[]);
      } else {
        setSemesters([{ id: Date.now().toString(), name: "Semester 1", isOpen: true, courses: [] }]);
      }
      if (crsRes.data) setCourses(crsRes.data);
    });
  }, []);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await syncSemesters(semesters);
    } finally {
      setIsSaving(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsExtracting(true);
    const reader = new FileReader();
    reader.onload = async (event) => {
      const base64String = event.target?.result as string;

      try {
        const res = await fetch("/api/ai/extract-cgpa", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ imageBase64: base64String }),
        });

        const result = await res.json();
        if (result.data && Array.isArray(result.data)) {
          // Map extracted data to Semester state format
          const newSemesters = result.data.map((sem: any, index: number) => ({
            id: Date.now().toString() + index,
            name: sem.name || `Semester ${semesters.length + index + 1}`,
            isOpen: true,
            courses: (sem.courses || []).map((c: any, cIndex: number) => ({
              id: Date.now().toString() + index + cIndex,
              courseName: c.courseName || "Unknown Course",
              credits: c.credits || 3,
              grade: c.grade || "A",
              gradePoint: c.gradePoint || getGradePoint(c.grade || "A"),
            })),
          }));
          
          setSemesters((prev) => [...newSemesters, ...prev]);
        } else {
          alert(`Extraction failed: ${result.error || "Could not parse JSON. The AI might have struggled to read this image."}`);
        }
      } catch (error: any) {
        console.error("Extraction error:", error);
        alert(`Extraction failed: ${error.message || "An unexpected error occurred."}`);
      } finally {
        setIsExtracting(false);
        if (fileInputRef.current) fileInputRef.current.value = "";
      }
    };
    reader.readAsDataURL(file);
  };

  const addSemester = () => {
    const newSemester: Semester = {
      id: Date.now().toString(),
      name: `Semester ${semesters.length + 1}`,
      courses: [],
      isOpen: true,
    };
    setSemesters([newSemester, ...semesters]);
  };

  const addCourse = (semesterId: string) => {
    setSemesters((prev) =>
      prev.map((s) =>
        s.id === semesterId
          ? {
              ...s,
              courses: [
                ...s.courses,
                {
                  id: Date.now().toString(),
                  courseName: "",
                  credits: 3,
                  grade: "A",
                  gradePoint: 4.0,
                },
              ],
            }
          : s
      )
    );
  };

  const updateCourse = (
    semesterId: string,
    courseId: string,
    field: string,
    value: string | number
  ) => {
    setSemesters((prev) =>
      prev.map((s) =>
        s.id === semesterId
          ? {
              ...s,
              courses: s.courses.map((c) => {
                if (c.id !== courseId) return c;
                const updated = { ...c, [field]: value };
                if (field === "grade") {
                  updated.gradePoint = getGradePoint(value as string);
                }
                return updated;
              }),
            }
          : s
      )
    );
  };

  const deleteCourse = (semesterId: string, courseId: string) => {
    setSemesters((prev) =>
      prev.map((s) =>
        s.id === semesterId
          ? { ...s, courses: s.courses.filter((c) => c.id !== courseId) }
          : s
      )
    );
  };

  const deleteSemester = (semesterId: string) => {
    setSemesters((prev) => prev.filter((s) => s.id !== semesterId));
  };

  const toggleSemester = (semesterId: string) => {
    setSemesters((prev) =>
      prev.map((s) =>
        s.id === semesterId ? { ...s, isOpen: !s.isOpen } : s
      )
    );
  };

  const getSemesterGPA = (courses: CourseGrade[]) => {
    if (courses.length === 0) return 0;
    return calculateGPA(
      courses.map((c) => ({ credits: c.credits, gradePoint: c.gradePoint }))
    );
  };

  const getTotalCredits = () => {
    return semesters.reduce(
      (sum, s) => sum + s.courses.reduce((cs, c) => cs + c.credits, 0),
      0
    );
  };

  const getCGPA = () => {
    const allSemesters = semesters
      .filter((s) => s.courses.length > 0)
      .map((s) => ({
        gpa: getSemesterGPA(s.courses),
        totalCredits: s.courses.reduce((sum, c) => sum + c.credits, 0),
      }));
    if (allSemesters.length === 0) return 0;
    const totalCredits = allSemesters.reduce((s, sem) => s + sem.totalCredits, 0);
    const weightedSum = allSemesters.reduce(
      (s, sem) => s + sem.gpa * sem.totalCredits,
      0
    );
    return totalCredits > 0
      ? Number((weightedSum / totalCredits).toFixed(2))
      : 0;
  };

  const cgpa = getCGPA();
  const totalCredits = getTotalCredits();

  const getGPAColor = (gpa: number) => {
    if (gpa >= 3.7) return "#22c55e";
    if (gpa >= 3.0) return "#3b82f6";
    if (gpa >= 2.5) return "#f59e0b";
    return "#ef4444";
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">CGPA Calculator</h1>
          <p className="text-text-secondary text-sm mt-1">
            Track your grades with SEU&apos;s grading scale
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleSave}
            disabled={isSaving}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 text-white text-sm font-medium hover:shadow-lg hover:shadow-emerald-500/25 transition-all hover:-translate-y-0.5 disabled:opacity-50"
          >
            {isSaving ? "Saving..." : "Save Grades"}
          </button>
          <button
            onClick={() => setShowExportModal(true)}
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-medium bg-bg-card border border-border text-text-secondary hover:text-text-primary hover:border-accent/40 transition-all"
          >
            <Download className="w-4 h-4 text-accent" />
            Export PDF
          </button>
          <button
            onClick={() => setWhatIfMode(!whatIfMode)}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all ${
              whatIfMode
                ? "bg-accent/20 text-accent border border-accent/30"
                : "glass text-text-secondary hover:text-text-primary"
            }`}
          >
            <Lightbulb className="w-4 h-4" />
            What-If Mode
          </button>
          
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileUpload}
            accept="image/*"
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={isExtracting}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white text-sm font-medium hover:shadow-lg hover:shadow-violet-500/25 transition-all hover:-translate-y-0.5 disabled:opacity-50"
          >
            {isExtracting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Extracting...
              </>
            ) : (
              <>
                <Wand2 className="w-4 h-4" />
                Extract from UMS
              </>
            )}
          </button>
          
          <button
            onClick={addSemester}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-primary-light to-primary text-white text-sm font-medium hover:shadow-lg hover:shadow-primary/25 transition-all hover:-translate-y-0.5"
          >
            <Plus className="w-4 h-4" />
            Add Semester
          </button>
        </div>
      </div>

      {/* CGPA Summary Card */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-card p-6"
      >
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-text-muted uppercase tracking-wider font-medium">
              Cumulative GPA
            </p>
            <div className="flex items-baseline gap-2 mt-1">
              <span
                className="text-5xl font-bold"
                style={{ color: getGPAColor(cgpa) }}
              >
                {cgpa.toFixed(2)}
              </span>
              <span className="text-text-muted text-sm">/ 4.00</span>
            </div>
            <p className="text-text-secondary text-sm mt-2">
              {totalCredits} credits completed • {semesters.length} semester
              {semesters.length !== 1 ? "s" : ""}
            </p>
          </div>

          {/* GPA Ring */}
          <div className="relative w-24 h-24 flex-shrink-0">
            <svg className="w-full h-full -rotate-90">
              <circle
                cx="48"
                cy="48"
                r="40"
                fill="none"
                stroke="currentColor"
                strokeWidth="6"
                className="text-bg-card"
              />
              <circle
                cx="48"
                cy="48"
                r="40"
                fill="none"
                stroke={getGPAColor(cgpa)}
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={`${(cgpa / 4) * 251.2} 251.2`}
                className="transition-all duration-1000"
              />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="text-lg font-bold" style={{ color: getGPAColor(cgpa) }}>
                {Math.round((cgpa / 4) * 100)}%
              </span>
            </div>
          </div>
        </div>

        {whatIfMode && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            className="mt-4 p-3 rounded-xl bg-accent/10 border border-accent/20"
          >
            <div className="flex items-center gap-2 text-accent text-sm">
              <Lightbulb className="w-4 h-4" />
              <span className="font-medium">What-If Mode Active</span>
            </div>
            <p className="text-xs text-text-secondary mt-1">
              Add a new semester and experiment with different grades to see how
              they affect your CGPA.
            </p>
          </motion.div>
        )}
      </motion.div>

      {/* Semesters */}
      <div className="space-y-4">
        {semesters.map((semester, si) => {
          const semGPA = getSemesterGPA(semester.courses);
          const semCredits = semester.courses.reduce(
            (sum, c) => sum + c.credits,
            0
          );

          return (
            <motion.div
              key={semester.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: si * 0.05 }}
              className="glass-card overflow-hidden"
            >
              {/* Semester Header */}
              <button
                onClick={() => toggleSemester(semester.id)}
                className="w-full flex items-center justify-between p-4 hover:bg-bg-card-hover/50 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center"
                    style={{ backgroundColor: `${getGPAColor(semGPA)}15` }}
                  >
                    <TrendingUp
                      className="w-5 h-5"
                      style={{ color: getGPAColor(semGPA) }}
                    />
                  </div>
                  <div className="text-left">
                    <p className="font-semibold text-sm">{semester.name}</p>
                    <p className="text-xs text-text-muted">
                      {semester.courses.length} courses • {semCredits} credits
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span
                    className="text-lg font-bold"
                    style={{ color: getGPAColor(semGPA) }}
                  >
                    {semGPA.toFixed(2)}
                  </span>
                  {semester.isOpen ? (
                    <ChevronUp className="w-4 h-4 text-text-muted" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-text-muted" />
                  )}
                </div>
              </button>

              {/* Courses */}
              <AnimatePresence>
                {semester.isOpen && (
                  <motion.div
                    initial={{ height: 0 }}
                    animate={{ height: "auto" }}
                    exit={{ height: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="px-4 pb-4 space-y-2">
                      {/* Header Row */}
                      <div className="grid grid-cols-12 gap-2 text-xs text-text-muted font-medium px-1">
                        <span className="col-span-5">Course</span>
                        <span className="col-span-2 text-center">Credits</span>
                        <span className="col-span-2 text-center">Grade</span>
                        <span className="col-span-2 text-center">Points</span>
                        <span className="col-span-1" />
                      </div>

                      {semester.courses.map((course) => (
                        <div
                          key={course.id}
                          className="grid grid-cols-12 gap-2 items-center"
                        >
                          <div className="col-span-5">
                            <input
                              type="text"
                              list="course-list"
                              value={course.courseName}
                              onChange={(e) => {
                                const val = e.target.value;
                                updateCourse(semester.id, course.id, "courseName", val);
                                const matched = courses.find(c => `${c.code} - ${c.title}` === val);
                                if (matched) {
                                  updateCourse(semester.id, course.id, "credits", matched.credits);
                                }
                              }}
                              placeholder="Course name"
                              className="w-full px-3 py-2 rounded-lg bg-bg-card border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-primary-light transition-all"
                            />
                            <datalist id="course-list">
                              {courses.map(c => (
                                <option key={c.code} value={`${c.code} - ${c.title}`} />
                              ))}
                            </datalist>
                          </div>
                          <div className="col-span-2">
                            <select
                              value={course.credits}
                              onChange={(e) =>
                                updateCourse(
                                  semester.id,
                                  course.id,
                                  "credits",
                                  Number(e.target.value)
                                )
                              }
                              className="w-full px-2 py-2 rounded-lg bg-bg-card border border-border text-sm text-text-primary text-center focus:outline-none focus:border-primary-light transition-all"
                            >
                              {[1, 1.5, 2, 3, 4].map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="col-span-2">
                            <select
                              value={course.grade}
                              onChange={(e) =>
                                updateCourse(
                                  semester.id,
                                  course.id,
                                  "grade",
                                  e.target.value
                                )
                              }
                              className="w-full px-2 py-2 rounded-lg bg-bg-card border border-border text-sm text-text-primary text-center focus:outline-none focus:border-primary-light transition-all"
                            >
                              {GRADING_SCALE.map((g) => (
                                <option key={g.grade} value={g.grade}>
                                  {g.grade}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="col-span-2 text-center">
                            <span
                              className="text-sm font-medium"
                              style={{
                                color: getGPAColor(course.gradePoint),
                              }}
                            >
                              {course.gradePoint.toFixed(2)}
                            </span>
                          </div>
                          <div className="col-span-1 text-center">
                            <button
                              onClick={() =>
                                deleteCourse(semester.id, course.id)
                              }
                              className="p-1 rounded-lg hover:bg-danger/20 text-text-muted hover:text-danger transition-all"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}

                      {/* Add Course + Delete Semester */}
                      <div className="flex items-center justify-between pt-2">
                        <button
                          onClick={() => addCourse(semester.id)}
                          className="flex items-center gap-1.5 text-sm text-accent hover:text-accent-glow transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Add Course
                        </button>
                        <button
                          onClick={() => deleteSemester(semester.id)}
                          className="flex items-center gap-1.5 text-xs text-text-muted hover:text-danger transition-colors"
                        >
                          <Trash2 className="w-3 h-3" />
                          Remove Semester
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          );
        })}
      </div>

      {/* Grading Scale Reference */}
      <details className="glass-card p-4">
        <summary className="flex items-center gap-2 cursor-pointer text-sm font-medium text-text-secondary">
          <Calculator className="w-4 h-4" />
          SEU Grading Scale Reference
        </summary>
        <div className="mt-3 grid grid-cols-3 sm:grid-cols-5 gap-2">
          {GRADING_SCALE.map((g) => (
            <div
              key={g.grade}
              className="text-center p-2 rounded-lg bg-bg-card border border-border"
            >
              <span className="text-sm font-bold" style={{ color: getGPAColor(g.point) }}>
                {g.grade}
              </span>
              <span className="block text-xs text-text-muted">
                {g.point.toFixed(2)}
              </span>
            </div>
          ))}
        </div>
      </details>

      {/* Export / Transcript Modal */}
      {showExportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-bg-dark border border-border rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-6 shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-border pb-4">
              <div>
                <h2 className="text-lg font-bold text-text-primary">Academic Grade Report</h2>
                <p className="text-xs text-text-muted">Unofficial Transcript Preview</p>
              </div>
              <button
                onClick={() => setShowExportModal(false)}
                className="p-1 rounded-lg hover:bg-bg-card text-text-muted hover:text-text-primary"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Printable Transcript Card */}
            <div className="bg-bg-card p-6 rounded-xl border border-border space-y-5 print:border-none">
              <div className="text-center border-b border-border/80 pb-4 space-y-1">
                <h3 className="text-xl font-bold tracking-wide text-text-primary">
                  SOUTHEAST UNIVERSITY
                </h3>
                <p className="text-xs text-text-muted">
                  251/A & 252, Tejgaon I/A, Dhaka-1208, Bangladesh
                </p>
                <div className="inline-block mt-2 px-3 py-1 rounded bg-primary/20 text-accent text-xs font-semibold uppercase tracking-wider">
                  Unofficial Grade Sheet
                </div>
              </div>

              {/* Student Details */}
              <div className="grid grid-cols-2 gap-3 text-xs bg-bg-dark/50 p-3 rounded-lg border border-border/50">
                <div>
                  <span className="text-text-muted">Student Name: </span>
                  <strong className="text-text-primary">Arman Sheikh</strong>
                </div>
                <div>
                  <span className="text-text-muted">Student ID: </span>
                  <strong className="text-accent font-mono">2021000000045</strong>
                </div>
                <div>
                  <span className="text-text-muted">Department: </span>
                  <strong className="text-text-primary">Computer Science & Engineering</strong>
                </div>
                <div>
                  <span className="text-text-muted">Degree: </span>
                  <strong className="text-text-primary">B.Sc. in CSE</strong>
                </div>
              </div>

              {/* Semesters and Courses */}
              <div className="space-y-4">
                {semesters.map((sem) => (
                  <div key={sem.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-bold text-text-primary border-b border-border/40 pb-1">
                      <span>{sem.name}</span>
                      <span className="text-accent">
                        Semester GPA: {getSemesterGPA(sem.courses).toFixed(2)}
                      </span>
                    </div>

                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="text-text-muted border-b border-border/30">
                          <th className="py-1">Course Title</th>
                          <th className="py-1 text-center">Credits</th>
                          <th className="py-1 text-center">Grade</th>
                          <th className="py-1 text-right">Points</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/20">
                        {sem.courses.map((c) => (
                          <tr key={c.id}>
                            <td className="py-1.5 text-text-secondary">{c.courseName}</td>
                            <td className="py-1.5 text-center text-text-muted">{c.credits}</td>
                            <td className="py-1.5 text-center font-bold text-text-primary">
                              {c.grade}
                            </td>
                            <td className="py-1.5 text-right font-mono text-accent">
                              {(c.credits * c.gradePoint).toFixed(2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))}
              </div>

              {/* Summary Footer */}
              <div className="flex items-center justify-between pt-4 border-t border-border bg-bg-dark/40 p-3 rounded-lg">
                <div>
                  <span className="text-xs text-text-muted">Total Credits Earned: </span>
                  <strong className="text-sm text-text-primary">{totalCredits}</strong>
                </div>
                <div>
                  <span className="text-xs text-text-muted">Cumulative CGPA: </span>
                  <strong className="text-base text-accent font-bold font-mono">
                    {cgpa.toFixed(2)} / 4.00
                  </strong>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setShowExportModal(false)}
                className="px-4 py-2 rounded-xl text-sm font-medium border border-border text-text-secondary hover:text-text-primary"
              >
                Close
              </button>
              <button
                onClick={() => window.print()}
                className="px-5 py-2 rounded-xl text-sm font-semibold bg-gradient-to-r from-primary to-accent hover:opacity-90 text-white flex items-center gap-2 shadow-lg"
              >
                <Download className="w-4 h-4" />
                Print / Save PDF
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
