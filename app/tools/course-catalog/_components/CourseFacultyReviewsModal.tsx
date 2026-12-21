"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  X,
  Star,
  Lock,
  Crown,
  Users,
  Loader2,
  Send,
  UserPlus,
  BookOpen,
  Award,
  Heart,
  Search,
  CheckCircle2,
} from "lucide-react";
import { toast } from "sonner";
import { SEU_DEPARTMENTS } from "@/lib/constants";
import { getMembershipPlans } from "@/lib/membership";
import { resolveProgramDepartmentCode } from "@/lib/course-faculty-utils";
import { acquireBodyScrollLock } from "@/lib/scroll-lock";
import type { FlattenedCatalogCourse } from "@/lib/curriculum-data";
import type {
  CourseFacultyReviewDetail,
  PublicCourseFacultyEntry,
  PublicFacultyOption,
  ViewerAccessLevel,
} from "@/lib/course-faculty";
import {
  addCustomVisitingFacultyAction,
  getCourseFacultyReviewsAction,
  getPublicFacultyOptionsAction,
  reportCourseFacultyAction,
  submitCourseFacultyReviewAction,
} from "@/app/tools/curriculum/actions";

function StarRow({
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
            className="p-0.5 hover:scale-110 transition-transform"
          >
            <Star
              className={`w-4 h-4 ${
                n <= value ? "fill-amber-400 text-amber-400" : "text-text-muted/40"
              }`}
            />
          </button>
        ))}
      </div>
    </div>
  );
}

export function CourseFacultyReviewsModal({
  course,
  publicEntries,
  initialFacultyId,
  initialShowAdd = false,
  viewerAccess,
  onReviewSubmitted,
  onFacultyAdded,
  onClose,
}: {
  course: FlattenedCatalogCourse;
  publicEntries: PublicCourseFacultyEntry[];
  initialFacultyId?: string | null;
  initialShowAdd?: boolean;
  viewerAccess: ViewerAccessLevel;
  onReviewSubmitted: () => void;
  onFacultyAdded: (fac: PublicFacultyOption) => void;
  onClose: () => void;
}) {
  const semesterPriceBdt = useMemo(() => getMembershipPlans().SEMESTER.priceBdt, []);
  const [loading, setLoading] = useState(viewerAccess === "active");
  const [details, setDetails] = useState<CourseFacultyReviewDetail[]>([]);
  const [activeFacultyId, setActiveFacultyId] = useState<string>(
    initialFacultyId || publicEntries[0]?.facultyId || ""
  );
  const [loadError, setLoadError] = useState("");

  // Inline review form (Active Pass)
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [teachingQuality, setTeachingQuality] = useState(4);
  const [gradingFairness, setGradingFairness] = useState(4);
  const [helpfulness, setHelpfulness] = useState(4);
  const [reviewText, setReviewText] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Add existing or visiting faculty for this course (Active Pass)
  const cleanDept = resolveProgramDepartmentCode(course.programCode);
  const defaultDept = SEU_DEPARTMENTS.some((d) => d.code === cleanDept) ? cleanDept : "CSE";
  const [showAddPanel, setShowAddPanel] = useState(initialShowAdd && viewerAccess === "active");
  const [addMode, setAddMode] = useState<"existing" | "visiting">("existing");
  const [allFacultyOptions, setAllFacultyOptions] = useState<PublicFacultyOption[]>([]);
  const [facultyListLoaded, setFacultyListLoaded] = useState(false);
  const [facultyListLoading, setFacultyListLoading] = useState(false);
  const [facultyListError, setFacultyListError] = useState("");
  const [facultyListRetryCount, setFacultyListRetryCount] = useState(0);
  const [facultyQuery, setFacultyQuery] = useState("");
  const [selectedExistingId, setSelectedExistingId] = useState("");
  const [linkingExisting, setLinkingExisting] = useState(false);

  const [vName, setVName] = useState("");
  const [vInitials, setVInitials] = useState("");
  const [vDept, setVDept] = useState(defaultDept);
  const [vDesignation, setVDesignation] = useState("Visiting / Adjunct Faculty");
  const [addingVisiting, setAddingVisiting] = useState(false);

  useEffect(() => {
    const releaseLock = acquireBodyScrollLock();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting && !linkingExisting && !addingVisiting) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      releaseLock();
    };
  }, [onClose, submitting, linkingExisting, addingVisiting]);

  useEffect(() => {
    if (!showAddPanel || addMode !== "existing" || facultyListLoaded) return;
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFacultyListLoading(true);
    setFacultyListError("");
    getPublicFacultyOptionsAction()
      .then((res) => {
        if (cancelled) return;
        if (res.ok) {
          setAllFacultyOptions(res.data);
          setFacultyListLoaded(true);
        } else {
          setFacultyListError(res.error || "Could not load faculty directory.");
        }
      })
      .catch(() => {
        if (!cancelled) setFacultyListError("Network error loading faculty directory.");
      })
      .finally(() => {
        if (!cancelled) setFacultyListLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [showAddPanel, addMode, facultyListLoaded, facultyListRetryCount]);

  const loadingFacultyList = facultyListLoading;

  const filteredExistingFaculty = useMemo(() => {
    const q = facultyQuery.trim().toLowerCase();
    const sorted = [...allFacultyOptions].sort((a, b) => {
      const aMatch = a.departments.includes(cleanDept) ? 1 : 0;
      const bMatch = b.departments.includes(cleanDept) ? 1 : 0;
      if (aMatch !== bMatch) return bMatch - aMatch;
      return a.name.localeCompare(b.name);
    });
    const matched = !q
      ? sorted
      : sorted.filter(
          (f) =>
            f.name.toLowerCase().includes(q) ||
            (f.initials && f.initials.toLowerCase().includes(q)) ||
            f.departments.some((d) => d.toLowerCase().includes(q))
        );
    return matched.slice(0, 30);
  }, [allFacultyOptions, cleanDept, facultyQuery]);

  const reloadDetails = async (preferredFacultyId?: string) => {
    if (viewerAccess !== "active") return;
    setLoading(true);
    setLoadError("");
    try {
      const res = await getCourseFacultyReviewsAction(course.code);
      if (res.ok) {
        setDetails(res.data);
        setActiveFacultyId((cur) => {
          const target = preferredFacultyId ?? cur;
          if (target && res.data.some((d) => d.facultyId === target)) return target;
          return res.data[0]?.facultyId ?? "";
        });
      } else {
        setLoadError(res.error);
      }
    } catch {
      setLoadError("Could not load faculty reviews. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (viewerAccess !== "active") return;
    let cancelled = false;
    getCourseFacultyReviewsAction(course.code)
      .then((res) => {
        if (cancelled) return;
        if (res.ok) {
          setDetails(res.data);
          setLoadError("");
          setActiveFacultyId((cur) =>
            res.data.length > 0 && !res.data.some((d) => d.facultyId === cur)
              ? res.data[0].facultyId
              : cur
          );
        } else {
          setLoadError(res.error);
        }
      })
      .catch(() => {
        if (!cancelled) setLoadError("Could not load faculty reviews. Please try again.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [course.code, viewerAccess]);

  const activeDetail =
    details.find((d) => d.facultyId === activeFacultyId) ?? details[0] ?? null;

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDetail) return;
    if (reviewText.trim().length < 20) {
      toast.error("Please write at least 20 characters.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await submitCourseFacultyReviewAction({
        facultyId: activeDetail.facultyId,
        courseCode: course.code,
        programId: course.programId,
        teachingQuality,
        gradingFairness,
        helpfulness,
        reviewText: reviewText.trim(),
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Review published for ${activeDetail.name}!`);
      setReviewText("");
      setShowReviewForm(false);
      await reloadDetails(activeDetail.facultyId);
      onReviewSubmitted();
    } catch {
      toast.error("Network error while submitting review.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleLinkExistingFaculty = async () => {
    const fac = allFacultyOptions.find((f) => f.id === selectedExistingId);
    if (!fac) {
      toast.error("Select a faculty member first.");
      return;
    }
    setLinkingExisting(true);
    try {
      const res = await reportCourseFacultyAction({
        courseCode: course.code,
        facultyId: fac.id,
        programId: course.programId,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Linked ${fac.name} to ${course.code}!`);
      onFacultyAdded(fac);
      setSelectedExistingId("");
      setShowAddPanel(false);
      await reloadDetails(fac.id);
      onReviewSubmitted();
    } catch {
      toast.error("Network error while linking faculty.");
    } finally {
      setLinkingExisting(false);
    }
  };

  const handleAddVisiting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (vName.trim().length < 3) {
      toast.error("Enter the faculty's full name (at least 3 characters).");
      return;
    }
    setAddingVisiting(true);
    try {
      const res = await addCustomVisitingFacultyAction({
        name: vName.trim(),
        initials: vInitials.trim() || undefined,
        departmentCode: vDept,
        designation: vDesignation.trim() || "Visiting / Adjunct Faculty",
        courseCode: course.code,
        programId: course.programId,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        res.alreadyExisted
          ? `Linked existing faculty ${res.faculty.name} to ${course.code}!`
          : `Added ${res.faculty.name} and linked to ${course.code}!`
      );
      onFacultyAdded(res.faculty);
      setVName("");
      setVInitials("");
      setShowAddPanel(false);
      await reloadDetails(res.faculty.id);
      onReviewSubmitted();
    } catch {
      toast.error("Network error while adding faculty.");
    } finally {
      setAddingVisiting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/65 backdrop-blur-sm modal-safe"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Faculty reviews for ${course.code}`}
        onClick={(e) => e.stopPropagation()}
        className="modal-surface w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 p-4 sm:p-5 border-b border-border/60">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-accent">
              <Users className="w-3.5 h-3.5" /> Faculty Teaching {course.code}
            </span>
            <h3 className="text-base sm:text-lg font-bold text-text-primary mt-0.5 break-words">
              {course.title}
            </h3>
            <p className="text-xs text-text-muted mt-0.5">
              Crowdsourced by SEU students who completed this course
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reviews modal"
            className="p-2 -mr-1 -mt-1 rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-card-hover flex-shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4">
          {viewerAccess !== "active" ? (
            /* Locked Preview for Guests / Unpaid Users */
            <div className="space-y-4">
              {publicEntries.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-text-secondary">
                    Faculty Reported for {course.code} ({publicEntries.length})
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {publicEntries.map((entry) => (
                      <div
                        key={entry.facultyId}
                        className="p-3 rounded-xl bg-bg-dark/50 border border-border flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-text-primary truncate">
                            {entry.name}
                            {entry.initials ? ` (${entry.initials})` : ""}
                          </p>
                          <p className="text-[11px] text-text-muted truncate">
                            {entry.designation} · {entry.reportCount} student
                            {entry.reportCount > 1 ? "s" : ""}
                          </p>
                        </div>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-bold flex-shrink-0">
                          <Lock className="w-2.5 h-2.5" />
                          {entry.totalReviews > 0 ? `${entry.totalReviews} rev` : "Locked"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="p-5 rounded-2xl bg-gradient-to-br from-amber-500/10 via-primary/10 to-transparent border border-amber-500/30 text-center space-y-3">
                <div className="w-11 h-11 rounded-2xl bg-amber-500/15 text-amber-500 flex items-center justify-center mx-auto">
                  <Crown className="w-5 h-5" />
                </div>
                <h4 className="text-base font-bold text-text-primary">
                  Unlock All Faculty Ratings &amp; Student Reviews for {course.code}
                </h4>
                <p className="text-xs text-text-secondary max-w-md mx-auto leading-relaxed">
                  See exact Teaching, Grading Fairness, and Helpfulness scores + honest student
                  reviews for every teacher who takes this course before advising — included with
                  the SEU Student Pass (৳{semesterPriceBdt}/semester).
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <Link
                    href={
                      viewerAccess === "unpaid"
                        ? "/activate?callbackUrl=%2Ftools%2Fcourse-catalog"
                        : "/register?callbackUrl=%2Ftools%2Fcourse-catalog"
                    }
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold hover:opacity-95"
                  >
                    <Crown className="w-3.5 h-3.5" />
                    {viewerAccess === "unpaid"
                      ? "Activate Student Pass"
                      : "Sign Up & Unlock Pass"}
                  </Link>
                  {viewerAccess === "guest" && (
                    <Link
                      href="/login?callbackUrl=%2Ftools%2Fcourse-catalog"
                      className="px-4 py-2.5 rounded-xl border border-border text-xs font-semibold text-text-primary hover:border-accent"
                    >
                      Already have a pass? Log In
                    </Link>
                  )}
                </div>
              </div>
            </div>
          ) : loading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-text-muted">
              <Loader2 className="w-6 h-6 animate-spin text-accent" />
              <p className="text-xs">Loading faculty ratings &amp; student reviews...</p>
            </div>
          ) : loadError ? (
            <div
              role="alert"
              className="p-4 rounded-xl bg-danger/10 border border-danger/30 text-danger text-xs flex flex-wrap items-center justify-between gap-2"
            >
              <span>{loadError}</span>
              <button
                type="button"
                onClick={() => void reloadDetails(activeFacultyId)}
                className="px-3 py-1.5 rounded-lg border border-border bg-bg-card text-text-primary font-semibold hover:border-accent"
              >
                Retry
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Faculty Tabs + Add Visiting Faculty Button */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {details.map((d) => {
                    const isActive = activeDetail?.facultyId === d.facultyId;
                    return (
                      <button
                        key={d.facultyId}
                        type="button"
                        onClick={() => {
                          setActiveFacultyId(d.facultyId);
                          setShowReviewForm(false);
                          setReviewText("");
                          setTeachingQuality(4);
                          setGradingFairness(4);
                          setHelpfulness(4);
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                          isActive
                            ? "bg-amber-400 text-slate-950 border-amber-400"
                            : "bg-bg-dark/50 border-border text-text-secondary hover:text-text-primary"
                        }`}
                      >
                        <span>
                          {d.name}
                          {d.initials ? ` (${d.initials})` : ""}
                        </span>
                        <span
                          className={`inline-flex items-center gap-0.5 text-[11px] font-mono ${
                            isActive ? "text-slate-950/80" : "text-amber-500"
                          }`}
                        >
                          <Star className="w-3 h-3 fill-current" />
                          {d.totalReviews > 0 ? d.overallRating.toFixed(1) : "New"}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setShowAddPanel((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent hover:underline"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  {showAddPanel ? "Cancel" : "+ Add / Link Faculty"}
                </button>
              </div>

              {/* Add Existing or Visiting Faculty Inline Panel */}
              {showAddPanel && (
                <div className="p-3.5 rounded-xl bg-accent/5 border border-accent/30 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-text-primary">
                      Add a Faculty Member Who Teaches {course.code}
                    </p>
                    <div className="inline-flex rounded-lg bg-bg-dark/60 border border-border p-0.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setAddMode("existing")}
                        className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                          addMode === "existing"
                            ? "bg-amber-400 text-slate-950"
                            : "text-text-secondary hover:text-text-primary"
                        }`}
                      >
                        Existing SEU Faculty
                      </button>
                      <button
                        type="button"
                        onClick={() => setAddMode("visiting")}
                        className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                          addMode === "visiting"
                            ? "bg-amber-400 text-slate-950"
                            : "text-text-secondary hover:text-text-primary"
                        }`}
                      >
                        Visiting / New
                      </button>
                    </div>
                  </div>

                  {addMode === "existing" ? (
                    <div className="space-y-2.5">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={facultyQuery}
                          onChange={(e) => setFacultyQuery(e.target.value)}
                          placeholder={`Search ${cleanDept} or any SEU faculty by name / initials...`}
                          className="w-full rounded-lg bg-bg-dark/70 border border-border pl-8 pr-8 py-2 text-xs text-text-primary focus:outline-none focus:border-accent"
                        />
                        {facultyQuery && (
                          <button
                            type="button"
                            onClick={() => setFacultyQuery("")}
                            aria-label="Clear faculty search"
                            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-text-muted hover:text-text-primary"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <div className="max-h-40 overflow-y-auto rounded-lg border border-border bg-bg-dark/40 divide-y divide-border/50">
                        {loadingFacultyList ? (
                          <div className="p-3 text-center text-xs text-text-muted flex items-center justify-center gap-1.5">
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-accent" />
                            Loading SEU faculty directory...
                          </div>
                        ) : facultyListError ? (
                          <div className="p-3 text-center text-xs text-danger space-y-2">
                            <p>{facultyListError}</p>
                            <button
                              type="button"
                              onClick={() => setFacultyListRetryCount((c) => c + 1)}
                              className="px-2.5 py-1 rounded-lg border border-border bg-bg-card text-text-primary font-semibold hover:border-accent"
                            >
                              Retry
                            </button>
                          </div>
                        ) : filteredExistingFaculty.length === 0 ? (
                          <div className="p-3 text-center text-xs text-text-muted">
                            No faculty matched. Switch to &ldquo;Visiting / New&rdquo; to add them.
                          </div>
                        ) : (
                          filteredExistingFaculty.map((f) => {
                            const isSel = selectedExistingId === f.id;
                            return (
                              <button
                                key={f.id}
                                type="button"
                                onClick={() => setSelectedExistingId(f.id)}
                                className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 transition-colors ${
                                  isSel ? "bg-amber-500/15" : "hover:bg-bg-card-hover/60"
                                }`}
                              >
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-text-primary truncate">
                                    {f.name}
                                    {f.initials && (
                                      <span className="ml-1 font-mono text-[11px] text-accent">
                                        ({f.initials})
                                      </span>
                                    )}
                                  </p>
                                  <p className="text-[11px] text-text-muted truncate">
                                    {f.designation}
                                    {f.departments.length > 0 ? ` · ${f.departments.join(", ")}` : ""}
                                  </p>
                                </div>
                                {isSel && <CheckCircle2 className="w-4 h-4 text-accent flex-shrink-0" />}
                              </button>
                            );
                          })
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={!selectedExistingId || linkingExisting}
                        onClick={handleLinkExistingFaculty}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-400 text-slate-950 text-xs font-bold hover:opacity-95 disabled:opacity-50"
                      >
                        {linkingExisting ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <UserPlus className="w-3.5 h-3.5" />
                        )}
                        {linkingExisting ? "Linking..." : `Link Selected Faculty to ${course.code}`}
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={handleAddVisiting} className="space-y-2.5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={vName}
                          onChange={(e) => setVName(e.target.value)}
                          placeholder="Faculty Full Name *"
                          required
                          className="sm:col-span-2 rounded-lg bg-bg-dark/70 border border-border px-3 py-2 text-xs text-text-primary focus:outline-none focus:border-accent"
                        />
                        <input
                          type="text"
                          value={vInitials}
                          onChange={(e) => setVInitials(e.target.value.toUpperCase().slice(0, 8))}
                          placeholder="Initials (optional)"
                          className="rounded-lg bg-bg-dark/70 border border-border px-3 py-2 text-xs font-mono text-text-primary focus:outline-none focus:border-accent"
                        />
                        <select
                          value={vDept}
                          onChange={(e) => setVDept(e.target.value)}
                          className="rounded-lg bg-bg-dark/70 border border-border px-3 py-2 text-xs text-text-primary focus:outline-none focus:border-accent"
                        >
                          {SEU_DEPARTMENTS.map((d) => (
                            <option key={d.code} value={d.code}>
                              {d.code} — {d.name}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={vDesignation}
                          onChange={(e) => setVDesignation(e.target.value)}
                          placeholder="Designation (e.g. Visiting Lecturer)"
                          className="sm:col-span-2 rounded-lg bg-bg-dark/70 border border-border px-3 py-2 text-xs text-text-primary focus:outline-none focus:border-accent"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={addingVisiting}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-400 text-slate-950 text-xs font-bold hover:opacity-95 disabled:opacity-50"
                      >
                        {addingVisiting ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <UserPlus className="w-3.5 h-3.5" />
                        )}
                        {addingVisiting ? "Adding..." : `Add & Link to ${course.code}`}
                      </button>
                    </form>
                  )}
                </div>
              )}

              {/* Active Faculty Rating Card & Reviews */}
              {activeDetail ? (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-bg-dark/50 border border-border space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h4 className="text-sm sm:text-base font-bold text-text-primary">
                          {activeDetail.name}
                          {activeDetail.initials && (
                            <span className="ml-1.5 font-mono text-xs text-accent">
                              ({activeDetail.initials})
                            </span>
                          )}
                        </h4>
                        <p className="text-xs text-text-muted">
                          {activeDetail.designation} · {activeDetail.department}
                          {activeDetail.room ? ` · Room ${activeDetail.room}` : ""}
                        </p>
                        <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-0.5">
                          Reported by {activeDetail.reportCount} student
                          {activeDetail.reportCount > 1 ? "s" : ""} for {course.code}
                        </p>
                      </div>
                      <div className="text-right">
                        <div className="inline-flex items-center gap-1 text-xl font-extrabold text-amber-500 font-mono">
                          <Star className="w-5 h-5 fill-amber-400 text-amber-400" />
                          {activeDetail.totalReviews > 0
                            ? activeDetail.overallRating.toFixed(1)
                            : "—"}
                        </div>
                        <p className="text-[11px] text-text-muted">
                          {activeDetail.totalReviews} review
                          {activeDetail.totalReviews === 1 ? "" : "s"}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 min-[360px]:grid-cols-3 gap-2 pt-2 border-t border-border/60 text-center">
                      <div className="p-2 rounded-lg bg-bg-card/60">
                        <p className="text-[10px] text-text-muted inline-flex items-center gap-1">
                          <BookOpen className="w-3 h-3" /> Teaching
                        </p>
                        <p className="text-sm font-bold font-mono text-text-primary">
                          {activeDetail.totalReviews > 0
                            ? activeDetail.avgTeachingQuality.toFixed(1)
                            : "—"}
                        </p>
                      </div>
                      <div className="p-2 rounded-lg bg-bg-card/60">
                        <p className="text-[10px] text-text-muted inline-flex items-center gap-1">
                          <Award className="w-3 h-3" /> Grading
                        </p>
                        <p className="text-sm font-bold font-mono text-text-primary">
                          {activeDetail.totalReviews > 0
                            ? activeDetail.avgGradingFairness.toFixed(1)
                            : "—"}
                        </p>
                      </div>
                      <div className="p-2 rounded-lg bg-bg-card/60">
                        <p className="text-[10px] text-text-muted inline-flex items-center gap-1">
                          <Heart className="w-3 h-3" /> Helpfulness
                        </p>
                        <p className="text-sm font-bold font-mono text-text-primary">
                          {activeDetail.totalReviews > 0
                            ? activeDetail.avgHelpfulness.toFixed(1)
                            : "—"}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <Link
                        href="/dashboard/faculty"
                        className="text-[11px] text-text-muted hover:text-accent underline"
                      >
                        Open full Faculty Reviews directory
                      </Link>
                      <button
                        type="button"
                        onClick={() => setShowReviewForm((v) => !v)}
                        className="px-3 py-1.5 rounded-lg bg-amber-400 text-slate-950 text-xs font-bold hover:opacity-95"
                      >
                        {showReviewForm ? "Close Review Form" : "Write / Update Review"}
                      </button>
                    </div>
                  </div>

                  {showReviewForm && (
                    <form
                      onSubmit={handleSubmitReview}
                      className="p-4 rounded-xl bg-bg-dark/60 border border-accent/30 space-y-3"
                    >
                      <p className="text-xs font-bold text-text-primary">
                        Review {activeDetail.name} for {course.code}
                      </p>
                      <StarRow
                        label="Teaching Quality"
                        value={teachingQuality}
                        onChange={setTeachingQuality}
                      />
                      <StarRow
                        label="Grading Fairness"
                        value={gradingFairness}
                        onChange={setGradingFairness}
                      />
                      <StarRow
                        label="Helpfulness"
                        value={helpfulness}
                        onChange={setHelpfulness}
                      />
                      <div className="space-y-1">
                        <textarea
                          value={reviewText}
                          onChange={(e) => setReviewText(e.target.value)}
                          rows={3}
                          required
                          minLength={20}
                          maxLength={1000}
                          placeholder="Share quizzes, grading style, lab difficulty, or tips for juniors (min 20 chars)..."
                          className="w-full rounded-xl bg-bg-card border border-border p-2.5 text-xs text-text-primary focus:outline-none focus:border-accent resize-none"
                        />
                        <p
                          className={`text-[10px] text-right font-mono ${
                            reviewText.trim().length >= 20
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-text-muted"
                          }`}
                        >
                          {reviewText.trim().length} / 20 min chars
                        </p>
                      </div>
                      <button
                        type="submit"
                        disabled={submitting}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold hover:opacity-95 disabled:opacity-50"
                      >
                        {submitting ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        {submitting ? "Submitting..." : "Publish Review"}
                      </button>
                    </form>
                  )}

                  {/* Reviews List */}
                  <div className="space-y-2.5">
                    <p className="text-xs font-semibold text-text-secondary">
                      Student Reviews ({activeDetail.reviews.length})
                    </p>
                    {activeDetail.reviews.length === 0 ? (
                      <div className="p-5 rounded-xl bg-bg-dark/40 border border-border text-center text-xs text-text-muted">
                        No written reviews for {activeDetail.name} yet. Be the first to review!
                      </div>
                    ) : (
                      activeDetail.reviews.map((rev) => (
                        <div
                          key={rev.id}
                          className="p-3.5 rounded-xl bg-bg-dark/40 border border-border space-y-1.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {rev.courseCode && (
                                <span className="px-2 py-0.5 rounded-md bg-primary/15 text-accent font-mono font-bold text-[10px]">
                                  Took {rev.courseCode}
                                </span>
                              )}
                              <span className="text-text-muted font-mono">
                                T:{rev.teachingQuality} · G:{rev.gradingFairness} · H:
                                {rev.helpfulness}
                              </span>
                            </div>
                            <span className="text-text-muted">{rev.createdAt}</span>
                          </div>
                          <p className="text-xs text-text-primary leading-relaxed whitespace-pre-line break-words">
                            {rev.reviewText}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              ) : (
                <div className="p-6 rounded-xl bg-bg-dark/40 border border-border text-center space-y-2">
                  <p className="text-sm font-semibold text-text-primary">
                    No faculty reported for {course.code} yet
                  </p>
                  <p className="text-xs text-text-muted">
                    Mark this course completed in the{" "}
                    <Link
                      href={`/tools/curriculum?program=${encodeURIComponent(course.programId)}`}
                      className="text-accent underline"
                    >
                      SEU Curriculum Roadmap
                    </Link>{" "}
                    or add a visiting teacher above.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
