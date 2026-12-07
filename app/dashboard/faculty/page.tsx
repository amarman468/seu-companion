"use client";

import { useState, useEffect } from "react";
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
} from "lucide-react";
import { SEU_DEPARTMENTS } from "@/lib/constants";
import { getFacultyList, getFacultyReviews, submitReview, flagFacultyReview } from "./actions";

interface FacultyMember {
  id: string;
  name: string;
  designation: string;
  initials?: string | null;
  department: string;
  photoUrl?: string | null;
  avgTeachingQuality: number;
  avgGradingFairness: number;
  avgHelpfulness: number;
  overallRating: number;
  totalReviews: number;
}

interface Review {
  id: string;
  teachingQuality: number;
  gradingFairness: number;
  helpfulness: number;
  reviewText: string;
  isFlagged?: boolean;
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
  const sizeClass = size === "md" ? "w-5 h-5" : "w-4 h-4";

  return (
    <div className={`flex ${readonly ? "gap-0.5" : "-mx-1 gap-0"}`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          disabled={readonly}
          aria-label={`Rate ${star} out of 5`}
          onClick={() => onChange?.(star)}
          onMouseEnter={() => !readonly && setHover(star)}
          onMouseLeave={() => setHover(0)}
          className={`transition-transform ${
            readonly ? "cursor-default" : "p-1.5 cursor-pointer hover:scale-110"
          }`}
        >
          <Star
            className={`${sizeClass} transition-colors ${
              star <= (hover || value)
                ? "fill-accent text-accent"
                : "fill-none text-text-muted"
            }`}
          />
        </button>
      ))}
    </div>
  );
}

export default function FacultyPage() {
  const [faculty, setFaculty] = useState<FacultyMember[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDept, setSelectedDept] = useState("ALL");
  const [selectedFaculty, setSelectedFaculty] = useState<FacultyMember | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [isLoadingReviews, setIsLoadingReviews] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [flaggingId, setFlaggingId] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState("");
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [failedPhotos, setFailedPhotos] = useState<Set<string>>(() => new Set());
  const [reviewForm, setReviewForm] = useState({
    teachingQuality: 0,
    gradingFairness: 0,
    helpfulness: 0,
    reviewText: "",
  });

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
    if (!selectedFacultyId) return;
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect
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

  useEffect(() => {
    if (!selectedFacultyId) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedFaculty(null);
        setShowReviewForm(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedFacultyId]);

  const filteredFaculty = faculty.filter((f) => {
    const q = searchQuery.toLowerCase().trim();
    const matchesSearch =
      !q ||
      f.name.toLowerCase().includes(q) ||
      (f.initials ? f.initials.toLowerCase().includes(q) : false);
    const matchesDept =
      selectedDept === "ALL" ||
      f.department
        .split(",")
        .map((d) => d.trim())
        .includes(selectedDept);
    return matchesSearch && matchesDept;
  });

  const getRatingColor = (rating: number, totalReviews?: number) => {
    if (totalReviews === 0 || rating <= 0) return "#64748b";
    if (rating >= 4.5) return "#22c55e";
    if (rating >= 3.5) return "#3b82f6";
    if (rating >= 2.5) return "#f59e0b";
    return "#ef4444";
  };

  const handleSubmitReview = async () => {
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
        teachingQuality: reviewForm.teachingQuality,
        gradingFairness: reviewForm.gradingFairness,
        helpfulness: reviewForm.helpfulness,
        reviewText: reviewForm.reviewText,
      });

      if (res.success) {
        setShowReviewForm(false);
        setReviewForm({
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
    if (flaggingId === reviewId) return;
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

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Faculty Reviews</h1>
        <p className="text-text-secondary text-sm mt-1">
          Anonymous ratings and reviews for SEU teachers
        </p>
      </div>

      {loadError && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-danger/10 border border-danger/20 text-danger text-sm"
        >
          {loadError}
        </div>
      )}

      {/* Search & Department Filter */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 min-w-0">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search faculty by name or initials..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-primary-light transition-all"
          />
        </div>
        <select
          value={selectedDept}
          onChange={(e) => setSelectedDept(e.target.value)}
          className="min-w-0 px-4 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary focus:outline-none focus:border-primary-light transition-all"
        >
          <option value="ALL">All Departments</option>
          {SEU_DEPARTMENTS.map((d) => (
            <option key={d.code} value={d.code}>
              {d.code}
            </option>
          ))}
        </select>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center p-12">
          <div className="w-8 h-8 border-4 border-accent border-t-transparent rounded-full animate-spin mx-auto" />
        </div>
      ) : filteredFaculty.length === 0 ? (
        <div className="glass-card p-8 text-center">
          <User className="w-10 h-10 text-text-muted mx-auto mb-2" />
          <p className="text-text-secondary text-sm">No faculty found</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredFaculty.map((member, i) => (
            <motion.div
              key={member.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(i * 0.015, 0.3) }}
              onClick={() => {
                setReviewError("");
                setSelectedFaculty(member);
              }}
              className="glass-card p-4 sm:p-5 cursor-pointer group min-w-0"
            >
              <div className="flex items-center gap-3 mb-4">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-primary-light to-primary flex items-center justify-center text-white font-bold flex-shrink-0 overflow-hidden shadow-sm">
                  {member.photoUrl && !failedPhotos.has(member.id) ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={member.photoUrl}
                      alt={member.name}
                      loading="lazy"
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
                <div className="min-w-0">
                  <h3 className="font-semibold text-sm truncate">{member.name}</h3>
                  <p className="text-xs text-text-muted truncate">
                    {member.designation}
                    {member.initials && (
                      <span className="text-primary-light font-medium ml-1">
                        ({member.initials})
                      </span>
                    )}
                  </p>
                  {member.department && (
                    <span className="inline-block px-2 py-0.5 rounded-md bg-primary/15 text-primary-light text-[10px] font-medium mt-0.5">
                      {member.department}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 mb-3">
                <div className="flex items-center gap-2">
                  <span
                    className="text-2xl font-bold"
                    style={{ color: getRatingColor(member.overallRating, member.totalReviews) }}
                  >
                    {member.overallRating.toFixed(1)}
                  </span>
                  <StarRating value={Math.round(member.overallRating)} readonly />
                </div>
                <span className="text-xs text-text-muted whitespace-nowrap">
                  {member.totalReviews} reviews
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
                    <span className="text-[11px] text-text-muted w-14 flex-shrink-0">{item.label}</span>
                    <div className="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-bg-dark overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${(item.value / 5) * 100}%`,
                          backgroundColor: getRatingColor(item.value, member.totalReviews),
                        }}
                      />
                    </div>
                    <span className="text-[11px] text-text-secondary w-6 text-right flex-shrink-0 tabular-nums">
                      {item.value.toFixed(1)}
                    </span>
                  </div>
                ))}
              </div>
            </motion.div>
          ))}
        </div>
      )}

      <AnimatePresence>
        {selectedFaculty && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-3 sm:p-4 pt-safe pb-safe"
            onClick={() => {
              setSelectedFaculty(null);
              setShowReviewForm(false);
            }}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={`Reviews for ${selectedFaculty.name}`}
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="glass-card w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden"
            >
              <div className="flex items-start justify-between gap-3 px-4 sm:px-6 pt-4 sm:pt-6 pb-3 border-b border-border/60 flex-shrink-0">
                <h2 className="text-base sm:text-lg font-bold break-words min-w-0">
                  {selectedFaculty.name}
                </h2>
                <button
                  onClick={() => {
                    setSelectedFaculty(null);
                    setShowReviewForm(false);
                  }}
                  aria-label="Close faculty modal"
                  className="p-2 -mr-1 -mt-1 rounded-lg hover:bg-bg-card-hover text-text-muted flex-shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6">

              <div className="flex items-center gap-3.5 sm:gap-4 mb-5">
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-br from-primary-light to-primary flex items-center justify-center text-white text-lg sm:text-xl font-bold overflow-hidden flex-shrink-0 shadow-md">
                  {selectedFaculty.photoUrl && !failedPhotos.has(selectedFaculty.id) ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={selectedFaculty.photoUrl}
                      alt={selectedFaculty.name}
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
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm text-text-muted break-words">
                    {selectedFaculty.designation}
                    {selectedFaculty.initials && (
                      <span className="text-primary-light font-medium ml-1">
                        ({selectedFaculty.initials})
                      </span>
                    )}
                  </p>
                  {selectedFaculty.department && (
                    <span className="inline-block px-2.5 py-0.5 rounded-lg bg-primary/15 text-primary-light text-xs font-medium mt-1">
                      {selectedFaculty.department}
                    </span>
                  )}
                  <div className="flex flex-wrap items-center gap-2 mt-1">
                    <span
                      className="text-lg sm:text-xl font-bold"
                      style={{
                        color: getRatingColor(
                          selectedFaculty.overallRating,
                          selectedFaculty.totalReviews
                        ),
                      }}
                    >
                      {selectedFaculty.overallRating.toFixed(1)}
                    </span>
                    <StarRating
                      value={Math.round(selectedFaculty.overallRating)}
                      readonly
                      size="md"
                    />
                    <span className="text-xs text-text-muted">
                      ({selectedFaculty.totalReviews})
                    </span>
                  </div>
                </div>
              </div>

              {reviewError && (
                <div
                  role="alert"
                  className="mb-4 p-3 rounded-xl bg-danger/10 border border-danger/20 text-danger text-xs"
                >
                  {reviewError}
                </div>
              )}

              {!showReviewForm && (
                <button
                  onClick={() => {
                    setReviewError("");
                    setShowReviewForm(true);
                  }}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-sm font-semibold hover:shadow-lg hover:shadow-amber-500/25 transition-all mb-5"
                >
                  <Star className="w-4 h-4" />
                  Write a Review
                </button>
              )}

              <AnimatePresence>
                {showReviewForm && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden mb-5"
                  >
                    <div className="p-3 sm:p-4 rounded-xl border border-accent/20 bg-accent/5 space-y-4">
                      <h3 className="text-sm font-semibold text-accent">
                        Your Review (Anonymous)
                      </h3>

                      {[
                        { key: "teachingQuality", label: "Teaching Quality" },
                        { key: "gradingFairness", label: "Grading Fairness" },
                        { key: "helpfulness", label: "Helpfulness" },
                      ].map((criterion) => (
                        <div
                          key={criterion.key}
                          className="flex flex-wrap items-center justify-between gap-2"
                        >
                          <span className="text-sm text-text-secondary">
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

                      <textarea
                        value={reviewForm.reviewText}
                        onChange={(e) =>
                          setReviewForm({
                            ...reviewForm,
                            reviewText: e.target.value,
                          })
                        }
                        maxLength={2000}
                        placeholder="Write your review (min. 20 characters)..."
                        rows={3}
                        className="w-full px-4 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-primary-light transition-all resize-none"
                      />

                      <div className="flex gap-2 sm:gap-3">
                        <button
                          type="button"
                          onClick={() => setShowReviewForm(false)}
                          className="flex-1 px-3 sm:px-4 py-2 rounded-xl border border-border text-sm text-text-secondary hover:bg-bg-card-hover transition-all whitespace-nowrap"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={handleSubmitReview}
                          className="flex-1 flex items-center justify-center gap-2 px-3 sm:px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-sm font-semibold transition-all disabled:opacity-50 whitespace-nowrap"
                        >
                          <Send className="w-3.5 h-3.5" />
                          {isSubmitting ? "Submitting..." : "Submit"}
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-text-secondary">
                  Reviews ({selectedFaculty.totalReviews})
                </h3>
                {isLoadingReviews ? (
                  <div className="flex justify-center p-4">
                    <div className="w-6 h-6 border-2 border-accent border-t-transparent rounded-full animate-spin" />
                  </div>
                ) : reviews.length === 0 ? (
                  <p className="text-sm text-text-muted text-center p-4">
                    No reviews yet. Be the first!
                  </p>
                ) : (
                  reviews.map((review) => (
                    <div
                      key={review.id}
                      className="p-4 rounded-xl bg-bg-card border border-border"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                          <StarRating
                            value={Math.round(
                              (review.teachingQuality +
                                review.gradingFairness +
                                review.helpfulness) /
                                3
                            )}
                            readonly
                          />
                          <span className="text-xs text-text-muted truncate">
                            {review.createdAt}
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={review.isFlagged || flaggingId === review.id}
                          onClick={() => handleFlagReview(review.id)}
                          title="Report inappropriate review"
                          className="text-xs text-text-muted hover:text-danger disabled:opacity-40 flex items-center gap-1 transition-colors flex-shrink-0 whitespace-nowrap"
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
                      <p className="text-sm text-text-secondary leading-relaxed break-words">
                        {review.reviewText}
                      </p>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-[11px] text-text-muted">
                        <span>Teaching: {review.teachingQuality}/5</span>
                        <span>Grading: {review.gradingFairness}/5</span>
                        <span>Helpful: {review.helpfulness}/5</span>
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
    </div>
  );
}
