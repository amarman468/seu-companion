"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  X,
  Search,
  UserCheck,
  UserPlus,
  Star,
  Lock,
  Sparkles,
  CheckCircle2,
  Loader2,
  Crown,
} from "lucide-react";
import { toast } from "sonner";
import { SEU_DEPARTMENTS } from "@/lib/constants";
import type { ProgramCourse } from "@/lib/curriculum-data";
import type { PublicFacultyOption, ViewerAccessLevel } from "@/lib/course-faculty";
import { resolveProgramDepartmentCode } from "@/lib/course-faculty-utils";
import { acquireBodyScrollLock } from "@/lib/scroll-lock";
import { usePageOverride, useUiConfig } from "@/components/studio/StudioContext";
import {
  addCustomVisitingFacultyAction,
  reportBulkCourseFacultyAction,
  reportCourseFacultyAction,
  submitCourseFacultyReviewAction,
} from "../actions";

export interface CompletedFacultyRecord {
  facultyId: string | null; // null when "Visiting / Not Listed"
  facultyName: string;
  facultyInitials?: string | null;
}

const VISITING_SENTINEL = "__VISITING_UNLISTED__";

function MiniStarPicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-xs text-text-secondary">{label}</span>
      <div className="flex items-center gap-0.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onChange(n)}
            aria-label={`${label} ${n} out of 5`}
            className="p-0.5 transition-transform duration-150 [@media(hover:hover)]:hover:scale-110"
          >
            <Star
              className={`w-4 h-4 ${
                n <= value
                  ? "fill-amber-500 text-amber-600 dark:fill-amber-400 dark:text-amber-400"
                  : "text-text-muted/40"
              }`}
            />
          </button>
        ))}
      </div>
    </div>
  );
}

function sortFacultyForDept(
  facultyList: PublicFacultyOption[],
  deptCode: string
): PublicFacultyOption[] {
  const cleanDept = resolveProgramDepartmentCode(deptCode);
  return [...facultyList].sort((a, b) => {
    const aMatch = a.departments.includes(cleanDept) ? 1 : 0;
    const bMatch = b.departments.includes(cleanDept) ? 1 : 0;
    if (aMatch !== bMatch) return bMatch - aMatch;
    return a.name.localeCompare(b.name);
  });
}

// ─── Single-Course "Mark Completed" + Inline Review Modal ────────────────────

export function MarkCourseFacultyModal({
  course,
  courseKey,
  programId,
  programDeptCode,
  facultyOptions,
  viewerAccess,
  onFacultyCreated,
  onCompleted,
  onClose,
}: {
  course: ProgramCourse;
  courseKey: string;
  programId: string;
  programDeptCode: string;
  facultyOptions: PublicFacultyOption[];
  viewerAccess: ViewerAccessLevel;
  onFacultyCreated: (fac: PublicFacultyOption) => void;
  onCompleted: (key: string, record: CompletedFacultyRecord) => void;
  onClose: () => void;
}) {
  const ui = useUiConfig();
  const curriculumPage = usePageOverride("/tools/curriculum");
  const facultyPage = usePageOverride("/dashboard/faculty");
  const isMappingReadOnly = curriculumPage.isReadOnlyForUser;
  const isReviewReadOnly = curriculumPage.isReadOnlyForUser || facultyPage.isReadOnlyForUser;
  const allowAnonymousReviews = ui.modules.faculty.allowAnonymousReviews;
  const reviewGuideline = ui.modules.faculty.reviewGuideline.trim();
  const cleanDept = resolveProgramDepartmentCode(programDeptCode);
  const defaultDept = SEU_DEPARTMENTS.some((d) => d.code === cleanDept) ? cleanDept : "CSE";

  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);

  // Add Visiting / Missing Faculty state (Active Pass only)
  const [showAddCustom, setShowAddCustom] = useState(false);
  const [customName, setCustomName] = useState("");
  const [customInitials, setCustomInitials] = useState("");
  const [customDept, setCustomDept] = useState(defaultDept);
  const [customDesignation, setCustomDesignation] = useState("Visiting / Adjunct Faculty");
  const [addingCustom, setAddingCustom] = useState(false);

  // Inline Paid Review state (Active Pass only)
  const [wantReview, setWantReview] = useState(false);
  const [teachingQuality, setTeachingQuality] = useState(4);
  const [gradingFairness, setGradingFairness] = useState(4);
  const [helpfulness, setHelpfulness] = useState(4);
  const [reviewText, setReviewText] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(allowAnonymousReviews);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    const releaseLock = acquireBodyScrollLock();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting && !addingCustom) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      releaseLock();
    };
  }, [onClose, submitting, addingCustom]);

  const orderedFaculty = useMemo(
    () => sortFacultyForDept(facultyOptions, cleanDept),
    [facultyOptions, cleanDept]
  );

  const { filteredFaculty, totalMatches } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matches = !q
      ? orderedFaculty
      : orderedFaculty.filter(
          (f) =>
            f.name.toLowerCase().includes(q) ||
            (f.initials && f.initials.toLowerCase().includes(q)) ||
            f.departments.some((d) => d.toLowerCase().includes(q))
        );
    return { filteredFaculty: matches.slice(0, 40), totalMatches: matches.length };
  }, [orderedFaculty, query]);

  const selectedFaculty = useMemo(
    () => facultyOptions.find((f) => f.id === selectedId) ?? null,
    [facultyOptions, selectedId]
  );

  const handleAddCustomFaculty = async () => {
    setErrorMsg("");
    if (isReviewReadOnly) {
      setErrorMsg("Faculty directory additions are currently set to read-only by Campus Admin.");
      return;
    }
    if (customName.trim().length < 3) {
      setErrorMsg("Enter the visiting faculty's full name (at least 3 characters).");
      return;
    }
    setAddingCustom(true);
    try {
      const res = await addCustomVisitingFacultyAction({
        name: customName.trim(),
        initials: customInitials.trim() || undefined,
        departmentCode: customDept,
        designation: customDesignation.trim() || "Visiting / Adjunct Faculty",
        courseCode: course.code,
        programId,
      });
      if (!res.ok) {
        setErrorMsg(res.error);
        return;
      }
      onFacultyCreated(res.faculty);
      setSelectedId(res.faculty.id);
      setShowAddCustom(false);
      setCustomName("");
      setCustomInitials("");
      toast.success(
        res.alreadyExisted
          ? `Matched existing faculty: ${res.faculty.name}`
          : `Added ${res.faculty.name} to SEU Faculty Directory!`
      );
    } catch {
      setErrorMsg("Network error while adding faculty.");
    } finally {
      setAddingCustom(false);
    }
  };

  const handleConfirm = async () => {
    setErrorMsg("");
    if (isMappingReadOnly) {
      setErrorMsg("Curriculum updates are currently set to read-only by Campus Admin.");
      return;
    }
    if (!selectedId) {
      setErrorMsg("Please select which faculty you completed this course under.");
      return;
    }

    if (selectedId === VISITING_SENTINEL) {
      onCompleted(courseKey, {
        facultyId: null,
        facultyName: "Visiting / Unlisted Faculty",
        facultyInitials: null,
      });
      toast.success(`Marked ${course.code} as completed`);
      onClose();
      return;
    }

    if (!selectedFaculty) {
      setErrorMsg("Please select a valid faculty from the list.");
      return;
    }

    const willSubmitReview = viewerAccess === "active" && wantReview && !isReviewReadOnly;
    if (willSubmitReview && reviewText.trim().length < 20) {
      setErrorMsg("Please write at least 20 characters for your faculty review (or uncheck review).");
      return;
    }

    setSubmitting(true);
    try {
      if (willSubmitReview) {
        const effectiveIsAnonymous =
          allowAnonymousReviews || facultyPage.isAdmin ? isAnonymous : false;
        const revRes = await submitCourseFacultyReviewAction({
          facultyId: selectedFaculty.id,
          courseCode: course.code,
          programId,
          teachingQuality,
          gradingFairness,
          helpfulness,
          reviewText: reviewText.trim(),
          isAnonymous: effectiveIsAnonymous,
        });
        if (!revRes.ok) {
          setErrorMsg(revRes.error);
          return;
        }
        toast.success(`Marked ${course.code} done & published your review for ${selectedFaculty.name}!`);
      } else {
        const repRes = await reportCourseFacultyAction({
          courseCode: course.code,
          facultyId: selectedFaculty.id,
          programId,
        });
        if (!repRes.ok) {
          setErrorMsg(repRes.error);
          return;
        }
        toast.success(`Marked ${course.code} done under ${selectedFaculty.name} — added to Course Catalog!`);
      }

      onCompleted(courseKey, {
        facultyId: selectedFaculty.id,
        facultyName: selectedFaculty.name,
        facultyInitials: selectedFaculty.initials,
      });
      onClose();
    } catch {
      setErrorMsg("Network error while saving. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/65 backdrop-blur-sm modal-safe"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Mark ${course.code} completed`}
        onClick={(e) => e.stopPropagation()}
        className="modal-surface w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-4 py-3.5 sm:px-5 sm:py-4 border-b border-border/80 bg-bg-sidebar/80">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 text-slate-950 flex items-center justify-center flex-shrink-0 shadow-sm">
              <UserCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold font-mono uppercase tracking-wider text-accent">
                Mark Course Completed
              </span>
              <h3 className="text-base sm:text-lg font-bold tracking-tight text-text-primary mt-0.5 break-words leading-snug">
                {course.code} · {course.title}
              </h3>
              <p className="text-xs text-text-muted mt-0.5">
                Which faculty did you complete this course under? Helps SEU students see who teaches
                each course in the Course Catalog.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 -mr-1 -mt-1 rounded-xl text-text-muted hover:text-text-primary hover:bg-bg-card transition-colors duration-150 flex-shrink-0 disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4">
          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-danger/10 border border-danger/30 text-danger text-xs font-medium"
            >
              {errorMsg}
            </div>
          )}

          {/* Faculty Search & List */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold text-text-primary">
                Select Faculty <span className="text-danger">*</span>
              </label>
              {viewerAccess === "active" && !isReviewReadOnly && (
                <button
                  type="button"
                  onClick={() => setShowAddCustom((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-accent/12 border border-accent/25 text-[11px] font-semibold text-accent hover:bg-accent/20 transition-colors duration-150"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  {showAddCustom ? "Cancel New Faculty" : "+ Add Visiting / Missing Faculty"}
                </button>
              )}
            </div>

            {showAddCustom && viewerAccess === "active" && !isReviewReadOnly && (
              <div className="studio-card p-3.5 bg-accent/5 border-accent/30 space-y-2.5">
                <p className="text-xs font-bold text-text-primary">
                  Add Visiting / New SEU Faculty to Directory
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="Full Name (e.g. Dr. Jane Doe) *"
                    className="studio-input sm:col-span-2 px-3 py-2 text-base sm:text-xs"
                  />
                  <input
                    type="text"
                    value={customInitials}
                    onChange={(e) => setCustomInitials(e.target.value.toUpperCase().slice(0, 8))}
                    placeholder="Initials (optional, e.g. JD)"
                    className="studio-input px-3 py-2 text-base sm:text-xs font-mono"
                  />
                  <select
                    value={customDept}
                    onChange={(e) => setCustomDept(e.target.value)}
                    className="studio-input px-3 py-2 text-base sm:text-xs"
                  >
                    {SEU_DEPARTMENTS.map((d) => (
                      <option key={d.code} value={d.code}>
                        {d.code} — {d.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={customDesignation}
                    onChange={(e) => setCustomDesignation(e.target.value)}
                    placeholder="Designation (e.g. Visiting Lecturer)"
                    className="studio-input sm:col-span-2 px-3 py-2 text-base sm:text-xs"
                  />
                </div>
                <button
                  type="button"
                  disabled={addingCustom}
                  onClick={handleAddCustomFaculty}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold hover:opacity-95 transition-opacity duration-150 disabled:opacity-45 shadow-xs"
                >
                  {addingCustom ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <UserPlus className="w-3.5 h-3.5" />
                  )}
                  {addingCustom ? "Saving..." : "Add & Select Faculty"}
                </button>
              </div>
            )}

            {selectedId && (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-accent/12 border border-accent/30 text-xs">
                <span className="truncate text-text-primary font-medium">
                  Selected:{" "}
                  <strong className="text-accent">
                    {selectedId === VISITING_SENTINEL
                      ? "Visiting / Adjunct Faculty (Not Listed)"
                      : selectedFaculty
                        ? `${selectedFaculty.name}${selectedFaculty.initials ? ` (${selectedFaculty.initials})` : ""}`
                        : "Faculty"}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedId("")}
                  className="p-1 rounded-lg text-text-muted hover:text-text-primary flex-shrink-0"
                  aria-label="Clear selected faculty"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Search ${cleanDept} or any SEU faculty by name / initials...`}
                className="studio-input w-full pl-8 pr-8 py-2 text-base sm:text-xs"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear faculty search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-lg text-text-muted hover:text-text-primary"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="max-h-48 overflow-y-auto rounded-xl border border-border/80 bg-bg-sidebar/50 divide-y divide-border/60">
              {filteredFaculty.length === 0 ? (
                <div className="px-3 py-3 text-center text-[11px] text-text-muted">
                  {facultyOptions.length === 0
                    ? "Faculty directory is temporarily unavailable. Select Visiting / Adjunct below."
                    : `No SEU faculty matched "${query.trim()}". Try initials or select Visiting / Adjunct below.`}
                </div>
              ) : (
                filteredFaculty.map((f) => {
                  const isSelected = selectedId === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setSelectedId(f.id)}
                      className={`w-full text-left px-3 py-2.5 flex items-center justify-between gap-2 transition-colors duration-150 ${
                        isSelected ? "bg-accent/12" : "hover:bg-bg-card-hover/70"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-text-primary truncate">
                          {f.name}
                          {f.initials && (
                            <span className="ml-1.5 font-mono text-[11px] text-accent">
                              ({f.initials})
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-text-muted truncate">
                          {f.designation}
                          {f.departments.length > 0 ? ` · ${f.departments.join(", ")}` : ""}
                        </p>
                      </div>
                      {isSelected && <CheckCircle2 className="w-4 h-4 text-accent flex-shrink-0" />}
                    </button>
                  );
                })
              )}

              {/* Fallback Visiting / Not Listed option */}
              <button
                type="button"
                onClick={() => setSelectedId(VISITING_SENTINEL)}
                className={`w-full text-left px-3 py-2.5 flex items-center justify-between gap-2 transition-colors duration-150 ${
                  selectedId === VISITING_SENTINEL ? "bg-accent/12" : "hover:bg-bg-card-hover/70"
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-text-secondary">
                    Visiting / Adjunct Faculty (Not Listed)
                  </p>
                  <p className="text-[11px] text-text-muted">
                    {viewerAccess === "active"
                      ? "Or click '+ Add Visiting / Missing Faculty' above to add & review them"
                      : "Marks locally without adding an unverified teacher name"}
                  </p>
                </div>
                {selectedId === VISITING_SENTINEL && (
                  <CheckCircle2 className="w-4 h-4 text-accent flex-shrink-0" />
                )}
              </button>
            </div>
            {totalMatches > filteredFaculty.length && (
              <p className="text-[10px] font-mono tabular-nums text-text-muted">
                Showing {filteredFaculty.length} of {totalMatches} SEU faculty — type a name or
                initials above to narrow results.
              </p>
            )}
          </div>

          {/* Step 2: Optional Inline Review (Paid Student Pass Feature) */}
          {viewerAccess === "active" ? (
            selectedFaculty && (
              <div className="studio-card p-3.5 space-y-3">
                {isReviewReadOnly ? (
                  <p className="inline-flex items-center gap-1.5 text-xs text-text-muted">
                    <Lock className="w-3.5 h-3.5 flex-shrink-0" />
                    Faculty reviews are currently set to read-only by Campus Admin.
                  </p>
                ) : (
                  <>
                    <label className="flex items-center justify-between gap-2 cursor-pointer">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-text-primary">
                        <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                        Also rate &amp; review {selectedFaculty.name}
                      </span>
                      <input
                        type="checkbox"
                        checked={wantReview}
                        onChange={(e) => setWantReview(e.target.checked)}
                        className="w-4 h-4 accent-amber-500"
                      />
                    </label>

                    {wantReview && (
                      <div className="space-y-2.5 pt-2.5 border-t border-border/70">
                        {reviewGuideline && (
                          <p className="text-[11px] text-text-secondary bg-bg-sidebar/60 border border-border/80 rounded-xl px-3 py-2 leading-relaxed">
                            {reviewGuideline}
                          </p>
                        )}
                        <MiniStarPicker
                          label="Teaching Quality"
                          value={teachingQuality}
                          onChange={setTeachingQuality}
                        />
                        <MiniStarPicker
                          label="Grading Fairness"
                          value={gradingFairness}
                          onChange={setGradingFairness}
                        />
                        <MiniStarPicker
                          label="Helpfulness"
                          value={helpfulness}
                          onChange={setHelpfulness}
                        />
                        <div className="space-y-1">
                          <textarea
                            value={reviewText}
                            onChange={(e) => setReviewText(e.target.value)}
                            rows={3}
                            maxLength={1000}
                            placeholder={`Share how ${selectedFaculty.name} teaches ${course.code} (quizzes, grading, labs, exam tips — min 20 chars)...`}
                            className="studio-input w-full p-2.5 text-base sm:text-xs resize-none"
                          />
                          <p
                            className={`text-[10px] text-right font-mono tabular-nums ${
                              reviewText.trim().length >= 20
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-text-muted"
                            }`}
                          >
                            {reviewText.trim().length} / 20 min chars
                          </p>
                        </div>
                        {allowAnonymousReviews || facultyPage.isAdmin ? (
                          <label className="flex items-center gap-2 text-xs text-text-secondary cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={isAnonymous}
                              onChange={(e) => setIsAnonymous(e.target.checked)}
                              className="accent-amber-500"
                            />
                            Post anonymously (hide my name from other students)
                          </label>
                        ) : (
                          <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-xl px-3 py-2">
                            Anonymous reviews are currently disabled by Campus Admin — your verified
                            student identity will appear on this review.
                          </p>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            )
          ) : (
            <div className="studio-card p-4 bg-gradient-to-r from-amber-500/10 to-primary/5 border-amber-500/30 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-text-primary">
                <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 flex-shrink-0" />
                Rate Faculty, Add Visiting Teachers &amp; Unlock Per-Course Reviews
              </div>
              <p className="text-[11px] text-text-secondary leading-relaxed">
                Marking courses is 100% free! Upgrade to the{" "}
                <strong className="text-text-primary">SEU Student Pass</strong> to review teachers
                inline, add unlisted visiting faculty, and read all faculty ratings for every course
                in the Course Catalog.
              </p>
              <Link
                href={
                  viewerAccess === "unpaid"
                    ? "/activate?callbackUrl=%2Ftools%2Fcurriculum"
                    : "/register?callbackUrl=%2Ftools%2Fcurriculum"
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-[11px] font-bold hover:opacity-95 transition-opacity duration-150 shadow-xs"
              >
                <Crown className="w-3 h-3" />
                {viewerAccess === "unpaid" ? "Activate Student Pass" : "Sign Up & Unlock Pass"}
              </Link>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-3.5 sm:px-5 border-t border-border/80 bg-bg-sidebar/70 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-bg-card border border-border/80 text-xs font-semibold text-text-secondary hover:text-text-primary hover:border-border-hover transition-colors duration-150 disabled:opacity-40"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!selectedId || submitting || isMappingReadOnly}
            onClick={handleConfirm}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold hover:opacity-95 transition-opacity duration-150 disabled:opacity-40 shadow-xs"
          >
            {submitting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5" />
            )}
            {submitting
              ? "Saving..."
              : viewerAccess === "active" && wantReview && !isReviewReadOnly && selectedFaculty
                ? "Mark Completed & Submit Review"
                : "Mark Completed"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Bulk Semester "Mark All" Modal ──────────────────────────────────────────

export function MarkSemesterFacultyModal({
  semesterNumber,
  courses,
  programId,
  programDeptCode,
  facultyOptions,
  onCompletedBulk,
  onClose,
}: {
  semesterNumber: number;
  courses: Array<{ key: string; course: ProgramCourse }>;
  programId: string;
  programDeptCode: string;
  facultyOptions: PublicFacultyOption[];
  onCompletedBulk: (entries: Array<{ key: string; record: CompletedFacultyRecord }>) => void;
  onClose: () => void;
}) {
  const curriculumPage = usePageOverride("/tools/curriculum");
  const isMappingReadOnly = curriculumPage.isReadOnlyForUser;
  const cleanDept = resolveProgramDepartmentCode(programDeptCode);
  const [selections, setSelections] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    const releaseLock = acquireBodyScrollLock();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      releaseLock();
    };
  }, [onClose, submitting]);

  const { deptFaculty, otherFaculty } = useMemo(() => {
    const dept: PublicFacultyOption[] = [];
    const other: PublicFacultyOption[] = [];
    for (const f of facultyOptions) {
      if (f.departments.includes(cleanDept)) dept.push(f);
      else other.push(f);
    }
    dept.sort((a, b) => a.name.localeCompare(b.name));
    other.sort((a, b) => a.name.localeCompare(b.name));
    return { deptFaculty: dept, otherFaculty: other };
  }, [facultyOptions, cleanDept]);

  const allSelected = courses.every((c) => Boolean(selections[c.key]));

  const handleConfirmAll = async () => {
    setErrorMsg("");
    if (isMappingReadOnly) {
      setErrorMsg("Curriculum updates are currently set to read-only by Campus Admin.");
      return;
    }
    if (!allSelected) {
      setErrorMsg("Please select a faculty (or Visiting / Not Listed) for each course.");
      return;
    }

    const facultyById = new Map(facultyOptions.map((f) => [f.id, f]));
    const dbReports: Array<{ courseCode: string; facultyId: string; programId: string }> = [];
    const completedEntries: Array<{ key: string; record: CompletedFacultyRecord }> = [];

    for (const item of courses) {
      const sel = selections[item.key];
      if (sel === VISITING_SENTINEL) {
        completedEntries.push({
          key: item.key,
          record: { facultyId: null, facultyName: "Visiting / Unlisted Faculty", facultyInitials: null },
        });
      } else {
        const fac = facultyById.get(sel);
        if (fac) {
          dbReports.push({ courseCode: item.course.code, facultyId: fac.id, programId });
          completedEntries.push({
            key: item.key,
            record: { facultyId: fac.id, facultyName: fac.name, facultyInitials: fac.initials },
          });
        }
      }
    }

    setSubmitting(true);
    try {
      if (dbReports.length > 0) {
        const res = await reportBulkCourseFacultyAction(dbReports);
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
      }
      onCompletedBulk(completedEntries);
      toast.success(`Marked Semester ${semesterNumber} completed & updated Course Catalog!`);
      onClose();
    } catch {
      setErrorMsg("Network error while saving semester faculty list.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/65 backdrop-blur-sm modal-safe"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Mark Semester ${semesterNumber} completed`}
        onClick={(e) => e.stopPropagation()}
        className="modal-surface w-full max-w-xl max-h-[88dvh] flex flex-col overflow-hidden"
      >
        <div className="flex items-start justify-between gap-3 px-4 py-3.5 sm:px-5 sm:py-4 border-b border-border/80 bg-bg-sidebar/80">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 text-slate-950 flex items-center justify-center flex-shrink-0 shadow-sm">
              <UserCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold font-mono tabular-nums uppercase tracking-wider text-accent">
                Complete Semester {semesterNumber}
              </span>
              <h3 className="text-base sm:text-lg font-bold tracking-tight text-text-primary mt-0.5 leading-snug">
                Select Faculty for{" "}
                <span className="font-mono tabular-nums">{courses.length}</span> Course
                {courses.length > 1 ? "s" : ""}
              </h3>
              <p className="text-xs text-text-muted mt-0.5">
                Pick the faculty you took each course under to build SEU&apos;s crowdsourced Course
                Catalog.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 -mr-1 -mt-1 rounded-xl text-text-muted hover:text-text-primary hover:bg-bg-card transition-colors duration-150 disabled:opacity-40 flex-shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-3">
          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-danger/10 border border-danger/30 text-danger text-xs font-medium"
            >
              {errorMsg}
            </div>
          )}

          {courses.map(({ key, course }) => (
            <div
              key={key}
              className="studio-card p-3.5 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-mono font-bold text-accent">{course.code}</span>
                <span className="studio-pill font-mono tabular-nums text-[10px]">
                  {course.credits} Cr
                </span>
              </div>
              <p className="text-xs font-semibold text-text-primary">{course.title}</p>
              <select
                disabled={isMappingReadOnly}
                value={selections[key] || ""}
                onChange={(e) => setSelections((prev) => ({ ...prev, [key]: e.target.value }))}
                className="studio-input w-full px-3 py-2 text-base sm:text-xs disabled:opacity-55"
              >
                <option value="">-- Select faculty for {course.code} --</option>
                <option value={VISITING_SENTINEL}>Visiting / Adjunct Faculty (Not Listed)</option>
                {deptFaculty.length > 0 && (
                  <optgroup label={`${cleanDept} Faculty (${deptFaculty.length})`}>
                    {deptFaculty.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                        {f.initials ? ` (${f.initials})` : ""}
                      </option>
                    ))}
                  </optgroup>
                )}
                {otherFaculty.length > 0 && (
                  <optgroup label={`Other SEU Departments (${otherFaculty.length})`}>
                    {otherFaculty.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                        {f.initials ? ` (${f.initials})` : ""} — {f.departments.join(", ")}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>
          ))}
        </div>

        <div className="px-4 py-3.5 sm:px-5 border-t border-border/80 bg-bg-sidebar/70 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-bg-card border border-border/80 text-xs font-semibold text-text-secondary hover:text-text-primary hover:border-border-hover transition-colors duration-150 disabled:opacity-40"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!allSelected || submitting || isMappingReadOnly}
            onClick={handleConfirmAll}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold hover:opacity-95 transition-opacity duration-150 disabled:opacity-40 shadow-xs"
          >
            {submitting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5" />
            )}
            {submitting ? "Saving..." : `Confirm Semester ${semesterNumber}`}
          </button>
        </div>
      </div>
    </div>
  );
}
