"use client";

import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { acquireBodyScrollLock } from "@/lib/scroll-lock";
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
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import {
  GRADING_SCALE,
  NON_GPA_GRADES,
  CREDIT_OPTIONS,
  getGradePoint,
  isNonGpaGrade,
  normalizeTranscriptGrade,
  calculateGPA,
  calculateExactCGPA,
  calculateEarnedCredits,
} from "@/lib/constants";
import { getSemesters, syncSemesters } from "./actions";
import { getCourses } from "../routine/actions";

const ALLOWED_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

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
  const [whatIfSnapshot, setWhatIfSnapshot] = useState<Semester[] | null>(null);
  const [studentInfo, setStudentInfo] = useState({
    name: "Student",
    studentId: "N/A",
    department: "General Academic",
  });
  const [courses, setCourses] = useState<{ code: string; title: string; credits: number }[]>([]);
  const [whatIfMode, setWhatIfMode] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractProgress, setExtractProgress] = useState<{ done: number; total: number } | null>(
    null
  );
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const bannerTimerRef = React.useRef<number | null>(null);

  const loadData = React.useCallback(async () => {
    setIsLoadingData(true);
    setLoadError(null);
    try {
      const [semRes, crsRes] = await Promise.all([getSemesters(), getCourses()]);
      if (semRes.error) {
        setLoadError(semRes.error);
        return;
      }
      if (semRes.data && semRes.data.length > 0) {
        setSemesters(semRes.data as Semester[]);
      } else {
        setSemesters([
          { id: Date.now().toString(), name: "Semester 1", isOpen: true, courses: [] },
        ]);
      }
      setHasUnsavedChanges(false);
      if (semRes.student) {
        setStudentInfo(semRes.student);
      }
      if (crsRes.data) setCourses(crsRes.data);
    } catch {
      setLoadError("Could not load your saved grades. Please retry before saving.");
    } finally {
      setIsLoadingData(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getSemesters(), getCourses()])
      .then(([semRes, crsRes]) => {
        if (cancelled) return;
        if (semRes.error) {
          setLoadError(semRes.error);
          return;
        }
        if (semRes.data && semRes.data.length > 0) {
          setSemesters(semRes.data as Semester[]);
        } else {
          setSemesters([
            { id: Date.now().toString(), name: "Semester 1", isOpen: true, courses: [] },
          ]);
        }
        if (semRes.student) {
          setStudentInfo(semRes.student);
        }
        if (crsRes.data) setCourses(crsRes.data);
      })
      .catch(() => {
        if (!cancelled) {
          setLoadError("Could not load your saved grades. Please retry before saving.");
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoadingData(false);
      });

    return () => {
      cancelled = true;
      if (bannerTimerRef.current !== null) window.clearTimeout(bannerTimerRef.current);
    };
  }, []);

  // Warn before leaving with unsaved transcript edits
  useEffect(() => {
    if (!hasUnsavedChanges || whatIfMode) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedChanges, whatIfMode]);

  // Escape key & scroll lock for transcript modal
  useEffect(() => {
    if (!showExportModal) return;
    const releaseLock = acquireBodyScrollLock();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowExportModal(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      releaseLock();
    };
  }, [showExportModal]);

  const toggleWhatIfMode = () => {
    if (!whatIfMode) {
      // Deep snapshot real semesters so hypothetical edits can be discarded cleanly
      setWhatIfSnapshot(JSON.parse(JSON.stringify(semesters)) as Semester[]);
      setWhatIfMode(true);
    } else {
      if (whatIfSnapshot) {
        setSemesters(whatIfSnapshot);
      }
      setWhatIfSnapshot(null);
      setWhatIfMode(false);
    }
  };

  const handleSave = async () => {
    if (loadError || isLoadingData) {
      setStatusBanner({
        type: "error",
        text: "Cannot save while your existing transcript failed to load. Please retry loading first.",
      });
      return;
    }

    if (whatIfMode) {
      setStatusBanner({
        type: "error",
        text: "Exit What-If Mode before saving real transcript grades.",
      });
      return;
    }

    const hadEmptyCourse = semesters.some((s) =>
      s.courses.some((c) => c.courseName.trim().length === 0)
    );
    if (hadEmptyCourse) {
      setStatusBanner({
        type: "error",
        text: "Please enter a course name for every added course (or remove blank rows) before saving.",
      });
      return;
    }

    const cleaned = semesters.map((s) => ({
      name: s.name.trim() || "Untitled Semester",
      courses: s.courses.map((c) => ({
        courseName: c.courseName.trim(),
        credits: c.credits,
        grade: c.grade,
      })),
    }));

    setIsSaving(true);
    setStatusBanner(null);
    try {
      const res = await syncSemesters(cleaned);
      if (res.error) {
        setStatusBanner({ type: "error", text: res.error });
      } else {
        setHasUnsavedChanges(false);
        setStatusBanner({ type: "success", text: "Grades saved successfully!" });
        if (bannerTimerRef.current !== null) window.clearTimeout(bannerTimerRef.current);
        bannerTimerRef.current = window.setTimeout(() => {
          setStatusBanner(null);
          bannerTimerRef.current = null;
        }, 3500);
      }
    } catch {
      setStatusBanner({
        type: "error",
        text: "Network error while saving grades. Please try again.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const readFileAsDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") resolve(reader.result);
        else reject(new Error("Could not read image"));
      };
      reader.onerror = () => reject(new Error("Could not read image"));
      reader.onabort = () => reject(new Error("Image read cancelled"));
      reader.readAsDataURL(file);
    });

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files ?? []);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (selectedFiles.length === 0) return;

    if (whatIfMode) {
      setStatusBanner({
        type: "error",
        text: "Exit What-If Mode before importing UMS screenshots so imported grades are not discarded.",
      });
      return;
    }

    const MAX_BATCH = 10;
    const filesToProcess = selectedFiles.slice(0, MAX_BATCH);
    const warnings: string[] = [];
    if (selectedFiles.length > MAX_BATCH) {
      warnings.push(`Only the first ${MAX_BATCH} screenshots were processed (limit ${MAX_BATCH}).`);
    }

    const validFiles: File[] = [];
    for (const file of filesToProcess) {
      if (file.type && !ALLOWED_IMAGE_MIMES.has(file.type)) {
        warnings.push(`"${file.name}" skipped (only JPEG, PNG, WebP, or GIF images are supported).`);
      } else if (file.size > 3 * 1024 * 1024) {
        warnings.push(`"${file.name}" skipped (exceeds 3MB limit).`);
      } else {
        validFiles.push(file);
      }
    }

    if (validFiles.length === 0) {
      setStatusBanner({ type: "error", text: warnings.join(" ") });
      return;
    }

    interface ExtractedCourse {
      courseName?: string;
      credits?: number;
      grade?: string;
    }
    interface ExtractedSemester {
      name?: string;
      courses?: ExtractedCourse[];
    }

    setIsExtracting(true);
    setExtractProgress({ done: 0, total: validFiles.length });
    setStatusBanner(null);

    const allExtracted: ExtractedSemester[] = [];
    let succeededImages = 0;

    try {
      for (let i = 0; i < validFiles.length; i++) {
        const file = validFiles[i];
        try {
          const base64String = await readFileAsDataUrl(file);
          const res = await fetch("/api/ai/extract-cgpa", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ imageBase64: base64String }),
          });
          const result = await res.json().catch(() => ({}));
          if (res.ok && Array.isArray(result.data) && result.data.length > 0) {
            allExtracted.push(...(result.data as ExtractedSemester[]));
            succeededImages++;
          } else {
            warnings.push(
              `"${file.name}": ${result.error || "could not extract grades from this image."}`
            );
            if (res.status === 429 || res.status === 503) break;
          }
        } catch (error: unknown) {
          console.error("Extraction error:", error);
          warnings.push(`"${file.name}": network or file read error.`);
        } finally {
          setExtractProgress({ done: i + 1, total: validFiles.length });
        }
      }

      if (allExtracted.length > 0) {
        const nowId = Date.now();
        // Merge split screenshots belonging to the same semester name
        const mergedExtracted: ExtractedSemester[] = [];
        for (const sem of allExtracted) {
          const cleanName = sem.name?.trim();
          const existing = cleanName
            ? mergedExtracted.find(
                (m) => m.name?.trim().toLowerCase() === cleanName.toLowerCase()
              )
            : undefined;
          if (existing) {
            const seenNames = new Set(
              (existing.courses || []).map((c) => (c.courseName || "").trim().toLowerCase())
            );
            for (const c of sem.courses || []) {
              const key = (c.courseName || "").trim().toLowerCase();
              if (!key || !seenNames.has(key)) {
                existing.courses = [...(existing.courses || []), c];
                if (key) seenNames.add(key);
              }
            }
          } else {
            mergedExtracted.push({
              name: cleanName,
              courses: [...(sem.courses || [])],
            });
          }
        }

        setSemesters((prev) => {
          // Drop untouched blank placeholder semesters (e.g. initial "Semester 1" with 0 courses)
          const base = prev.filter(
            (s) => !(s.courses.length === 0 && /^Semester\s+\d+$/i.test(s.name.trim()))
          );
          const next = base.map((s) => ({ ...s, courses: [...s.courses] }));

          mergedExtracted.forEach((sem, index) => {
            const resolvedName = sem.name || `Semester ${next.length + 1}`;
            const incomingCourses = (sem.courses || []).map((c, cIndex) => {
              const resolvedGrade = normalizeTranscriptGrade(c.grade || "A");
              const resolvedPoint = getGradePoint(resolvedGrade);
              return {
                id: `${nowId}-${index}-${cIndex}`,
                courseName: c.courseName || "Unknown Course",
                credits: typeof c.credits === "number" && c.credits >= 0 ? c.credits : 3,
                grade: resolvedGrade,
                gradePoint: resolvedPoint,
              };
            });

            const existingIdx = next.findIndex(
              (s) => s.name.trim().toLowerCase() === resolvedName.trim().toLowerCase()
            );
            if (existingIdx >= 0) {
              const existing = next[existingIdx];
              const seenNames = new Set(
                existing.courses.map((c) => c.courseName.trim().toLowerCase())
              );
              for (const course of incomingCourses) {
                const key = course.courseName.trim().toLowerCase();
                if (!key || !seenNames.has(key)) {
                  existing.courses.push(course);
                  if (key) seenNames.add(key);
                }
              }
              existing.isOpen = true;
            } else {
              next.push({
                id: `${nowId}-${index}`,
                name: resolvedName,
                isOpen: true,
                courses: incomingCourses,
              });
            }
          });

          return next;
        });

        setHasUnsavedChanges(true);
        setStatusBanner({
          type: "success",
          text:
            warnings.length > 0
              ? `Extracted ${mergedExtracted.length} semester(s) from ${succeededImages}/${validFiles.length} screenshot(s). ${warnings.slice(0, 2).join(" ")}`
              : `Extracted ${mergedExtracted.length} semester(s) from ${succeededImages} UMS screenshot(s). Review and click Save Grades.`,
        });
      } else {
        setStatusBanner({
          type: "error",
          text: warnings[0] || "Could not extract grades from the selected image(s).",
        });
      }
    } finally {
      setIsExtracting(false);
      setExtractProgress(null);
    }
  };

  const addSemester = () => {
    const newSemester: Semester = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: `Semester ${semesters.length + 1}`,
      courses: [],
      isOpen: true,
    };
    setSemesters((prev) => [...prev, newSemester]);
    if (!whatIfMode) setHasUnsavedChanges(true);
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
                  id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  courseName: "",
                  credits: 3,
                  grade: "A",
                  gradePoint: getGradePoint("A"),
                },
              ],
            }
          : s
      )
    );
    if (!whatIfMode) setHasUnsavedChanges(true);
  };

  const updateSemesterName = (semesterId: string, name: string) => {
    setSemesters((prev) => prev.map((s) => (s.id === semesterId ? { ...s, name } : s)));
    if (!whatIfMode) setHasUnsavedChanges(true);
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
    if (!whatIfMode) setHasUnsavedChanges(true);
  };

  const deleteCourse = (semesterId: string, courseId: string) => {
    setSemesters((prev) =>
      prev.map((s) =>
        s.id === semesterId
          ? { ...s, courses: s.courses.filter((c) => c.id !== courseId) }
          : s
      )
    );
    if (!whatIfMode) setHasUnsavedChanges(true);
  };

  const deleteSemester = (semesterId: string) => {
    setSemesters((prev) => prev.filter((s) => s.id !== semesterId));
    if (!whatIfMode) setHasUnsavedChanges(true);
  };

  const toggleSemester = (semesterId: string) => {
    setSemesters((prev) =>
      prev.map((s) => (s.id === semesterId ? { ...s, isOpen: !s.isOpen } : s))
    );
  };

  const getSemesterGPA = (semCourses: CourseGrade[]) => {
    if (semCourses.length === 0) return 0;
    return calculateGPA(semCourses);
  };

  // Retake-aware exact course-weighted CGPA and earned credits (excludes F/W/I/U)
  const cgpa = calculateExactCGPA(semesters);
  const totalCredits = calculateEarnedCredits(semesters);

  const getGPAColor = (gpa: number) => {
    if (gpa >= 3.7) return "#22c55e";
    if (gpa >= 3.0) return "#3b82f6";
    if (gpa >= 2.5) return "#f59e0b";
    return "#ef4444";
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className={showExportModal ? "no-print space-y-6" : "space-y-6"}>
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">CGPA Calculator</h1>
          <p className="text-text-secondary text-sm mt-1">
            Track your grades with SEU&apos;s official UGC grading scale
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleSave}
            disabled={isSaving || whatIfMode || Boolean(loadError) || isLoadingData}
            title={
              loadError
                ? "Retry loading saved grades before saving"
                : whatIfMode
                  ? "Exit What-If Mode to save real grades"
                  : "Save grades to account"
            }
            className="flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 text-white text-xs sm:text-sm font-medium hover:shadow-lg hover:shadow-emerald-500/25 transition-all hover:-translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSaving ? "Saving..." : hasUnsavedChanges && !whatIfMode ? "Save Grades *" : "Save Grades"}
          </button>
          <button
            onClick={() => setShowExportModal(true)}
            className="flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium bg-bg-card border border-border text-text-secondary hover:text-text-primary hover:border-accent/40 transition-all"
          >
            <Download className="w-4 h-4 text-accent" />
            Export PDF
          </button>
          <button
            onClick={toggleWhatIfMode}
            className={`flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-medium transition-all ${
              whatIfMode
                ? "bg-accent/20 text-accent border border-accent/30"
                : "glass text-text-secondary hover:text-text-primary"
            }`}
          >
            <Lightbulb className="w-4 h-4" />
            {whatIfMode ? "Exit What-If" : "What-If Mode"}
          </button>

          <input
            type="file"
            multiple
            ref={fileInputRef}
            onChange={handleFileUpload}
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={isExtracting || whatIfMode || Boolean(loadError) || isLoadingData}
            title={
              whatIfMode
                ? "Exit What-If Mode to import UMS screenshots"
                : "Select 1 or multiple UMS transcript screenshots (up to 10)"
            }
            className="flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white text-xs sm:text-sm font-medium hover:shadow-lg hover:shadow-violet-500/25 transition-all hover:-translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isExtracting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                {extractProgress && extractProgress.total > 1
                  ? `Extracting ${extractProgress.done}/${extractProgress.total}...`
                  : "Extracting..."}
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
            className="flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl bg-gradient-to-r from-primary-light to-primary text-white text-xs sm:text-sm font-medium hover:shadow-lg hover:shadow-primary/25 transition-all hover:-translate-y-0.5"
          >
            <Plus className="w-4 h-4" />
            Add Semester
          </button>
        </div>
      </div>

      {loadError && (
        <div
          role="alert"
          className="p-4 rounded-xl border bg-danger/10 border-danger/30 text-danger text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{loadError} Saving is disabled to protect your existing transcript.</span>
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            className="px-3 py-1.5 rounded-lg bg-danger/20 hover:bg-danger/30 text-danger font-medium text-xs self-start sm:self-auto"
          >
            Retry Loading
          </button>
        </div>
      )}

      {statusBanner && (
        <div
          className={`p-3.5 rounded-xl border text-sm flex items-center gap-2.5 ${
            statusBanner.type === "success"
              ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
              : "bg-danger/10 border-danger/30 text-danger"
          }`}
        >
          {statusBanner.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
          )}
          <span>{statusBanner.text}</span>
        </div>
      )}

      {/* CGPA Summary Card */}
      {isLoadingData ? (
        <div className="space-y-4 animate-pulse" aria-busy="true" aria-label="Loading transcript">
          <div className="glass-card p-4 sm:p-6 flex items-center justify-between gap-4">
            <div className="space-y-3 flex-1">
              <div className="h-3.5 w-32 rounded bg-bg-card-hover" />
              <div className="h-11 w-36 rounded-xl bg-bg-card-hover" />
              <div className="h-4 w-48 rounded bg-bg-card-hover/70" />
            </div>
            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-bg-card-hover flex-shrink-0" />
          </div>
          {Array.from({ length: 2 }).map((_, idx) => (
            <div key={idx} className="glass-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-bg-card-hover" />
                  <div className="space-y-2">
                    <div className="h-4 w-32 rounded bg-bg-card-hover" />
                    <div className="h-3 w-24 rounded bg-bg-card-hover/70" />
                  </div>
                </div>
                <div className="h-6 w-14 rounded bg-bg-card-hover" />
              </div>
              <div className="h-10 w-full rounded-xl bg-bg-card-hover/60" />
              <div className="h-10 w-full rounded-xl bg-bg-card-hover/50" />
            </div>
          ))}
        </div>
      ) : (
      <>
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-card p-4 sm:p-6"
      >
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs sm:text-sm text-text-muted uppercase tracking-wider font-medium">
              {whatIfMode ? "Simulated Cumulative GPA" : "Cumulative GPA"}
            </p>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-4xl sm:text-5xl font-bold" style={{ color: getGPAColor(cgpa) }}>
                {cgpa.toFixed(2)}
              </span>
              <span className="text-text-muted text-sm">/ 4.00</span>
            </div>
            <p className="text-text-secondary text-xs sm:text-sm mt-2">
              {totalCredits} credits completed • {semesters.length} semester
              {semesters.length !== 1 ? "s" : ""}
            </p>
          </div>

          <div className="relative w-20 h-20 sm:w-24 sm:h-24 flex-shrink-0">
            <svg viewBox="0 0 96 96" className="w-full h-full -rotate-90">
              <circle
                cx="48"
                cy="48"
                r="40"
                fill="none"
                stroke="currentColor"
                strokeWidth="6"
                className="text-slate-200 dark:text-bg-card"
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
              <span className="text-base sm:text-lg font-bold" style={{ color: getGPAColor(cgpa) }}>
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
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-accent text-sm">
              <div className="flex items-center gap-2">
                <Lightbulb className="w-4 h-4 flex-shrink-0" />
                <span className="font-medium">What-If Sandbox Active</span>
              </div>
              <button
                onClick={toggleWhatIfMode}
                className="text-xs underline hover:text-accent-glow self-start sm:self-auto"
              >
                Discard &amp; Restore Saved Grades
              </button>
            </div>
            <p className="text-xs text-text-secondary mt-1">
              Experiment freely with hypothetical semesters and grades. Your saved transcript will be restored when you exit What-If Mode.
            </p>
          </motion.div>
        )}
      </motion.div>

      {/* Semesters */}
      <div className="space-y-4">
        {semesters.map((semester, si) => {
          const semGPA = getSemesterGPA(semester.courses);
          const semCredits = Number(
            semester.courses
              .filter((c) => !isNonGpaGrade(c.grade) && c.credits > 0)
              .reduce((sum, c) => sum + c.credits, 0)
              .toFixed(2)
          );

          return (
            <motion.div
              key={semester.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(si * 0.04, 0.24) }}
              className="glass-card overflow-hidden"
            >
              <div className="w-full flex items-center justify-between p-3.5 sm:p-4 hover:bg-bg-card-hover/50 transition-colors gap-2">
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <button
                    type="button"
                    onClick={() => toggleSemester(semester.id)}
                    className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
                    style={{ backgroundColor: `${getGPAColor(semGPA)}15` }}
                  >
                    <TrendingUp className="w-5 h-5" style={{ color: getGPAColor(semGPA) }} />
                  </button>
                  <div className="text-left min-w-0 flex-1">
                    <input
                      type="text"
                      value={semester.name}
                      onChange={(e) => updateSemesterName(semester.id, e.target.value)}
                      className="w-full min-w-0 font-semibold text-sm bg-transparent border-b border-transparent hover:border-border focus:border-accent focus:outline-none text-text-primary truncate"
                    />
                    <p className="text-xs text-text-muted">
                      {semester.courses.length} courses • {semCredits} credits
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => toggleSemester(semester.id)}
                  className="flex items-center gap-2 sm:gap-3 pl-2 flex-shrink-0"
                >
                  <span className="text-base sm:text-lg font-bold" style={{ color: getGPAColor(semGPA) }}>
                    {semGPA.toFixed(2)}
                  </span>
                  {semester.isOpen ? (
                    <ChevronUp className="w-4 h-4 text-text-muted" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-text-muted" />
                  )}
                </button>
              </div>

              <AnimatePresence>
                {semester.isOpen && (
                  <motion.div
                    initial={{ height: 0 }}
                    animate={{ height: "auto" }}
                    exit={{ height: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="px-3.5 sm:px-4 pb-4 space-y-2.5 sm:space-y-2">
                      <div className="hidden sm:grid grid-cols-12 gap-2 text-xs text-text-muted font-medium px-1">
                        <span className="col-span-5">Course</span>
                        <span className="col-span-2 text-center">Credits</span>
                        <span className="col-span-2 text-center">Grade</span>
                        <span className="col-span-2 text-center">Grade Pt</span>
                        <span className="col-span-1" />
                      </div>

                      {semester.courses.map((course) => {
                        const creditList = CREDIT_OPTIONS.includes(
                          course.credits as (typeof CREDIT_OPTIONS)[number]
                        )
                          ? [...CREDIT_OPTIONS]
                          : [...CREDIT_OPTIONS, course.credits].sort((a, b) => a - b);

                        return (
                          <div
                            key={course.id}
                            className="p-3 sm:p-0 rounded-xl sm:rounded-none bg-bg-card/40 sm:bg-transparent border border-border/60 sm:border-0 space-y-2.5 sm:space-y-0 sm:grid sm:grid-cols-12 sm:gap-2 sm:items-center"
                          >
                            <div className="flex items-center gap-2 sm:col-span-5">
                              <input
                                type="text"
                                list="course-list"
                                value={course.courseName}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  updateCourse(semester.id, course.id, "courseName", val);
                                  const matched = courses.find(
                                    (c) => `${c.code} - ${c.title}` === val
                                  );
                                  if (matched) {
                                    updateCourse(semester.id, course.id, "credits", matched.credits);
                                  }
                                }}
                                placeholder="Course code or name"
                                className="flex-1 min-w-0 w-full px-3 py-2 rounded-lg bg-bg-card border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-primary-light transition-all"
                              />
                              <button
                                type="button"
                                onClick={() => deleteCourse(semester.id, course.id)}
                                aria-label="Remove course"
                                className="sm:hidden p-2 rounded-lg bg-bg-card border border-border text-text-muted hover:text-danger hover:border-danger/40 transition-all flex-shrink-0"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>

                            <div className="grid grid-cols-[1fr_1fr_auto] gap-2 items-center sm:contents">
                              <div className="sm:col-span-2 min-w-0">
                                <span className="block sm:hidden text-[10px] text-text-muted uppercase tracking-wider mb-1">
                                  Credits
                                </span>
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
                                  className="w-full min-w-0 px-1.5 sm:px-2 py-2 rounded-lg bg-bg-card border border-border text-sm text-text-primary text-left sm:text-center focus:outline-none focus:border-primary-light transition-all"
                                >
                                  {creditList.map((c) => (
                                    <option key={c} value={c}>
                                      {c}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div className="sm:col-span-2 min-w-0">
                                <span className="block sm:hidden text-[10px] text-text-muted uppercase tracking-wider mb-1">
                                  Grade
                                </span>
                                <select
                                  value={course.grade}
                                  onChange={(e) =>
                                    updateCourse(semester.id, course.id, "grade", e.target.value)
                                  }
                                  className="w-full min-w-0 px-1.5 sm:px-2 py-2 rounded-lg bg-bg-card border border-border text-sm text-text-primary text-left sm:text-center focus:outline-none focus:border-primary-light transition-all"
                                >
                                  {GRADING_SCALE.map((g) => (
                                    <option key={g.grade} value={g.grade}>
                                      {g.grade}
                                    </option>
                                  ))}
                                  {NON_GPA_GRADES.map((g) => (
                                    <option key={g} value={g}>
                                      {g}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div className="sm:col-span-2 text-center px-1 sm:px-0">
                                <span className="block sm:hidden text-[10px] text-text-muted uppercase tracking-wider mb-1">
                                  Pt
                                </span>
                                {isNonGpaGrade(course.grade) ? (
                                  <span className="inline-block py-2 sm:py-0 text-sm font-semibold text-text-muted">
                                    —
                                  </span>
                                ) : (
                                  <span
                                    className="inline-block py-2 sm:py-0 text-sm font-semibold tabular-nums"
                                    style={{ color: getGPAColor(course.gradePoint) }}
                                  >
                                    {course.gradePoint.toFixed(2)}
                                  </span>
                                )}
                              </div>
                              <div className="hidden sm:block sm:col-span-1 text-center">
                                <button
                                  type="button"
                                  onClick={() => deleteCourse(semester.id, course.id)}
                                  aria-label="Remove course"
                                  className="p-1.5 rounded-lg hover:bg-danger/20 text-text-muted hover:text-danger transition-all"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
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
        <datalist id="course-list">
          {courses.map((c) => (
            <option key={c.code} value={`${c.code} - ${c.title}`} />
          ))}
        </datalist>
      </div>
      </>
      )}

      {/* Grading Scale Reference */}
      <details className="glass-card p-4">
        <summary className="flex items-center gap-2 cursor-pointer text-sm font-medium text-text-secondary">
          <Calculator className="w-4 h-4" />
          SEU Grading Scale Reference (UGC Uniform Policy)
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
              <span className="block text-xs text-text-muted">{g.point.toFixed(2)}</span>
              <span className="block text-[10px] text-text-muted">
                {g.minMarks}%–{g.maxMarks}%
              </span>
            </div>
          ))}
        </div>
      </details>
      </div>

      {/* Export / Transcript Modal */}
      <AnimatePresence>
      {showExportModal && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={() => setShowExportModal(false)}
          className="cgpa-transcript-overlay fixed inset-0 z-[60] flex items-center justify-center bg-black/75 backdrop-blur-sm modal-safe"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Academic Grade Report"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => e.stopPropagation()}
            className="cgpa-transcript-modal bg-bg-dark border border-border rounded-2xl max-w-2xl w-full max-h-[90dvh] overflow-y-auto overscroll-contain p-3.5 sm:p-6 space-y-5 sm:space-y-6 shadow-2xl"
          >
            <div className="no-print flex items-center justify-between border-b border-border pb-4">
              <div>
                <h2 className="text-lg font-bold text-text-primary">Academic Grade Report</h2>
                <p className="text-xs text-text-muted">Unofficial Transcript Preview</p>
              </div>
              <button
                onClick={() => setShowExportModal(false)}
                aria-label="Close transcript modal"
                className="p-2 rounded-lg hover:bg-bg-card text-text-muted hover:text-text-primary"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="cgpa-transcript-content bg-bg-card p-3 sm:p-6 rounded-xl border border-border space-y-5 print:border-none">
              <div className="text-center border-b border-border/80 pb-4 space-y-1">
                <h3 className="text-lg sm:text-xl font-bold tracking-wide text-text-primary">
                  SOUTHEAST UNIVERSITY
                </h3>
                <p className="text-xs text-text-muted">
                  251/A &amp; 252, Tejgaon I/A, Dhaka-1208, Bangladesh
                </p>
                <div className="inline-block mt-2 px-3 py-1 rounded bg-primary/20 text-accent text-xs font-semibold uppercase tracking-wider">
                  Unofficial Grade Sheet
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 text-xs bg-bg-dark/50 p-3 rounded-lg border border-border/50">
                <div>
                  <span className="text-text-muted">Student Name: </span>
                  <strong className="text-text-primary break-words">{studentInfo.name}</strong>
                </div>
                <div>
                  <span className="text-text-muted">Student ID: </span>
                  <strong className="text-accent font-mono">{studentInfo.studentId}</strong>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-text-muted">Department: </span>
                  <strong className="text-text-primary break-words">{studentInfo.department}</strong>
                </div>
              </div>

              <div className="space-y-4">
                {semesters.map((sem) => (
                  <div key={sem.id} className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-text-primary border-b border-border/40 pb-1">
                      <span>{sem.name}</span>
                      <span className="text-accent">
                        Semester GPA: {getSemesterGPA(sem.courses).toFixed(2)}
                      </span>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left min-w-0">
                        <thead>
                          <tr className="text-text-muted border-b border-border/30">
                            <th className="py-1 pr-2">Course Title</th>
                            <th className="py-1 px-1 text-center whitespace-nowrap">
                              <span className="sm:hidden">Cr</span>
                              <span className="hidden sm:inline">Credits</span>
                            </th>
                            <th className="py-1 px-1 text-center whitespace-nowrap">Grade</th>
                            <th className="py-1 pl-1 text-right whitespace-nowrap">
                              <span className="sm:hidden">Pts</span>
                              <span className="hidden sm:inline">Quality Pts</span>
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/20">
                          {sem.courses.map((c) => (
                            <tr key={c.id}>
                              <td className="py-1.5 pr-2 text-text-secondary break-words">
                                {c.courseName}
                              </td>
                              <td className="py-1.5 px-1 text-center text-text-muted">{c.credits}</td>
                              <td className="py-1.5 px-1 text-center font-bold text-text-primary">
                                {c.grade}
                              </td>
                              <td className="py-1.5 pl-1 text-right font-mono text-accent">
                                {isNonGpaGrade(c.grade) ? "—" : (c.credits * c.gradePoint).toFixed(2)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-4 border-t border-border bg-bg-dark/40 p-3 rounded-lg">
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

            <div className="no-print flex flex-col-reverse sm:flex-row justify-end gap-2.5 sm:gap-3 pt-2">
              <button
                onClick={() => setShowExportModal(false)}
                className="px-4 py-2.5 sm:py-2 rounded-xl text-sm font-medium border border-border text-text-secondary hover:text-text-primary"
              >
                Close
              </button>
              <button
                onClick={() => window.print()}
                className="px-5 py-2.5 sm:py-2 rounded-xl text-sm font-semibold bg-gradient-to-r from-primary to-accent hover:opacity-90 text-white flex items-center justify-center gap-2 shadow-lg"
              >
                <Download className="w-4 h-4" />
                Print / Save PDF
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </div>
  );
}
