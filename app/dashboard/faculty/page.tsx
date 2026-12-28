"use client";

import { useState, useEffect, useMemo, useDeferredValue, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Star,
  Search,
  User,
  X,
  Send,
  BookOpen,
  Award,
  Heart,
  Flag,
  ChevronDown,
  UserPlus,
  Loader2,
  MapPin,
  Mail,
  Lock,
  Eye,
  EyeOff,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";
import { SEU_DEPARTMENTS } from "@/lib/constants";
import { normalizeDisplayCourseCode, stripCourseSectionSuffix } from "@/lib/course-faculty-utils";
import { acquireBodyScrollLock } from "@/lib/scroll-lock";
import { useUiConfig, usePageOverride } from "@/components/studio/StudioContext";
import {
  StudioPageHeader,
  StudioToolbar,
  StudioEmptyState,
} from "@/components/studio/StudioUI";
import { getFacultyList, getFacultyReviews, submitReview, flagFacultyReview } from "./actions";
import { addCustomVisitingFacultyAction } from "@/app/tools/curriculum/actions";

interface FacultyCourseTag {
  courseCode: string;
  reportCount: number;
}

interface FacultyMember {
  id: string;
  name: string;
  designation: string;
  initials?: string | null;
  room?: string | null;
  email?: string | null;
  department: string;
  photoUrl?: string | null;
  avgTeachingQuality: number;
  avgGradingFairness: number;
  avgHelpfulness: number;
  overallRating: number;
  totalReviews: number;
  coursesTaught?: FacultyCourseTag[];
}

interface Review {
  id: string;
  courseCode?: string | null;
  teachingQuality: number;
  gradingFairness: number;
  helpfulness: number;
  reviewText: string;
  isFlagged?: boolean;
  authorName?: string | null;
  authorMeta?: string | null;
  createdAt: string;
}

function StarRating({
  value,
  onChange,
  size = "sm",
  readonly = false,
}: {
  value: number;
  onChange?: (v: number) => void;
  size?: "sm" | "md";
  readonly?: boolean;
}) {
  const [hover, setHover] = useState(0);
  const sizeClass = size === "md" ? "w-5 h-5" : "w-3.5 h-3.5";

  return (
    <div className={`flex items-center ${readonly ? "gap-0.5" : "-mx-1 gap-0"}`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          disabled={readonly}
          aria-label={`Rate ${star} out of 5`}
          onClick={() => onChange?.(star)}
          onMouseEnter={() => !readonly && setHover(star)}
          onMouseLeave={() => setHover(0)}
          className={`transition-transform duration-150 ${
            readonly ? "cursor-default" : "p-1.5 cursor-pointer hover:scale-110"
          }`}
        >
          <Star
            className={`${sizeClass} transition-colors ${
              star <= (hover || value)
                ? "fill-accent text-accent"
                : "fill-none text-text-muted/60"
            }`}
          />
        </button>
      ))}
    </div>
  );
}

const FACULTY_PAGE_SIZE = 36;

export default function FacultyPage() {
  const ui = useUiConfig();
  const page = usePageOverride("/dashboard/faculty");
  const allowAnonymousReviews = ui.modules.faculty.allowAnonymousReviews;

  const [faculty, setFaculty] = useState<FacultyMember[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const deferredSearch = useDeferredValue(searchQuery);
  const [selectedDept, setSelectedDept] = useState("ALL");
  const [sortBy, setSortBy] = useState<"rating" | "reviews" | "name">("rating");
  const [visibleCount, setVisibleCount] = useState(FACULTY_PAGE_SIZE);
  const [selectedFaculty, setSelectedFaculty] = useState<FacultyMember | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [isLoadingReviews, setIsLoadingReviews] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [flaggingId, setFlaggingId] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState("");
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [failedPhotos, setFailedPhotos] = useState<Set<string>>(() => new Set());
  const [reviewForm, setReviewForm] = useState({
    courseCode: "",
    teachingQuality: 0,
    gradingFairness: 0,
    helpfulness: 0,
    reviewText: "",
  });
  const [showAddFacultyModal, setShowAddFacultyModal] = useState(false);
  const [newFacForm, setNewFacForm] = useState({
    name: "",
    initials: "",
    departmentCode: "CSE",
    designation: "Visiting / Adjunct Faculty",
    courseCode: "",
  });
  const [newFacError, setNewFacError] = useState("");
  const [isAddingFac, setIsAddingFac] = useState(false);
  const pendingPrefillRef = useRef<{ facultyId: string; courseCode: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    getFacultyList()
      .then((res) => {
        if (cancelled) return;
        if (res.data) setFaculty(res.data);
        else if (res.error) setLoadError(res.error);
      })
      .catch(() => {
        if (!cancelled) setLoadError("Failed to load faculty directory. Please refresh.");
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const selectedFacultyId = selectedFaculty?.id ?? null;

  useEffect(() => {
    const prefill =
      selectedFacultyId && pendingPrefillRef.current?.facultyId === selectedFacultyId
        ? pendingPrefillRef.current
        : null;
    pendingPrefillRef.current = null;
    // Reset draft review form whenever switching faculty members (preserving "Add & Review" prefill)
    setShowReviewForm(Boolean(prefill));
    setReviewForm({
      courseCode: prefill?.courseCode ?? "",
      teachingQuality: 0,
      gradingFairness: 0,
      helpfulness: 0,
      reviewText: "",
    });
    if (!selectedFacultyId) {
      setReviews([]);
      return;
    }
    let cancelled = false;
    setReviews([]);
    setIsLoadingReviews(true);
    setReviewError("");
    getFacultyReviews(selectedFacultyId)
      .then((res) => {
        if (cancelled) return;
        if (res.data) {
          setReviews(res.data);
        } else if (res.error) {
          setReviewError(res.error);
        }
      })
      .catch(() => {
        if (!cancelled) setReviewError("Failed to load reviews.");
      })
      .finally(() => {
        if (!cancelled) setIsLoadingReviews(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedFacultyId]);

  const anyModalOpen = Boolean(selectedFacultyId || showAddFacultyModal);

  useEffect(() => {
    if (!anyModalOpen) return;
    const releaseLock = acquireBodyScrollLock();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (showAddFacultyModal) {
          setShowAddFacultyModal(false);
        } else {
          setSelectedFaculty(null);
          setShowReviewForm(false);
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      releaseLock();
    };
  }, [anyModalOpen, showAddFacultyModal]);

  const totalReviewCount = useMemo(
    () => faculty.reduce((acc, f) => acc + f.totalReviews, 0),
    [faculty]
  );

  const filteredFaculty = useMemo(() => {
    const q = deferredSearch.toLowerCase().trim();
    const compactQ = stripCourseSectionSuffix(q).toLowerCase().replace(/[^a-z0-9]/g, "");
    const list = faculty.filter((f) => {
      const matchesSearch =
        !q ||
        f.name.toLowerCase().includes(q) ||
        (f.initials ? f.initials.toLowerCase().includes(q) : false) ||
        (compactQ.length >= 2 &&
          Boolean(
            f.coursesTaught?.some((c) => c.courseCode.toLowerCase().includes(compactQ))
          ));
      const matchesDept =
        selectedDept === "ALL" ||
        f.department
          .split(",")
          .map((d) => d.trim())
          .includes(selectedDept);
      return matchesSearch && matchesDept;
    });

    if (sortBy === "reviews") {
      return [...list].sort(
        (a, b) => b.totalReviews - a.totalReviews || b.overallRating - a.overallRating
      );
    }
    if (sortBy === "name") {
      return [...list].sort((a, b) => a.name.localeCompare(b.name));
    }
    return list;
  }, [faculty, deferredSearch, selectedDept, sortBy]);

  const visibleFaculty = useMemo(
    () => filteredFaculty.slice(0, visibleCount),
    [filteredFaculty, visibleCount]
  );
  const remainingCount = Math.max(0, filteredFaculty.length - visibleFaculty.length);
  const hasFilters = searchQuery.trim() !== "" || selectedDept !== "ALL";

  const getRatingTextClass = (rating: number, totalReviews?: number) => {
    if (totalReviews === 0 || rating <= 0) return "text-text-muted";
    if (rating >= 4.5) return "text-emerald-700 dark:text-emerald-400";
    if (rating >= 3.5) return "text-blue-700 dark:text-blue-400";
    if (rating >= 2.5) return "text-amber-700 dark:text-amber-400";
    return "text-rose-700 dark:text-rose-400";
  };

  const getRatingBarClass = (rating: number, totalReviews?: number) => {
    if (totalReviews === 0 || rating <= 0) return "bg-slate-400 dark:bg-slate-500";
    if (rating >= 4.5) return "bg-emerald-600 dark:bg-emerald-400";
    if (rating >= 3.5) return "bg-blue-600 dark:bg-blue-400";
    if (rating >= 2.5) return "bg-amber-600 dark:bg-amber-400";
    return "bg-rose-600 dark:bg-rose-400";
  };

  const handleSubmitReview = async () => {
    if (page.isReadOnlyForUser) return;
    if (
      reviewForm.teachingQuality === 0 ||
      reviewForm.gradingFairness === 0 ||
      reviewForm.helpfulness === 0
    ) {
      setReviewError("Please rate all categories (Teaching, Grading, and Helpfulness).");
      return;
    }

    if (reviewForm.reviewText.trim().length < 20) {
      setReviewError("Your review must be at least 20 characters long.");
      return;
    }

    if (!selectedFaculty || isSubmitting) return;

    setReviewError("");
    setIsSubmitting(true);
    try {
      const res = await submitReview({
        facultyId: selectedFaculty.id,
        courseCode: reviewForm.courseCode.trim() || undefined,
        teachingQuality: reviewForm.teachingQuality,
        gradingFairness: reviewForm.gradingFairness,
        helpfulness: reviewForm.helpfulness,
        reviewText: reviewForm.reviewText,
        isAnonymous: allowAnonymousReviews,
      });

      if (res.success) {
        toast.success("Review submitted!");
        setShowReviewForm(false);
        setReviewForm({
          courseCode: "",
          teachingQuality: 0,
          gradingFairness: 0,
          helpfulness: 0,
          reviewText: "",
        });
        const [revRes, facRes] = await Promise.all([
          getFacultyReviews(selectedFaculty.id),
          getFacultyList(),
        ]);
        if (revRes.data) {
          setReviews(revRes.data);
        }
        if (facRes.data) {
          setFaculty(facRes.data);
          const updatedMember = facRes.data.find((m) => m.id === selectedFaculty.id);
          if (updatedMember) setSelectedFaculty(updatedMember);
        }
      } else {
        setReviewError(res.error || "Failed to submit review");
      }
    } catch {
      setReviewError("Network error while submitting review. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleFlagReview = async (reviewId: string) => {
    if (page.isReadOnlyForUser || flaggingId === reviewId) return;
    setReviewError("");
    setFlaggingId(reviewId);
    try {
      const res = await flagFacultyReview(reviewId);
      if (res.success) {
        setReviews((prev) =>
          prev.map((r) => (r.id === reviewId ? { ...r, isFlagged: true } : r))
        );
      } else if (res.error) {
        setReviewError(res.error);
      }
    } catch {
      setReviewError("Network error while reporting review. Please try again.");
    } finally {
      setFlaggingId(null);
    }
  };

  const handleAddVisitingFaculty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isAddingFac || page.isReadOnlyForUser) return;
    setNewFacError("");
    if (newFacForm.name.trim().length < 3) {
      setNewFacError("Please enter the faculty's full name (at least 3 characters).");
      return;
    }

    setIsAddingFac(true);
    try {
      const res = await addCustomVisitingFacultyAction({
        name: newFacForm.name.trim(),
        initials: newFacForm.initials.trim() || undefined,
        departmentCode: newFacForm.departmentCode,
        designation: newFacForm.designation.trim() || "Visiting / Adjunct Faculty",
        courseCode: newFacForm.courseCode.trim() || undefined,
      });
      if (!res.ok) {
        setNewFacError(res.error);
        return;
      }

      toast.success(
        res.alreadyExisted
          ? `Found existing faculty: ${res.faculty.name}`
          : `Added ${res.faculty.name} to SEU Faculty Reviews!`
      );
      const addedCourseCode = normalizeDisplayCourseCode(newFacForm.courseCode).toUpperCase();
      setShowAddFacultyModal(false);
      setNewFacForm({
        name: "",
        initials: "",
        departmentCode: "CSE",
        designation: "Visiting / Adjunct Faculty",
        courseCode: "",
      });

      const refreshed = await getFacultyList();
      if (refreshed.data) {
        setFaculty(refreshed.data);
        const found = refreshed.data.find((f) => f.id === res.faculty.id);
        if (found) {
          if (found.id === selectedFaculty?.id) {
            setReviewForm({
              courseCode: addedCourseCode,
              teachingQuality: 0,
              gradingFairness: 0,
              helpfulness: 0,
              reviewText: "",
            });
            setShowReviewForm(true);
          } else {
            pendingPrefillRef.current = {
              facultyId: found.id,
              courseCode: addedCourseCode,
            };
            setSelectedFaculty(found);
          }
        }
      }
    } catch {
      setNewFacError("Network error while adding faculty.");
    } finally {
      setIsAddingFac(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      <StudioPageHeader
        routePath="/dashboard/faculty"
        icon={<Star className="w-5 h-5" />}
        iconAccent="from-amber-400 to-yellow-500"
        title="Faculty Reviews"
        subtitle="Student ratings, grading insights, and teaching style reviews across SEU"
        extraNotice={ui.modules.faculty.reviewGuideline}
        statusPill={
          !isLoading ? (
            <span className="studio-pill font-mono tabular-nums">
              {faculty.length} faculty · {totalReviewCount} reviews
            </span>
          ) : null
        }
        actions={
          <button
            type="button"
            disabled={page.isReadOnlyForUser}
            onClick={() => {
              setNewFacError("");
              setShowAddFacultyModal(true);
            }}
            title={
              page.isReadOnlyForUser
                ? "Faculty Reviews is currently read-only"
                : "Add a visiting or missing faculty member"
            }
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-semibold hover:brightness-105 transition-colors disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shadow-sm"
          >
            {page.isReadOnlyForUser ? (
              <Lock className="w-3.5 h-3.5" />
            ) : (
              <UserPlus className="w-3.5 h-3.5" />
            )}
            Add Visiting / Missing Faculty
          </button>
        }
      />

      {loadError && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-danger/10 border border-danger/25 text-danger text-sm"
        >
          {loadError}
        </div>
      )}

      {/* Search, Department & Sort Toolbar */}
      <StudioToolbar>
        <div className="relative flex-1 min-w-0">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setVisibleCount(FACULTY_PAGE_SIZE);
            }}
            placeholder="Search by faculty name, initials, or course code (e.g. CSE443)..."
            className="studio-input w-full pl-10 pr-4 py-2.5 text-base sm:text-sm"
          />
        </div>
        <div className="grid grid-cols-2 sm:flex gap-2">
          <select
            aria-label="Filter by department"
            value={selectedDept}
            onChange={(e) => {
              setSelectedDept(e.target.value);
              setVisibleCount(FACULTY_PAGE_SIZE);
            }}
            className="studio-input min-w-0 px-3 py-2.5 text-base sm:text-sm"
          >
            <option value="ALL">All Departments</option>
            {SEU_DEPARTMENTS.map((d) => (
              <option key={d.code} value={d.code}>
                {d.code}
              </option>
            ))}
          </select>
          <select
            aria-label="Sort faculty"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as "rating" | "reviews" | "name")}
            className="studio-input min-w-0 px-3 py-2.5 text-base sm:text-sm"
          >
            <option value="rating">Highest Rated</option>
            <option value="reviews">Most Reviewed</option>
            <option value="name">Name (A–Z)</option>
          </select>
        </div>
      </StudioToolbar>

      {isLoading ? (
        <div
          className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 animate-pulse"
          aria-busy="true"
          aria-label="Loading faculty directory"
        >
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="studio-card p-4 sm:p-5 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-bg-card-hover flex-shrink-0" />
                <div className="flex-1 min-w-0 space-y-2">
                  <div className="h-4 w-3/4 rounded bg-bg-card-hover" />
                  <div className="h-3 w-1/2 rounded bg-bg-card-hover/70" />
                  <div className="h-4 w-12 rounded-full bg-bg-card-hover/60" />
                </div>
              </div>
              <div className="flex items-center justify-between">
                <div className="h-7 w-28 rounded-xl bg-bg-card-hover" />
                <div className="h-3.5 w-16 rounded bg-bg-card-hover/70" />
              </div>
              <div className="space-y-2">
                {Array.from({ length: 3 }).map((__, barIdx) => (
                  <div key={barIdx} className="flex items-center gap-2">
                    <div className="h-3 w-16 rounded bg-bg-card-hover/70" />
                    <div className="flex-1 h-1.5 rounded-full bg-bg-card-hover/60" />
                    <div className="h-3 w-6 rounded bg-bg-card-hover/70" />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : filteredFaculty.length === 0 ? (
        <StudioEmptyState
          icon={<User className="w-6 h-6" />}
          iconAccent="from-amber-400 to-yellow-500"
          title="No faculty members found"
          description={
            hasFilters
              ? "No faculty matched your search query or department filter. Try broadening your search or adding a visiting teacher."
              : "No faculty records are available right now."
          }
          action={
            hasFilters ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setSelectedDept("ALL");
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-primary transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Search
              </button>
            ) : null
          }
        />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-muted px-0.5">
            <span>
              Showing{" "}
              <strong className="text-text-primary font-mono tabular-nums">
                {visibleFaculty.length}
              </strong>{" "}
              of{" "}
              <strong className="text-text-primary font-mono tabular-nums">
                {filteredFaculty.length}
              </strong>{" "}
              faculty members
            </span>
            <div className="flex items-center gap-2">
              <span className="studio-pill">
                {allowAnonymousReviews ? (
                  <>
                    <EyeOff className="w-3 h-3 text-accent" />
                    Anonymous reviews
                  </>
                ) : (
                  <>
                    <Eye className="w-3 h-3 text-accent" />
                    Verified student reviews
                  </>
                )}
              </span>
              {selectedDept !== "ALL" && (
                <span className="px-2.5 py-0.5 rounded-full bg-accent/15 border border-accent/30 text-accent font-semibold text-[11px]">
                  {selectedDept}
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {visibleFaculty.map((member) => {
              const ratingTextClass = getRatingTextClass(
                member.overallRating,
                member.totalReviews
              );
              return (
                <div
                  key={member.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    setReviewError("");
                    setSelectedFaculty(member);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setReviewError("");
                      setSelectedFaculty(member);
                    }
                  }}
                  className="studio-card studio-card-interactive p-4 sm:p-5 cursor-pointer group min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent [content-visibility:auto] [contain-intrinsic-size:220px]"
                >
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-primary-light to-primary flex items-center justify-center text-white font-bold flex-shrink-0 overflow-hidden shadow-sm ring-1 ring-border/70">
                      {member.photoUrl && !failedPhotos.has(member.id) ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={member.photoUrl}
                          alt={member.name}
                          width={48}
                          height={48}
                          loading="lazy"
                          decoding="async"
                          onError={() =>
                            setFailedPhotos((prev) => new Set(prev).add(member.id))
                          }
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-sm font-bold tracking-wider">
                          {member.initials ||
                            member.name
                              .split(" ")
                              .map((n) => n[0])
                              .slice(0, 2)
                              .join("")}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-bold text-sm text-text-primary group-hover:text-accent transition-colors truncate">
                        {member.name}
                      </h3>
                      <p className="text-xs text-text-muted truncate">
                        {member.designation}
                        {member.initials && (
                          <span className="text-accent font-mono font-semibold ml-1">
                            ({member.initials})
                          </span>
                        )}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        {member.department && (
                          <span className="inline-block px-2 py-0.5 rounded-full bg-primary/15 text-primary-light dark:text-sky-300 text-[10px] font-semibold">
                            {member.department}
                          </span>
                        )}
                        {member.room && (
                          <span className="inline-block px-2 py-0.5 rounded-full bg-bg-sidebar/80 border border-border/80 text-text-muted text-[10px] font-mono truncate max-w-[140px]">
                            Room {member.room}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Crisp Rating Badge Strip */}
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-bg-sidebar/55 border border-border/70 mb-3.5">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-xl font-extrabold font-mono tabular-nums leading-none ${ratingTextClass}`}
                      >
                        {member.totalReviews > 0 ? member.overallRating.toFixed(1) : "—"}
                      </span>
                      <StarRating value={Math.round(member.overallRating)} readonly />
                    </div>
                    <span className="text-[11px] font-mono tabular-nums text-text-muted whitespace-nowrap">
                      {member.totalReviews} {member.totalReviews === 1 ? "review" : "reviews"}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {[
                      { label: "Teaching", value: member.avgTeachingQuality, icon: BookOpen },
                      { label: "Grading", value: member.avgGradingFairness, icon: Award },
                      { label: "Helpful", value: member.avgHelpfulness, icon: Heart },
                    ].map((item) => (
                      <div key={item.label} className="flex items-center gap-2">
                        <item.icon className="w-3 h-3 text-text-muted flex-shrink-0" />
                        <span className="text-[11px] text-text-muted w-14 flex-shrink-0">
                          {item.label}
                        </span>
                        <div className="flex-1 h-1.5 rounded-full bg-bg-sidebar overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-colors duration-200 ${getRatingBarClass(item.value, member.totalReviews)}`}
                            style={{
                              width: `${(item.value / 5) * 100}%`,
                            }}
                          />
                        </div>
                        <span className="text-[11px] font-mono tabular-nums text-text-secondary w-6 text-right flex-shrink-0">
                          {item.value.toFixed(1)}
                        </span>
                      </div>
                    ))}
                  </div>

                  {member.coursesTaught && member.coursesTaught.length > 0 && (
                    <div className="mt-3.5 pt-2.5 border-t border-border/70 flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-semibold text-text-muted uppercase tracking-wider">
                        Courses:
                      </span>
                      {member.coursesTaught.slice(0, 4).map((c) => (
                        <span
                          key={c.courseCode}
                          className="px-1.5 py-0.5 rounded-md bg-accent/12 border border-accent/25 text-accent text-[10px] font-mono font-semibold"
                        >
                          {c.courseCode}
                        </span>
                      ))}
                      {member.coursesTaught.length > 4 && (
                        <span className="text-[10px] text-text-muted font-mono tabular-nums">
                          +{member.coursesTaught.length - 4}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {remainingCount > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + FACULTY_PAGE_SIZE)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-bg-card border border-border hover:border-border-hover text-xs sm:text-sm font-semibold text-text-primary transition-colors"
              >
                <ChevronDown className="w-4 h-4" />
                Show More Faculty (
                <span className="font-mono tabular-nums">{remainingCount}</span> remaining)
              </button>
              {remainingCount > FACULTY_PAGE_SIZE && (
                <button
                  type="button"
                  onClick={() => setVisibleCount(filteredFaculty.length)}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold text-text-muted hover:text-text-primary transition-colors"
                >
                  Show All (<span className="font-mono tabular-nums">{filteredFaculty.length}</span>)
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Faculty Detail & Reviews Modal */}
      <AnimatePresence>
        {selectedFaculty && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm modal-safe"
            onClick={() => {
              setSelectedFaculty(null);
              setShowReviewForm(false);
            }}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={`Reviews for ${selectedFaculty.name}`}
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={(e) => e.stopPropagation()}
              className="modal-surface w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden"
            >
              <div className="flex items-start justify-between gap-3 px-4 sm:px-6 py-4 border-b border-border/80 bg-bg-sidebar/40 flex-shrink-0">
                <h2 className="text-base sm:text-lg font-bold text-text-primary break-words min-w-0">
                  {selectedFaculty.name}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFaculty(null);
                    setShowReviewForm(false);
                  }}
                  aria-label="Close faculty modal"
                  className="p-2 -mr-1 -mt-1 rounded-xl hover:bg-bg-card-hover text-text-muted hover:text-text-primary flex-shrink-0 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6">
                <div className="flex items-center gap-3.5 sm:gap-4 mb-5">
                  <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-br from-primary-light to-primary flex items-center justify-center text-white text-lg sm:text-xl font-bold overflow-hidden flex-shrink-0 shadow-sm ring-1 ring-border">
                    {selectedFaculty.photoUrl && !failedPhotos.has(selectedFaculty.id) ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={selectedFaculty.photoUrl}
                        alt={selectedFaculty.name}
                        width={64}
                        height={64}
                        decoding="async"
                        onError={() =>
                          setFailedPhotos((prev) => new Set(prev).add(selectedFaculty.id))
                        }
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="tracking-wider">
                        {selectedFaculty.initials ||
                          selectedFaculty.name
                            .split(" ")
                            .map((n) => n[0])
                            .slice(0, 2)
                            .join("")}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs sm:text-sm text-text-muted break-words">
                      {selectedFaculty.designation}
                      {selectedFaculty.initials && (
                        <span className="text-accent font-mono font-semibold ml-1">
                          ({selectedFaculty.initials})
                        </span>
                      )}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1">
                      {selectedFaculty.department && (
                        <span className="inline-block px-2.5 py-0.5 rounded-full bg-primary/15 text-primary-light dark:text-sky-300 text-xs font-semibold">
                          {selectedFaculty.department}
                        </span>
                      )}
                      {selectedFaculty.room && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-bg-sidebar border border-border/80 text-text-muted text-[11px] font-mono">
                          <MapPin className="w-3 h-3 flex-shrink-0 text-accent" />
                          Room {selectedFaculty.room}
                        </span>
                      )}
                    </div>
                    {selectedFaculty.email && (
                      <a
                        href={`mailto:${selectedFaculty.email}`}
                        className="inline-flex items-center gap-1 text-[11px] text-accent hover:underline mt-1 break-all"
                      >
                        <Mail className="w-3 h-3 flex-shrink-0" />
                        {selectedFaculty.email}
                      </a>
                    )}
                    <div className="flex flex-wrap items-center gap-2 mt-1.5">
                      <span
                        className={`text-lg sm:text-xl font-extrabold font-mono tabular-nums ${getRatingTextClass(
                          selectedFaculty.overallRating,
                          selectedFaculty.totalReviews
                        )}`}
                      >
                        {selectedFaculty.totalReviews > 0
                          ? selectedFaculty.overallRating.toFixed(1)
                          : "—"}
                      </span>
                      <StarRating
                        value={Math.round(selectedFaculty.overallRating)}
                        readonly
                        size="md"
                      />
                      <span className="text-xs font-mono tabular-nums text-text-muted">
                        ({selectedFaculty.totalReviews})
                      </span>
                    </div>
                  </div>
                </div>

                {selectedFaculty.coursesTaught && selectedFaculty.coursesTaught.length > 0 && (
                  <div className="mb-4 p-3.5 rounded-xl bg-bg-sidebar/55 border border-border/80 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-text-secondary flex items-center gap-1.5">
                        <BookOpen className="w-3.5 h-3.5 text-accent" />
                        Courses Taught (
                        <span className="font-mono tabular-nums">
                          {selectedFaculty.coursesTaught.length}
                        </span>
                        )
                      </span>
                      {!page.isReadOnlyForUser && (
                        <span className="text-[10px] text-text-muted">
                          Click a course to review
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedFaculty.coursesTaught.map((c) => (
                        <button
                          key={c.courseCode}
                          type="button"
                          disabled={page.isReadOnlyForUser}
                          onClick={() => {
                            if (page.isReadOnlyForUser) return;
                            setReviewError("");
                            setReviewForm((prev) => ({ ...prev, courseCode: c.courseCode }));
                            setShowReviewForm(true);
                          }}
                          title={`Reported ${c.reportCount} time${c.reportCount === 1 ? "" : "s"}`}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-accent/12 border border-accent/30 hover:bg-accent/20 text-accent text-[11px] font-mono font-semibold transition-colors disabled:opacity-60 disabled:cursor-default"
                        >
                          {c.courseCode}
                          {c.reportCount > 1 && (
                            <span className="text-[10px] opacity-75">· {c.reportCount}x</span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {reviewError && (
                  <div
                    role="alert"
                    className="mb-4 p-3 rounded-xl bg-danger/10 border border-danger/25 text-danger text-xs font-medium"
                  >
                    {reviewError}
                  </div>
                )}

                {page.isReadOnlyForUser ? (
                  <div className="mb-5 p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-700 dark:text-amber-300 text-xs flex items-center gap-2">
                    <Lock className="w-3.5 h-3.5 flex-shrink-0" />
                    <span>Review submissions are paused while Faculty Reviews is read-only.</span>
                  </div>
                ) : (
                  !showReviewForm && (
                    <button
                      type="button"
                      onClick={() => {
                        setReviewError("");
                        setShowReviewForm(true);
                      }}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-sm font-semibold hover:brightness-105 transition-colors mb-5 shadow-sm"
                    >
                      <Star className="w-4 h-4" />
                      Write a Review
                    </button>
                  )
                )}

                <AnimatePresence>
                  {showReviewForm && !page.isReadOnlyForUser && (
                    <motion.div
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.16 }}
                      className="mb-5"
                    >
                      <div className="p-4 rounded-xl border border-accent/30 bg-bg-sidebar/60 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-sm font-bold text-text-primary">Your Review</h3>
                          <span className="studio-pill">
                            {allowAnonymousReviews ? (
                              <>
                                <EyeOff className="w-3 h-3 text-accent" />
                                Anonymous
                              </>
                            ) : (
                              <>
                                <Eye className="w-3 h-3 text-accent" />
                                Verified Identity
                              </>
                            )}
                          </span>
                        </div>

                        {!allowAnonymousReviews && (
                          <p className="text-[11px] text-text-muted leading-snug">
                            Anonymous faculty reviews are currently disabled by Campus Admin — your student name will appear alongside this review.
                          </p>
                        )}

                        {[
                          { key: "teachingQuality", label: "Teaching Quality" },
                          { key: "gradingFairness", label: "Grading Fairness" },
                          { key: "helpfulness", label: "Helpfulness" },
                        ].map((criterion) => (
                          <div
                            key={criterion.key}
                            className="flex flex-wrap items-center justify-between gap-2"
                          >
                            <span className="text-xs sm:text-sm font-medium text-text-secondary">
                              {criterion.label}
                            </span>
                            <StarRating
                              value={
                                reviewForm[
                                  criterion.key as keyof typeof reviewForm
                                ] as number
                              }
                              onChange={(v) =>
                                setReviewForm({
                                  ...reviewForm,
                                  [criterion.key]: v,
                                })
                              }
                              size="md"
                            />
                          </div>
                        ))}

                        <input
                          type="text"
                          value={reviewForm.courseCode}
                          onChange={(e) =>
                            setReviewForm({
                              ...reviewForm,
                              courseCode: e.target.value.toUpperCase().slice(0, 16),
                            })
                          }
                          placeholder="Course Code taken (optional, e.g. CSE2101)"
                          className="studio-input w-full px-3.5 py-2.5 text-base sm:text-xs font-mono"
                        />

                        <div className="space-y-1">
                          <textarea
                            value={reviewForm.reviewText}
                            onChange={(e) =>
                              setReviewForm({
                                ...reviewForm,
                                reviewText: e.target.value,
                              })
                            }
                            maxLength={2000}
                            placeholder="Write your constructive review (min. 20 characters)..."
                            rows={3}
                            className="studio-input w-full px-3.5 py-2.5 text-base sm:text-sm resize-none leading-relaxed"
                          />
                          <p
                            className={`text-[11px] text-right font-mono tabular-nums ${
                              reviewForm.reviewText.trim().length >= 20
                                ? "text-success"
                                : "text-text-muted"
                            }`}
                          >
                            {reviewForm.reviewText.trim().length} / 20 min chars
                          </p>
                        </div>

                        <div className="flex gap-2.5">
                          <button
                            type="button"
                            onClick={() => setShowReviewForm(false)}
                            className="flex-1 px-3 sm:px-4 py-2.5 rounded-xl bg-bg-card border border-border hover:border-border-hover text-xs sm:text-sm font-semibold text-text-secondary hover:text-text-primary transition-colors whitespace-nowrap"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={handleSubmitReview}
                            className="flex-1 inline-flex items-center justify-center gap-2 px-3 sm:px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs sm:text-sm font-semibold hover:brightness-105 transition-colors disabled:opacity-50 whitespace-nowrap"
                          >
                            <Send className="w-3.5 h-3.5" />
                            {isSubmitting ? "Submitting..." : "Submit Review"}
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-text-muted">
                    Student Reviews (
                    <span className="font-mono tabular-nums">{selectedFaculty.totalReviews}</span>)
                  </h3>
                  {isLoadingReviews ? (
                    <div className="space-y-3 animate-pulse" aria-busy="true">
                      {Array.from({ length: 2 }).map((_, idx) => (
                        <div
                          key={idx}
                          className="p-4 rounded-xl bg-bg-sidebar/50 border border-border/80 space-y-2.5"
                        >
                          <div className="flex items-center justify-between">
                            <div className="h-4 w-28 rounded bg-bg-card-hover" />
                            <div className="h-3 w-14 rounded bg-bg-card-hover/70" />
                          </div>
                          <div className="h-3.5 w-full rounded bg-bg-card-hover/80" />
                          <div className="h-3.5 w-4/5 rounded bg-bg-card-hover/60" />
                        </div>
                      ))}
                    </div>
                  ) : reviews.length === 0 ? (
                    <div className="p-6 rounded-xl bg-bg-sidebar/40 border border-border/80 text-center">
                      <p className="text-sm font-medium text-text-secondary">
                        No reviews yet. Be the first!
                      </p>
                    </div>
                  ) : (
                    reviews.map((review) => (
                      <div
                        key={review.id}
                        className="p-4 rounded-xl bg-bg-sidebar/45 border border-border/80 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2 min-w-0">
                            <StarRating
                              value={Math.round(
                                (review.teachingQuality +
                                  review.gradingFairness +
                                  review.helpfulness) /
                                  3
                              )}
                              readonly
                            />
                            {review.courseCode && (
                              <span className="px-2 py-0.5 rounded-md bg-accent/12 border border-accent/25 text-accent font-mono font-semibold text-[10px]">
                                Took {review.courseCode}
                              </span>
                            )}
                            <span className="text-[11px] font-mono tabular-nums text-text-muted truncate">
                              {review.createdAt}
                            </span>
                          </div>
                          <button
                            type="button"
                            disabled={
                              page.isReadOnlyForUser ||
                              review.isFlagged ||
                              flaggingId === review.id
                            }
                            onClick={() => handleFlagReview(review.id)}
                            title={
                              page.isReadOnlyForUser
                                ? "Faculty Reviews is currently read-only"
                                : "Report inappropriate review"
                            }
                            className="text-xs text-text-muted hover:text-danger disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center gap-1 transition-colors flex-shrink-0 whitespace-nowrap"
                          >
                            <Flag className="w-3 h-3" />
                            <span>
                              {review.isFlagged
                                ? "Reported"
                                : flaggingId === review.id
                                  ? "Reporting..."
                                  : "Report"}
                            </span>
                          </button>
                        </div>

                        {review.authorName && (
                          <div className="text-[11px] text-text-muted flex items-center gap-1.5">
                            <span className="font-semibold text-text-primary">
                              {review.authorName}
                            </span>
                            {review.authorMeta && <span>· {review.authorMeta}</span>}
                          </div>
                        )}

                        <p className="text-sm text-text-secondary leading-relaxed break-words">
                          {review.reviewText}
                        </p>

                        <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-[11px] font-mono tabular-nums text-text-muted">
                          <span>Teaching {review.teachingQuality}/5</span>
                          <span>Grading {review.gradingFairness}/5</span>
                          <span>Helpful {review.helpfulness}/5</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Add Visiting / Missing Faculty Modal */}
      <AnimatePresence>
        {showAddFacultyModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-[65] bg-black/60 backdrop-blur-sm flex items-center justify-center modal-safe"
            onClick={() => setShowAddFacultyModal(false)}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Add Visiting or Missing Faculty"
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={(e) => e.stopPropagation()}
              className="modal-surface w-full max-w-md max-h-[90dvh] flex flex-col overflow-hidden"
            >
              <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-border/80 bg-bg-sidebar/40 flex-shrink-0">
                <div>
                  <h2 className="text-base font-bold text-text-primary flex items-center gap-2">
                    <UserPlus className="w-4 h-4 text-accent" />
                    Add Visiting / Missing Faculty
                  </h2>
                  <p className="text-xs text-text-muted mt-0.5">
                    Teacher not on seu.edu.bd yet? Add them to review and link to their course.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddFacultyModal(false)}
                  aria-label="Close modal"
                  className="p-1.5 rounded-xl text-text-muted hover:text-text-primary hover:bg-bg-card-hover transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form
                onSubmit={handleAddVisitingFaculty}
                className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-3.5"
              >
                {newFacError && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-danger/10 border border-danger/25 text-danger text-xs font-medium"
                  >
                    {newFacError}
                  </div>
                )}

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-text-secondary">
                    Full Name <span className="text-danger">*</span>
                  </span>
                  <input
                    type="text"
                    required
                    value={newFacForm.name}
                    onChange={(e) => setNewFacForm({ ...newFacForm, name: e.target.value })}
                    placeholder="e.g. Dr. Md. Rahman"
                    className="studio-input w-full px-3.5 py-2.5 text-base sm:text-sm"
                  />
                </label>

                <div className="grid grid-cols-2 gap-3">
                  <label className="block space-y-1.5">
                    <span className="text-xs font-semibold text-text-secondary">
                      Initials (Optional)
                    </span>
                    <input
                      type="text"
                      value={newFacForm.initials}
                      onChange={(e) =>
                        setNewFacForm({
                          ...newFacForm,
                          initials: e.target.value.toUpperCase().slice(0, 8),
                        })
                      }
                      placeholder="e.g. MR"
                      className="studio-input w-full px-3.5 py-2.5 text-base sm:text-sm font-mono"
                    />
                  </label>

                  <label className="block space-y-1.5">
                    <span className="text-xs font-semibold text-text-secondary">Department</span>
                    <select
                      value={newFacForm.departmentCode}
                      onChange={(e) =>
                        setNewFacForm({ ...newFacForm, departmentCode: e.target.value })
                      }
                      className="studio-input w-full px-3.5 py-2.5 text-base sm:text-sm"
                    >
                      {SEU_DEPARTMENTS.map((d) => (
                        <option key={d.code} value={d.code}>
                          {d.code}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-text-secondary">Designation</span>
                  <input
                    type="text"
                    value={newFacForm.designation}
                    onChange={(e) => setNewFacForm({ ...newFacForm, designation: e.target.value })}
                    placeholder="Visiting / Adjunct Faculty"
                    className="studio-input w-full px-3.5 py-2.5 text-base sm:text-sm"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-text-secondary">
                    Course Code They Teach (Optional)
                  </span>
                  <input
                    type="text"
                    value={newFacForm.courseCode}
                    onChange={(e) =>
                      setNewFacForm({
                        ...newFacForm,
                        courseCode: e.target.value.toUpperCase().slice(0, 16),
                      })
                    }
                    placeholder="e.g. CSE2101"
                    className="studio-input w-full px-3.5 py-2.5 text-base sm:text-sm font-mono"
                  />
                </label>

                <div className="flex justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAddFacultyModal(false)}
                    className="px-4 py-2.5 rounded-xl bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isAddingFac || page.isReadOnlyForUser}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-semibold hover:brightness-105 transition-colors disabled:opacity-50"
                  >
                    {isAddingFac ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <UserPlus className="w-3.5 h-3.5" />
                    )}
                    {isAddingFac ? "Adding..." : "Add & Review"}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
