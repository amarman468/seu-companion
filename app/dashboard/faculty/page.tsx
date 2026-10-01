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
  
} from "lucide-react";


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
  size?: "sm" | "md" | "lg";
  readonly?: boolean;
}) {
  const [hover, setHover] = useState(0);
  const sizeClass = size === "lg" ? "w-7 h-7" : size === "md" ? "w-5 h-5" : "w-4 h-4";

  return (
    <div className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          disabled={readonly}
          onClick={() => onChange?.(star)}
          onMouseEnter={() => !readonly && setHover(star)}
          onMouseLeave={() => setHover(0)}
          className={`transition-transform ${
            readonly ? "cursor-default" : "cursor-pointer hover:scale-110"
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

import { getFacultyList, getFacultyReviews, submitReview } from "./actions";

export default function FacultyPage() {
  const [faculty, setFaculty] = useState<FacultyMember[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    getFacultyList().then((res) => {
      if (res.data) setFaculty(res.data);
      setIsLoading(false);
    });
  }, []);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedFaculty, setSelectedFaculty] = useState<FacultyMember | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [isLoadingReviews, setIsLoadingReviews] = useState(false);
  const [, setIsSubmitting] = useState(false);

  // Fetch reviews when a faculty is selected
  useEffect(() => {
    if (selectedFaculty) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setIsLoadingReviews(true);
      getFacultyReviews(selectedFaculty.id).then((res) => {
        if (res.data) {
          setReviews(res.data.map(r => ({
            ...r,
            createdAt: r.createdAt.toLocaleDateString()
          })));
        }
        setIsLoadingReviews(false);
      });
    }
  }, [selectedFaculty]);
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [reviewForm, setReviewForm] = useState({
    teachingQuality: 0,
    gradingFairness: 0,
    helpfulness: 0,
    reviewText: "",
  });

  const filteredFaculty = faculty.filter((f) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    const matchesName = f.name.toLowerCase().includes(q);
    const matchesInitials = f.initials ? f.initials.toLowerCase().includes(q) : false;
    return matchesName || matchesInitials;
  });

  const getRatingColor = (rating: number) => {
    if (rating >= 4.5) return "#22c55e";
    if (rating >= 3.5) return "#3b82f6";
    if (rating >= 2.5) return "#f59e0b";
    return "#ef4444";
  };

  const handleSubmitReview = async () => {
    if (reviewForm.teachingQuality === 0 || reviewForm.gradingFairness === 0 || reviewForm.helpfulness === 0) {
      alert("Please rate all categories (Teaching, Grading, and Helpfulness).");
      return;
    }

    if (reviewForm.reviewText.trim().length < 20) {
      alert("Your review must be at least 20 characters long. Please add more details.");
      return;
    }

    if (!selectedFaculty) return;
    
    setIsSubmitting(true);
    const res = await submitReview({
      facultyId: selectedFaculty.id,
      teachingQuality: reviewForm.teachingQuality,
      gradingFairness: reviewForm.gradingFairness,
      helpfulness: reviewForm.helpfulness,
      reviewText: reviewForm.reviewText,
    });
    
    setIsSubmitting(false);

    if (res.success) {
      setShowReviewForm(false);
      setReviewForm({
        teachingQuality: 0,
        gradingFairness: 0,
        helpfulness: 0,
        reviewText: "",
      });
      // Refresh reviews list and faculty list
      getFacultyReviews(selectedFaculty.id).then((r) => {
        if (r.data) setReviews(r.data.map(x => ({...x, createdAt: x.createdAt.toLocaleDateString()})));
      });
      getFacultyList().then((res) => {
        if (res.data) setFaculty(res.data);
      });
    } else {
      alert(res.error || "Failed to submit review");
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold">Faculty Reviews</h1>
        <p className="text-text-secondary text-sm mt-1">
          Anonymous ratings and reviews for SEU teachers
        </p>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search faculty by name or initials..."
          className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-primary-light transition-all"
        />
      </div>

      {/* Faculty Grid */}
      {isLoading ? (
        <div className="flex items-center justify-center p-12">
          <div className="w-8 h-8 border-4 border-accent border-t-transparent rounded-full animate-spin mx-auto"></div>
        </div>
      ) : filteredFaculty.length === 0 ? (
        <div className="glass-card p-8 text-center">
          <User className="w-10 h-10 text-text-muted mx-auto mb-2" />
          <p className="text-text-secondary text-sm">No faculty found</p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredFaculty.map((member, i) => (
            <motion.div
              key={member.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.02 }}
              onClick={() => setSelectedFaculty(member)}
              className="glass-card p-5 cursor-pointer group"
            >
              {/* Avatar & Info */}
              <div className="flex items-center gap-3 mb-4">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-primary-light to-primary flex items-center justify-center text-white font-bold flex-shrink-0 overflow-hidden shadow-sm">
                  {member.photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                  <img src={member.photoUrl} alt={member.name} className="w-full h-full object-cover" />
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
                  <h3 className="font-semibold text-sm truncate">
                    {member.name}
                  </h3>
                  <p className="text-xs text-text-muted truncate">
                    {member.designation}
                    {member.initials && (
                      <span className="text-primary-light font-medium ml-1">
                        ({member.initials})
                      </span>
                    )}
                  </p>
                  <span className="inline-block px-2 py-0.5 rounded-md bg-primary/15 text-primary-light text-[10px] font-medium mt-0.5">
                    {member.department}
                  </span>
                </div>
              </div>

              {/* Rating */}
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <span
                    className="text-2xl font-bold"
                    style={{ color: getRatingColor(member.overallRating) }}
                  >
                    {member.overallRating.toFixed(1)}
                  </span>
                  <StarRating value={Math.round(member.overallRating)} readonly />
                </div>
                <span className="text-xs text-text-muted">
                  {member.totalReviews} reviews
                </span>
              </div>

              {/* Breakdown bars */}
              <div className="space-y-2">
                {[
                  {
                    label: "Teaching",
                    value: member.avgTeachingQuality,
                    icon: BookOpen,
                  },
                  {
                    label: "Grading",
                    value: member.avgGradingFairness,
                    icon: Award,
                  },
                  {
                    label: "Helpful",
                    value: member.avgHelpfulness,
                    icon: Heart,
                  },
                ].map((item) => (
                  <div key={item.label} className="flex items-center gap-2">
                    <item.icon className="w-3 h-3 text-text-muted flex-shrink-0" />
                    <span className="text-[11px] text-text-muted w-14">
                      {item.label}
                    </span>
                    <div className="flex-1 h-1.5 rounded-full bg-bg-card overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${(item.value / 5) * 100}%`,
                          backgroundColor: getRatingColor(item.value),
                        }}
                      />
                    </div>
                    <span className="text-[11px] text-text-secondary w-6 text-right">
                      {item.value.toFixed(1)}
                    </span>
                  </div>
                ))}
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* Faculty Detail Modal */}
      <AnimatePresence>
        {selectedFaculty && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 px-4"
            onClick={() => {
              setSelectedFaculty(null);
              setShowReviewForm(false);
            }}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="glass-card p-6 w-full max-w-lg max-h-[85vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between mb-5">
                <h2 className="text-lg font-bold">{selectedFaculty.name}</h2>
                <button
                  onClick={() => {
                    setSelectedFaculty(null);
                    setShowReviewForm(false);
                  }}
                  className="p-1 rounded-lg hover:bg-bg-card-hover text-text-muted"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Faculty Info */}
              <div className="flex items-center gap-4 mb-5">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary-light to-primary flex items-center justify-center text-white text-xl font-bold overflow-hidden flex-shrink-0 shadow-md">
                  {selectedFaculty.photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                  <img src={selectedFaculty.photoUrl} alt={selectedFaculty.name} className="w-full h-full object-cover" />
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
                <div>
                  <p className="text-sm text-text-muted">
                    {selectedFaculty.designation}
                    {selectedFaculty.initials && (
                      <span className="text-primary-light font-medium ml-1">
                        ({selectedFaculty.initials})
                      </span>
                    )}
                  </p>
                  <span className="inline-block px-2.5 py-0.5 rounded-lg bg-primary/15 text-primary-light text-xs font-medium mt-1">
                    {selectedFaculty.department}
                  </span>
                  <div className="flex items-center gap-2 mt-1">
                    <span
                      className="text-xl font-bold"
                      style={{
                        color: getRatingColor(selectedFaculty.overallRating),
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

              {/* Write Review Button */}
              {!showReviewForm && (
                <button
                  onClick={() => setShowReviewForm(true)}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-accent to-accent-glow text-bg-dark text-sm font-semibold hover:shadow-lg hover:shadow-accent/25 transition-all mb-5"
                >
                  <Star className="w-4 h-4" />
                  Write a Review
                </button>
              )}

              {/* Review Form */}
              <AnimatePresence>
                {showReviewForm && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden mb-5"
                  >
                    <div className="p-4 rounded-xl border border-accent/20 bg-accent/5 space-y-4">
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
                          className="flex items-center justify-between"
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
                        placeholder="Write your review (min. 20 characters)..."
                        rows={3}
                        className="w-full px-4 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-primary-light transition-all resize-none"
                      />

                      <div className="flex gap-3">
                        <button
                          onClick={() => setShowReviewForm(false)}
                          className="flex-1 px-4 py-2 rounded-xl border border-border text-sm text-text-secondary hover:bg-bg-card-hover transition-all"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={handleSubmitReview}
                          className="flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-accent to-accent-glow text-bg-dark text-sm font-semibold transition-all"
                        >
                          <Send className="w-3.5 h-3.5" />
                          Submit
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Reviews List */}
              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-text-secondary">
                  Reviews ({selectedFaculty.totalReviews})
                </h3>
                {isLoadingReviews ? (
                  <div className="flex justify-center p-4"><div className="w-6 h-6 border-2 border-accent border-t-transparent rounded-full animate-spin"></div></div>
                ) : reviews.length === 0 ? (
                  <p className="text-sm text-text-muted text-center p-4">No reviews yet. Be the first!</p>
                ) : (
                  reviews.map((review) => (
                  <div
                    key={review.id}
                    className="p-4 rounded-xl bg-bg-card border border-border"
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-3">
                        <StarRating
                          value={Math.round(
                            (review.teachingQuality +
                              review.gradingFairness +
                              review.helpfulness) /
                              3
                          )}
                          readonly
                        />
                        <span className="text-xs text-text-muted">
                          {review.createdAt}
                        </span>
                      </div>
                    </div>
                    <p className="text-sm text-text-secondary leading-relaxed">
                      {review.reviewText}
                    </p>
                    <div className="flex gap-4 mt-2 text-[11px] text-text-muted">
                      <span>Teaching: {review.teachingQuality}/5</span>
                      <span>Grading: {review.gradingFairness}/5</span>
                      <span>Helpful: {review.helpfulness}/5</span>
                    </div>
                  </div>
                )))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
