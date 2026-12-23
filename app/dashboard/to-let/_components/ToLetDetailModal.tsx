"use client";

import { useEffect, useState } from "react";
import {
  Bookmark,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Flag,
  Home,
  MapPin,
  Navigation,
  Phone,
  RotateCcw,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { acquireBodyScrollLock } from "@/lib/scroll-lock";
import type { ToLetListingDto } from "../actions";

interface ToLetDetailModalProps {
  listing: ToLetListingDto | null;
  isReadOnly: boolean;
  isSaved: boolean;
  isBusy: boolean;
  copiedId: string | null;
  onClose: () => void;
  onToggleSave: (id: string) => void;
  onCopyContact: (listing: ToLetListingDto) => void;
  onToggleBooked: (id: string) => void;
  onDelete: (id: string) => void;
  onFlag: (id: string, reason?: string) => Promise<void>;
}

export function ToLetDetailModal({
  listing,
  isReadOnly,
  isSaved,
  isBusy,
  copiedId,
  onClose,
  onToggleSave,
  onCopyContact,
  onToggleBooked,
  onDelete,
  onFlag,
}: ToLetDetailModalProps) {
  const [photoIdx, setPhotoIdx] = useState(0);
  const [failedUrls, setFailedUrls] = useState<Set<string>>(() => new Set());
  const [showFlagBox, setShowFlagBox] = useState(false);
  const [flagReason, setFlagReason] = useState("");
  const [flagging, setFlagging] = useState(false);

  const listingId = listing?.id ?? null;
  const photoCount = listing?.photos.length ?? 0;

  useEffect(() => {
    if (!listingId) return;
    const releaseLock = acquireBodyScrollLock();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (photoCount > 1 && e.key === "ArrowRight") {
        setPhotoIdx((prev) => (prev + 1) % photoCount);
      } else if (photoCount > 1 && e.key === "ArrowLeft") {
        setPhotoIdx((prev) => (prev - 1 + photoCount) % photoCount);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      releaseLock();
    };
  }, [listingId, photoCount, onClose]);

  if (!listing) return null;

  const safeIdx = photoCount > 0 ? Math.min(photoIdx, photoCount - 1) : 0;
  const activePhoto = listing.photos[safeIdx];

  const handleSubmitFlag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (flagging || isReadOnly) return;
    setFlagging(true);
    try {
      await onFlag(listing.id, flagReason.trim() || undefined);
      setShowFlagBox(false);
      setFlagReason("");
    } finally {
      setFlagging(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/65 backdrop-blur-sm modal-safe"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={listing.title}
        onClick={(e) => e.stopPropagation()}
        className="modal-surface w-full max-w-2xl max-h-[92dvh] flex flex-col overflow-hidden"
      >
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-border/80 bg-bg-sidebar/40 flex-shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                  listing.listingMode === "OFFERING"
                    ? "bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                    : "bg-indigo-500/12 border-indigo-500/30 text-indigo-700 dark:text-indigo-300"
                }`}
              >
                {listing.listingMode === "OFFERING" ? "To-Let" : "Roommate Wanted"}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-bg-card border border-border/80 text-text-secondary text-[10px] font-semibold">
                {listing.propertyType}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-amber-500/12 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[10px] font-semibold">
                {listing.genderPreference}
              </span>
              {listing.isBooked && (
                <span className="px-2 py-0.5 rounded-full bg-danger/15 border border-danger/30 text-danger text-[10px] font-bold uppercase">
                  Booked
                </span>
              )}
              {!listing.isApproved && (
                <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-700 dark:text-amber-300 text-[10px] font-bold uppercase">
                  Pending Approval
                </span>
              )}
            </div>
            <h2 className="text-base sm:text-lg font-bold text-text-primary break-words">
              {listing.title}
            </h2>
          </div>

          <div className="flex items-center gap-1 flex-shrink-0">
            <button
              type="button"
              onClick={() => onToggleSave(listing.id)}
              aria-label={isSaved ? "Remove bookmark" : "Save listing"}
              title={isSaved ? "Saved" : "Save listing"}
              className={`p-2 rounded-xl border transition-colors ${
                isSaved
                  ? "bg-accent/15 border-accent/40 text-accent"
                  : "bg-bg-card border-border/80 text-text-muted hover:text-text-primary"
              }`}
            >
              <Bookmark className={`w-4 h-4 ${isSaved ? "fill-current" : ""}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close listing details"
              className="p-2 rounded-xl hover:bg-bg-card-hover text-text-muted hover:text-text-primary transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-4">
          {/* Interactive Photo Gallery */}
          {photoCount > 0 && activePhoto && !failedUrls.has(activePhoto.url) && (
            <div className="space-y-2">
              <div className="relative aspect-[16/10] w-full rounded-xl overflow-hidden bg-bg-sidebar border border-border/80">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={activePhoto.url}
                  alt={`${listing.title} photo ${safeIdx + 1}`}
                  className="w-full h-full object-cover"
                  onError={() =>
                    setFailedUrls((prev) => new Set(prev).add(activePhoto.url))
                  }
                />
                {photoCount > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setPhotoIdx((prev) => (prev - 1 + photoCount) % photoCount)
                      }
                      aria-label="Previous photo"
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/60 text-white hover:bg-black/80 transition-colors"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPhotoIdx((prev) => (prev + 1) % photoCount)}
                      aria-label="Next photo"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/60 text-white hover:bg-black/80 transition-colors"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <span className="absolute bottom-2.5 right-2.5 px-2.5 py-0.5 rounded-full bg-black/70 text-white text-[11px] font-mono tabular-nums">
                      {safeIdx + 1} / {photoCount}
                    </span>
                  </>
                )}
              </div>

              {photoCount > 1 && (
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {listing.photos.map((p, idx) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPhotoIdx(idx)}
                      className={`relative w-16 h-12 rounded-lg overflow-hidden border flex-shrink-0 transition-colors ${
                        idx === safeIdx
                          ? "border-accent ring-2 ring-accent/40"
                          : "border-border/80 opacity-70 hover:opacity-100"
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={p.url}
                        alt={`Thumbnail ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Key Price & Poster Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-bg-sidebar/50 border border-border/80">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                {listing.listingMode === "WANTED" ? "Target Budget" : "Monthly Rent"}
              </p>
              <div className="flex flex-wrap items-baseline gap-2 mt-0.5">
                <span className="text-xl font-extrabold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                  {listing.rentBdt === 0
                    ? "Negotiable"
                    : `৳${listing.rentBdt.toLocaleString()}/mo`}
                </span>
                {listing.utilitiesIncluded && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/12 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                    Bills included
                  </span>
                )}
              </div>
              {listing.advanceBdt !== null && listing.advanceBdt > 0 && (
                <p className="text-xs text-text-muted font-mono tabular-nums mt-0.5">
                  Advance / Deposit: ৳{listing.advanceBdt.toLocaleString()}
                </p>
              )}
            </div>

            <div className="text-right text-xs text-text-muted">
              <p className="font-semibold text-text-primary">{listing.posterName}</p>
              <p className="font-mono tabular-nums text-[11px] mt-0.5">
                {listing.posterDept ? `${listing.posterDept} · ` : ""}
                {listing.posterBatch ? `Batch ${listing.posterBatch} · ` : ""}
                {listing.createdAt}
              </p>
            </div>
          </div>

          {/* Quick Facts Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3 rounded-xl bg-bg-card border border-border/80">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                <MapPin className="w-3 h-3 text-accent" /> Area
              </div>
              <div className="text-xs font-bold text-text-primary mt-1">{listing.area}</div>
            </div>
            <div className="p-3 rounded-xl bg-bg-card border border-border/80">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                <Calendar className="w-3 h-3 text-accent" /> Available
              </div>
              <div className="text-xs font-bold text-text-primary mt-1">
                {listing.availableFrom}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-bg-card border border-border/80">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                {listing.listingMode === "WANTED" ? (
                  <Users className="w-3 h-3 text-accent" />
                ) : (
                  <Home className="w-3 h-3 text-accent" />
                )}
                Capacity
              </div>
              <div className="text-xs font-bold text-text-primary font-mono tabular-nums mt-1">
                {listing.seatsCount} {listing.seatsCount === 1 ? "seat / unit" : "seats / units"}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-bg-card border border-border/80">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                <Navigation className="w-3 h-3 text-accent" /> To SEU
              </div>
              <div className="text-xs font-bold text-text-primary mt-1 truncate">
                {listing.distanceToCampus || "Near Dhaka"}
              </div>
            </div>
          </div>

          {listing.addressHint && (
            <div className="p-3 rounded-xl bg-bg-sidebar/45 border border-border/80 text-xs text-text-secondary flex items-start gap-2">
              <MapPin className="w-3.5 h-3.5 text-accent flex-shrink-0 mt-0.5" />
              <span>
                <strong className="text-text-primary">Landmark:</strong> {listing.addressHint}
              </span>
            </div>
          )}

          {listing.amenities.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                Amenities
              </p>
              <div className="flex flex-wrap gap-1.5">
                {listing.amenities.map((a) => (
                  <span
                    key={a}
                    className="px-2.5 py-1 rounded-full bg-bg-sidebar/70 border border-border/80 text-xs font-medium text-text-secondary"
                  >
                    {a}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
              Description
            </p>
            <p className="text-sm text-text-secondary leading-relaxed whitespace-pre-line break-words">
              {listing.description}
            </p>
          </div>

          {/* Optional Flag Reason Form */}
          {showFlagBox && !listing.isMine && !listing.flaggedByMe && (
            <form
              onSubmit={handleSubmitFlag}
              className="p-3.5 rounded-xl bg-danger/5 border border-danger/25 space-y-2.5"
            >
              <label className="block text-xs font-semibold text-danger">
                Report suspicious or misleading listing
              </label>
              <input
                type="text"
                maxLength={240}
                value={flagReason}
                onChange={(e) => setFlagReason(e.target.value)}
                placeholder="Reason (optional, e.g. fake photos, broker spam, already rented)..."
                className="studio-input w-full px-3 py-2 text-base sm:text-xs"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowFlagBox(false)}
                  className="px-3 py-1.5 rounded-lg border border-border text-xs font-semibold text-text-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={flagging}
                  className="px-3 py-1.5 rounded-lg bg-danger text-white text-xs font-semibold disabled:opacity-50"
                >
                  {flagging ? "Reporting..." : "Submit Report"}
                </button>
              </div>
            </form>
          )}

          {/* Action Footer */}
          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-border/80">
            <button
              type="button"
              onClick={() => onCopyContact(listing)}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 font-semibold text-xs sm:text-sm hover:brightness-105 transition-colors min-w-0"
            >
              {copiedId === listing.id ? (
                <>
                  <Check className="w-4 h-4 flex-shrink-0" />
                  <span>Contact Copied</span>
                </>
              ) : (
                <>
                  <Phone className="w-4 h-4 flex-shrink-0" />
                  <span className="truncate">{listing.contactInfo}</span>
                  <Copy className="w-3.5 h-3.5 flex-shrink-0" />
                </>
              )}
            </button>

            {listing.isMine ? (
              <>
                <button
                  type="button"
                  disabled={isBusy || isReadOnly}
                  onClick={() => onToggleBooked(listing.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-primary transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {listing.isBooked ? (
                    <>
                      <RotateCcw className="w-3.5 h-3.5" /> Re-open
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" /> Mark Booked
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={isBusy || isReadOnly}
                  onClick={() => onDelete(listing.id)}
                  aria-label="Delete listing"
                  className="p-2.5 rounded-xl bg-bg-card border border-border hover:border-danger/40 text-text-muted hover:text-danger transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={isReadOnly || listing.flaggedByMe}
                onClick={() => setShowFlagBox((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-bg-card border border-border hover:border-danger/40 text-xs font-semibold text-text-muted hover:text-danger transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>{listing.flaggedByMe ? "Reported" : "Report"}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
