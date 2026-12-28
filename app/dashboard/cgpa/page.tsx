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
  Award,
  BookOpen,
} from "lucide-react";
import { usePageOverride } from "@/components/studio/StudioContext";
import { StudioPageHeader, StudioStatCard } from "@/components/studio/StudioUI";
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
  const { isReadOnlyForUser: isReadOnly } = usePageOverride("/dashboard/cgpa");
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
  const editVersionRef = React.useRef(0);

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
      setWhatIfMode(false);
      setWhatIfSnapshot(null);
      editVersionRef.current += 1;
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
    if (isReadOnly || isSaving || Boolean(loadError) || isLoadingData) return;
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
    if (isReadOnly) return;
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

    const saveVersion = editVersionRef.current;
    setIsSaving(true);
    setStatusBanner(null);
    try {
      const res = await syncSemesters(cleaned);
      if (res.error) {
        setStatusBanner({ type: "error", text: res.error });
      } else {
        if (editVersionRef.current === saveVersion) {
          setHasUnsavedChanges(false);
        }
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
    if (isReadOnly || selectedFiles.length === 0) return;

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

        editVersionRef.current += 1;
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
    if (isReadOnly) return;
    const newSemester: Semester = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: `Semester ${semesters.length + 1}`,
      courses: [],
      isOpen: true,
    };
    setSemesters((prev) => [...prev, newSemester]);
    if (!whatIfMode) {
      editVersionRef.current += 1;
      setHasUnsavedChanges(true);
    }
  };

  const addCourse = (semesterId: string) => {
    if (isReadOnly) return;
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
    if (!whatIfMode) {
      editVersionRef.current += 1;
      setHasUnsavedChanges(true);
    }
  };

  const updateSemesterName = (semesterId: string, name: string) => {
    if (isReadOnly) return;
    setSemesters((prev) => prev.map((s) => (s.id === semesterId ? { ...s, name } : s)));
    if (!whatIfMode) {
      editVersionRef.current += 1;
      setHasUnsavedChanges(true);
    }
  };

  const updateCourse = (
    semesterId: string,
    courseId: string,
    field: string,
    value: string | number
  ) => {
    if (isReadOnly) return;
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
    if (!whatIfMode) {
      editVersionRef.current += 1;
      setHasUnsavedChanges(true);
    }
  };

  const deleteCourse = (semesterId: string, courseId: string) => {
    if (isReadOnly) return;
    setSemesters((prev) =>
      prev.map((s) =>
        s.id === semesterId
          ? { ...s, courses: s.courses.filter((c) => c.id !== courseId) }
          : s
      )
    );
    if (!whatIfMode) {
      editVersionRef.current += 1;
      setHasUnsavedChanges(true);
    }
  };

  const deleteSemester = (semesterId: string) => {
    if (isReadOnly) return;
    setSemesters((prev) => prev.filter((s) => s.id !== semesterId));
    if (!whatIfMode) {
      editVersionRef.current += 1;
      setHasUnsavedChanges(true);
    }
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
  const totalCourseCount = semesters.reduce((sum, s) => sum + s.courses.length, 0);

  const getGPAColor = (gpa: number) => {
    if (gpa >= 3.7) return "#22c55e";
    if (gpa >= 3.0) return "#3b82f6";
    if (gpa >= 2.5) return "#f59e0b";
    return "#ef4444";
  };

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      <div className={showExportModal ? "no-print space-y-5" : "space-y-5"}>
      {/* UniChat Studio Page Header */}
      <StudioPageHeader
        routePath="/dashboard/cgpa"
        icon={<Calculator className="w-5 h-5" />}
        iconAccent="from-emerald-400 to-teal-500"
        title="CGPA Calculator"
        subtitle="Track your grades with SEU's official UGC grading scale, What-If sandbox, and UMS AI extraction"
        statusPill={
          <div className="inline-flex items-center gap-1.5 flex-wrap">
            <span className="studio-pill font-mono tabular-nums">
              CGPA {cgpa.toFixed(2)} · {totalCredits} cr
            </span>
            {whatIfMode && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-700 dark:text-amber-300 text-[11px] font-semibold">
                <Lightbulb className="w-3 h-3" /> Sandbox
              </span>
            )}
            {hasUnsavedChanges && !whatIfMode && !isReadOnly && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/12 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold">
                Unsaved
              </span>
            )}
          </div>
        }
        actions={
          <>
            <button
              type="button"
              onClick={handleSave}
              disabled={isReadOnly || isSaving || whatIfMode || Boolean(loadError) || isLoadingData}
              title={
                isReadOnly
                  ? "Workspace is read-only"
                  : loadError
                    ? "Retry loading saved grades before saving"
                    : whatIfMode
                      ? "Exit What-If Mode to save real grades"
                      : "Save grades to account"
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-500 text-slate-950 text-xs font-bold shadow-sm hover:opacity-95 transition-opacity disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {isSaving
                ? "Saving..."
                : hasUnsavedChanges && !whatIfMode
                  ? "Save Grades *"
                  : "Save Grades"}
            </button>

            <button
              type="button"
              onClick={() => setShowExportModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-bg-card border border-border/80 text-text-primary hover:border-border-hover transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-accent" />
              Export PDF
            </button>

            <button
              type="button"
              disabled={isReadOnly || isSaving || Boolean(loadError) || isLoadingData}
              onClick={toggleWhatIfMode}
              title={
                isReadOnly
                  ? "Workspace is read-only"
                  : isSaving
                    ? "Wait for save to finish"
                    : "Simulate hypothetical grades"
              }
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                whatIfMode
                  ? "bg-accent/15 text-accent border-accent/35"
                  : "bg-bg-card border-border/80 text-text-secondary hover:text-text-primary hover:border-border-hover"
              }`}
            >
              <Lightbulb className="w-3.5 h-3.5" />
              {whatIfMode ? "Exit What-If" : "What-If"}
            </button>

            <input
              type="file"
              multiple
              ref={fileInputRef}
              onChange={handleFileUpload}
              accept="image/jpeg,image/png,image/webp,image/gif"
              disabled={isReadOnly || isExtracting}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={
                isReadOnly || isExtracting || whatIfMode || Boolean(loadError) || isLoadingData
              }
              title={
                isReadOnly
                  ? "Workspace is read-only"
                  : whatIfMode
                    ? "Exit What-If Mode to import UMS screenshots"
                    : "Select 1 or multiple UMS transcript screenshots (up to 10)"
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-violet-500/35 bg-violet-500/12 text-violet-700 dark:text-violet-300 text-xs font-semibold hover:bg-violet-500/20 transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {isExtracting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  {extractProgress && extractProgress.total > 1
                    ? `Extracting ${extractProgress.done}/${extractProgress.total}...`
                    : "Extracting..."}
                </>
              ) : (
                <>
                  <Wand2 className="w-3.5 h-3.5" />
                  Extract UMS
                </>
              )}
            </button>

            <button
              type="button"
              disabled={isReadOnly}
              onClick={addSemester}
              title={isReadOnly ? "Workspace is read-only" : "Add a new semester"}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold shadow-sm hover:opacity-95 transition-opacity disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Plus className="w-4 h-4" />
              Add Semester
            </button>
          </>
        }
      />

      {loadError && (
        <div
          role="alert"
          className="p-4 rounded-xl border bg-danger/10 border-danger/30 text-danger text-xs sm:text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{loadError} Saving is disabled to protect your existing transcript.</span>
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            className="px-3 py-1.5 rounded-xl bg-danger/20 hover:bg-danger/30 text-danger font-semibold text-xs self-start sm:self-auto transition-colors"
          >
            Retry Loading
          </button>
        </div>
      )}

      {statusBanner && (
        <div
          className={`p-3.5 rounded-xl border text-xs sm:text-sm flex items-center gap-2.5 ${
            statusBanner.type === "success"
              ? "bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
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

      {/* CGPA Summary Card & Studio Metrics */}
      {isLoadingData ? (
        <div className="space-y-4 animate-pulse" aria-busy="true" aria-label="Loading transcript">
          <div className="studio-card p-4 sm:p-6 flex items-center justify-between gap-4">
            <div className="space-y-3 flex-1">
              <div className="h-3.5 w-32 rounded bg-bg-card-hover" />
              <div className="h-11 w-36 rounded-xl bg-bg-card-hover" />
              <div className="h-4 w-48 rounded bg-bg-card-hover/70" />
            </div>
            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-bg-card-hover flex-shrink-0" />
          </div>
          {Array.from({ length: 2 }).map((_, idx) => (
            <div key={idx} className="studio-card p-4 space-y-3">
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
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16 }}
          className="studio-card p-4 sm:p-5 lg:col-span-7 flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[11px] text-text-muted uppercase tracking-wider font-semibold">
                {whatIfMode ? "Simulated Cumulative GPA" : "Cumulative GPA"}
              </p>
              <div className="flex items-baseline gap-2 mt-1">
                <span
                  className="text-4xl sm:text-5xl font-bold font-mono tabular-nums"
                  style={{ color: getGPAColor(cgpa) }}
                >
                  {cgpa.toFixed(2)}
                </span>
                <span className="text-text-muted text-sm font-mono tabular-nums">/ 4.00</span>
              </div>
              <p className="text-text-secondary text-xs sm:text-sm mt-2 font-mono tabular-nums">
                {totalCredits} credits earned · {semesters.length} semester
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
                  className="text-slate-200 dark:text-bg-input"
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
                  className="transition-[stroke-dasharray] duration-500"
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                <span
                  className="text-base sm:text-lg font-bold font-mono tabular-nums"
                  style={{ color: getGPAColor(cgpa) }}
                >
                  {Math.round((cgpa / 4) * 100)}%
                </span>
              </div>
            </div>
          </div>

          {whatIfMode && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              transition={{ duration: 0.16 }}
              className="mt-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-amber-700 dark:text-amber-300 text-xs sm:text-sm">
                <div className="flex items-center gap-2">
                  <Lightbulb className="w-4 h-4 flex-shrink-0" />
                  <span className="font-semibold">What-If Sandbox Active</span>
                </div>
                <button
                  type="button"
                  onClick={toggleWhatIfMode}
                  className="text-xs font-semibold underline hover:opacity-80 self-start sm:self-auto"
                >
                  Discard &amp; Restore Saved Grades
                </button>
              </div>
              <p className="text-xs text-text-secondary mt-1">
                Experiment freely with hypothetical semesters and grades. Your saved transcript will
                be restored when you exit What-If Mode.
              </p>
            </motion.div>
          )}
        </motion.div>

        <div className="lg:col-span-5 grid grid-cols-2 lg:grid-cols-1 gap-3">
          <StudioStatCard
            icon={<Award className="w-5 h-5" />}
            iconClassName="bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
            label="Credits Earned"
            value={totalCredits}
            hint="Retake-aware UGC policy (excludes F/W/I/U)"
          />
          <StudioStatCard
            icon={<BookOpen className="w-5 h-5" />}
            iconClassName="bg-teal-500/12 text-teal-600 dark:text-teal-400"
            label="Tracked Courses"
            value={`${totalCourseCount}`}
            hint={`${semesters.length} ${semesters.length === 1 ? "semester" : "semesters"} on transcript`}
          />
        </div>
      </div>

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
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16, delay: Math.min(si * 0.03, 0.18) }}
              className="studio-card overflow-hidden"
            >
              <div
                className={`w-full flex items-center justify-between p-3.5 sm:p-4 bg-bg-sidebar/40 hover:bg-bg-card-hover/50 transition-colors gap-2 ${
                  semester.isOpen ? "border-b border-border/80" : ""
                }`}
              >
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <button
                    type="button"
                    onClick={() => toggleSemester(semester.id)}
                    aria-label={`Toggle ${semester.name}`}
                    className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 border border-border/60"
                    style={{ backgroundColor: `${getGPAColor(semGPA)}15` }}
                  >
                    <TrendingUp className="w-5 h-5" style={{ color: getGPAColor(semGPA) }} />
                  </button>
                  <div className="text-left min-w-0 flex-1">
                    <input
                      type="text"
                      value={semester.name}
                      disabled={isReadOnly}
                      onChange={(e) => updateSemesterName(semester.id, e.target.value)}
                      className="w-full min-w-0 font-bold text-base sm:text-sm bg-transparent border-b border-transparent hover:border-border focus:border-accent focus:outline-none text-text-primary truncate disabled:opacity-90 disabled:cursor-default"
                    />
                    <p className="text-xs text-text-muted font-mono tabular-nums mt-0.5">
                      {semester.courses.length} {semester.courses.length === 1 ? "course" : "courses"} ·{" "}
                      {semCredits} credits
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => toggleSemester(semester.id)}
                  className="flex items-center gap-2 sm:gap-3 pl-2 flex-shrink-0"
                >
                  <span
                    className="text-base sm:text-lg font-bold font-mono tabular-nums"
                    style={{ color: getGPAColor(semGPA) }}
                  >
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
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.16 }}
                    className="overflow-hidden"
                  >
                    <div className="p-3.5 sm:p-4 space-y-2.5 sm:space-y-2">
                      <div className="hidden sm:grid grid-cols-12 gap-2 text-[11px] uppercase tracking-wider text-text-muted font-semibold px-1 pb-1">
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
                            className="p-3 sm:p-0 rounded-xl sm:rounded-none bg-bg-sidebar/40 sm:bg-transparent border border-border/70 sm:border-0 space-y-2.5 sm:space-y-0 sm:grid sm:grid-cols-12 sm:gap-2 sm:items-center"
                          >
                            <div className="flex items-center gap-2 sm:col-span-5">
                              <input
                                type="text"
                                list="course-list"
                                value={course.courseName}
                                disabled={isReadOnly}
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
                                className="studio-input flex-1 min-w-0 w-full px-3 py-2 text-base sm:text-sm disabled:opacity-75 disabled:cursor-not-allowed"
                              />
                              {!isReadOnly && (
                                <button
                                  type="button"
                                  onClick={() => deleteCourse(semester.id, course.id)}
                                  aria-label="Remove course"
                                  className="sm:hidden p-2 rounded-xl bg-bg-card border border-border/80 text-text-muted hover:text-danger hover:border-danger/40 transition-colors flex-shrink-0"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>

                            <div className="grid grid-cols-[1fr_1fr_auto] gap-2 items-center sm:contents">
                              <div className="sm:col-span-2 min-w-0">
                                <span className="block sm:hidden text-[10px] text-text-muted uppercase tracking-wider font-semibold mb-1">
                                  Credits
                                </span>
                                <select
                                  value={course.credits}
                                  disabled={isReadOnly}
                                  onChange={(e) =>
                                    updateCourse(
                                      semester.id,
                                      course.id,
                                      "credits",
                                      Number(e.target.value)
                                    )
                                  }
                                  className="studio-input w-full min-w-0 px-2 py-2 text-base sm:text-sm font-mono tabular-nums text-left sm:text-center disabled:opacity-75 disabled:cursor-not-allowed"
                                >
                                  {creditList.map((c) => (
                                    <option key={c} value={c}>
                                      {c}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div className="sm:col-span-2 min-w-0">
                                <span className="block sm:hidden text-[10px] text-text-muted uppercase tracking-wider font-semibold mb-1">
                                  Grade
                                </span>
                                <select
                                  value={course.grade}
                                  disabled={isReadOnly}
                                  onChange={(e) =>
                                    updateCourse(semester.id, course.id, "grade", e.target.value)
                                  }
                                  className="studio-input w-full min-w-0 px-2 py-2 text-base sm:text-sm font-mono font-semibold text-left sm:text-center disabled:opacity-75 disabled:cursor-not-allowed"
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
                                <span className="block sm:hidden text-[10px] text-text-muted uppercase tracking-wider font-semibold mb-1">
                                  Pt
                                </span>
                                {isNonGpaGrade(course.grade) ? (
                                  <span className="inline-block py-2 sm:py-0 text-sm font-mono font-semibold text-text-muted">
                                    —
                                  </span>
                                ) : (
                                  <span
                                    className="inline-block py-2 sm:py-0 text-sm font-mono font-bold tabular-nums"
                                    style={{ color: getGPAColor(course.gradePoint) }}
                                  >
                                    {course.gradePoint.toFixed(2)}
                                  </span>
                                )}
                              </div>
                              <div className="hidden sm:block sm:col-span-1 text-center">
                                {!isReadOnly && (
                                  <button
                                    type="button"
                                    onClick={() => deleteCourse(semester.id, course.id)}
                                    aria-label="Remove course"
                                    className="p-1.5 rounded-lg hover:bg-danger/15 text-text-muted hover:text-danger transition-colors"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                      {!isReadOnly && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-border/60">
                          <button
                            type="button"
                            onClick={() => addCourse(semester.id)}
                            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-accent hover:text-accent-glow transition-colors"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Add Course
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteSemester(semester.id)}
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-text-muted hover:text-danger transition-colors"
                          >
                            <Trash2 className="w-3 h-3" />
                            Remove Semester
                          </button>
                        </div>
                      )}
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
      <details className="studio-card p-4">
        <summary className="flex items-center gap-2 cursor-pointer text-xs sm:text-sm font-semibold text-text-secondary hover:text-text-primary transition-colors">
          <Calculator className="w-4 h-4 text-accent" />
          SEU Grading Scale Reference (UGC Uniform Policy)
        </summary>
        <div className="mt-3.5 grid grid-cols-3 sm:grid-cols-5 gap-2">
          {GRADING_SCALE.map((g) => (
            <div
              key={g.grade}
              className="text-center p-2.5 rounded-xl bg-bg-sidebar/50 border border-border/80"
            >
              <span
                className="text-sm font-bold font-mono"
                style={{ color: getGPAColor(g.point) }}
              >
                {g.grade}
              </span>
              <span className="block text-xs font-mono tabular-nums text-text-secondary mt-0.5">
                {g.point.toFixed(2)}
              </span>
              <span className="block text-[10px] font-mono tabular-nums text-text-muted">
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
            transition={{ duration: 0.16 }}
            onClick={(e) => e.stopPropagation()}
            className="cgpa-transcript-modal modal-surface max-w-2xl w-full max-h-[90dvh] overflow-y-auto overscroll-contain p-3.5 sm:p-6 space-y-5 sm:space-y-6"
          >
            <div className="no-print flex items-center justify-between border-b border-border/80 pb-4">
              <div>
                <h2 className="text-lg font-bold text-text-primary">Academic Grade Report</h2>
                <p className="text-xs text-text-muted">Unofficial Transcript Preview</p>
              </div>
              <button
                type="button"
                onClick={() => setShowExportModal(false)}
                aria-label="Close transcript modal"
                className="p-2 rounded-xl hover:bg-bg-card-hover text-text-muted hover:text-text-primary transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="cgpa-transcript-content bg-bg-card p-3 sm:p-6 rounded-xl border border-border/80 space-y-5 print:border-none">
              <div className="text-center border-b border-border/80 pb-4 space-y-1">
                <h3 className="text-lg sm:text-xl font-bold tracking-wide text-text-primary">
                  SOUTHEAST UNIVERSITY
                </h3>
                <p className="text-xs text-text-muted">
                  251/A &amp; 252, Tejgaon I/A, Dhaka-1208, Bangladesh
                </p>
                <div className="inline-block mt-2 px-3 py-1 rounded-lg bg-primary/15 text-accent text-xs font-semibold uppercase tracking-wider">
                  Unofficial Grade Sheet
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 text-xs bg-bg-sidebar/50 p-3 rounded-xl border border-border/70">
                <div>
                  <span className="text-text-muted">Student Name: </span>
                  <strong className="text-text-primary break-words">{studentInfo.name}</strong>
                </div>
                <div>
                  <span className="text-text-muted">Student ID: </span>
                  <strong className="text-accent font-mono tabular-nums">
                    {studentInfo.studentId}
                  </strong>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-text-muted">Department: </span>
                  <strong className="text-text-primary break-words">{studentInfo.department}</strong>
                </div>
              </div>

              <div className="space-y-4">
                {semesters.map((sem) => (
                  <div key={sem.id} className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-text-primary border-b border-border/60 pb-1">
                      <span>{sem.name}</span>
                      <span className="text-accent font-mono tabular-nums">
                        Semester GPA: {getSemesterGPA(sem.courses).toFixed(2)}
                      </span>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left min-w-0">
                        <thead>
                          <tr className="text-text-muted border-b border-border/50">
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
                        <tbody className="divide-y divide-border/30">
                          {sem.courses.map((c) => (
                            <tr key={c.id}>
                              <td className="py-1.5 pr-2 text-text-secondary break-words">
                                {c.courseName}
                              </td>
                              <td className="py-1.5 px-1 text-center font-mono tabular-nums text-text-muted">
                                {c.credits}
                              </td>
                              <td className="py-1.5 px-1 text-center font-mono font-bold text-text-primary">
                                {c.grade}
                              </td>
                              <td className="py-1.5 pl-1 text-right font-mono tabular-nums text-accent">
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

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-4 border-t border-border/80 bg-bg-sidebar/50 p-3 rounded-xl">
                <div>
                  <span className="text-xs text-text-muted">Total Credits Earned: </span>
                  <strong className="text-sm font-mono tabular-nums text-text-primary">
                    {totalCredits}
                  </strong>
                </div>
                <div>
                  <span className="text-xs text-text-muted">Cumulative CGPA: </span>
                  <strong className="text-base text-accent font-bold font-mono tabular-nums">
                    {cgpa.toFixed(2)} / 4.00
                  </strong>
                </div>
              </div>
            </div>

            <div className="no-print flex flex-col-reverse sm:flex-row justify-end gap-2.5 sm:gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowExportModal(false)}
                className="px-4 py-2.5 sm:py-2 rounded-xl text-sm font-semibold border border-border/80 bg-bg-card text-text-secondary hover:text-text-primary transition-colors"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-5 py-2.5 sm:py-2 rounded-xl text-sm font-bold bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 hover:opacity-95 transition-opacity flex items-center justify-center gap-2 shadow-sm"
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
