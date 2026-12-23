"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  Home,
  Loader2,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { acquireBodyScrollLock } from "@/lib/scroll-lock";
import {
  TO_LET_AMENITIES,
  TO_LET_AREAS,
  TO_LET_DISTANCE_PRESETS,
  TO_LET_GENDER_PREFS,
  TO_LET_MAX_PHOTO_BYTES,
  TO_LET_PROPERTY_TYPES,
  type ToLetMode,
} from "@/lib/to-let-constants";

interface PhotoDraft {
  id: string;
  file: File;
  previewUrl: string;
}

interface CreateToLetModalProps {
  open: boolean;
  isAdmin: boolean;
  isReadOnly: boolean;
  myActiveCount: number;
  maxActivePerUser: number;
  maxPhotosPerListing: number;
  requireApproval: boolean;
  onClose: () => void;
  onCreated: () => void;
}

const DIRECT_ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

async function compressRoomPhoto(file: File): Promise<File> {
  if (file.size <= 850 * 1024 && DIRECT_ALLOWED_TYPES.has(file.type)) {
    return file;
  }

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const MAX_DIM = 1440;
        let { width, height } = img;
        if (width > height && width > MAX_DIM) {
          height = Math.round((height * MAX_DIM) / width);
          width = MAX_DIM;
        } else if (height > MAX_DIM) {
          width = Math.round((width * MAX_DIM) / height);
          height = MAX_DIM;
        }
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve(file);
          return;
        }
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (blob) {
              const baseName = file.name.replace(/\.[^.]+$/, "") || "room";
              resolve(new File([blob], `${baseName}.jpg`, { type: "image/jpeg" }));
            } else {
              resolve(file);
            }
          },
          "image/jpeg",
          0.84
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

function getDefaultMonthLabel(): string {
  try {
    const d = new Date();
    const next = new Date(d.getFullYear(), d.getMonth() + 1, 1);
    return next.toLocaleDateString("en-US", { month: "short", year: "numeric" });
  } catch {
    return "Next Month";
  }
}

export function CreateToLetModal({
  open,
  isAdmin,
  isReadOnly,
  myActiveCount,
  maxActivePerUser,
  maxPhotosPerListing,
  requireApproval,
  onClose,
  onCreated,
}: CreateToLetModalProps) {
  const [listingMode, setListingMode] = useState<ToLetMode>("OFFERING");
  const [propertyType, setPropertyType] = useState<string>("Seat");
  const [genderPreference, setGenderPreference] = useState<string>("Male");
  const [title, setTitle] = useState("");
  const [area, setArea] = useState<string>("Tejgaon");
  const [addressHint, setAddressHint] = useState("");
  const [distanceToCampus, setDistanceToCampus] = useState<string>(
    TO_LET_DISTANCE_PRESETS[0]
  );
  const [rentBdt, setRentBdt] = useState("");
  const [advanceBdt, setAdvanceBdt] = useState("");
  const [utilitiesIncluded, setUtilitiesIncluded] = useState(false);
  const [availableFrom, setAvailableFrom] = useState(() => getDefaultMonthLabel());
  const [seatsCount, setSeatsCount] = useState("1");
  const [amenities, setAmenities] = useState<string[]>(["Wi-Fi"]);
  const [description, setDescription] = useState("");
  const [contactInfo, setContactInfo] = useState("");
  const [photos, setPhotos] = useState<PhotoDraft[]>([]);
  const [isCompressing, setIsCompressing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  const photosRef = useRef<PhotoDraft[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);

  useEffect(() => {
    return () => {
      for (const p of photosRef.current) {
        URL.revokeObjectURL(p.previewUrl);
      }
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const releaseLock = acquireBodyScrollLock();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      releaseLock();
    };
  }, [open, isSubmitting, onClose]);

  if (!open) return null;

  const isAtQuota = !isAdmin && myActiveCount >= maxActivePerUser;
  const effectiveMaxPhotos = isAdmin ? 4 : Math.min(4, Math.max(1, maxPhotosPerListing));

  const toggleAmenity = (item: string) => {
    setAmenities((prev) =>
      prev.includes(item) ? prev.filter((a) => a !== item) : [...prev, item]
    );
  };

  const handlePhotoFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (selected.length === 0) return;

    const remainingSlots = Math.max(0, effectiveMaxPhotos - photos.length);
    if (remainingSlots === 0) {
      setFormError(`Maximum ${effectiveMaxPhotos} photos allowed per listing.`);
      return;
    }

    const toProcess = selected.slice(0, remainingSlots);
    setFormError("");
    setIsCompressing(true);

    const added: PhotoDraft[] = [];
    const warnings: string[] = [];

    try {
      for (const rawFile of toProcess) {
        if (!rawFile.type.startsWith("image/")) {
          warnings.push(`"${rawFile.name}" skipped (not an image).`);
          continue;
        }
        const compressed = await compressRoomPhoto(rawFile);
        if (compressed.size > TO_LET_MAX_PHOTO_BYTES) {
          warnings.push(`"${rawFile.name}" is still over 2 MB after compression.`);
          continue;
        }
        added.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          file: compressed,
          previewUrl: URL.createObjectURL(compressed),
        });
      }

      if (added.length > 0) {
        setPhotos((prev) => [...prev, ...added].slice(0, effectiveMaxPhotos));
      }
      if (warnings.length > 0) {
        setFormError(warnings[0]);
      }
    } finally {
      setIsCompressing(false);
    }
  };

  const removePhoto = (id: string) => {
    setPhotos((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.id !== id);
    });
  };

  const resetForm = () => {
    for (const p of photos) URL.revokeObjectURL(p.previewUrl);
    setPhotos([]);
    setTitle("");
    setAddressHint("");
    setRentBdt("");
    setAdvanceBdt("");
    setUtilitiesIncluded(false);
    setSeatsCount("1");
    setAmenities(["Wi-Fi"]);
    setDescription("");
    setContactInfo("");
    setFormError("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || isCompressing || isReadOnly || isAtQuota) return;
    setFormError("");
    setIsSubmitting(true);

    try {
      const fd = new FormData();
      fd.set("listingMode", listingMode);
      fd.set("propertyType", propertyType);
      fd.set("genderPreference", genderPreference);
      fd.set("title", title.trim());
      fd.set("description", description.trim());
      fd.set("area", area);
      fd.set("addressHint", addressHint.trim());
      fd.set("distanceToCampus", distanceToCampus.trim());
      fd.set("rentBdt", rentBdt === "" ? "0" : rentBdt);
      if (advanceBdt.trim() !== "") fd.set("advanceBdt", advanceBdt.trim());
      fd.set("utilitiesIncluded", utilitiesIncluded ? "true" : "false");
      fd.set("availableFrom", availableFrom.trim() || "Immediate");
      fd.set("seatsCount", seatsCount || "1");
      fd.set("amenities", JSON.stringify(amenities));
      fd.set("contactInfo", contactInfo.trim());
      for (const p of photos) {
        fd.append("photos", p.file);
      }

      const res = await fetch("/api/to-let/upload", {
        method: "POST",
        body: fd,
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        pendingApproval?: boolean;
        error?: string;
      };

      if (!res.ok || !json.success) {
        setFormError(json.error || "Could not publish listing.");
        return;
      }

      toast.success(
        json.pendingApproval
          ? "Submitted! Your listing will go live once Campus Admin approves it."
          : "To-Let listing published to SEU students!"
      );
      resetForm();
      onClose();
      onCreated();
    } catch {
      setFormError("Network error while publishing listing. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm modal-safe"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Post To-Let or Roommate Wanted"
        onClick={(e) => e.stopPropagation()}
        className="modal-surface w-full max-w-2xl max-h-[92dvh] flex flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-border/80 bg-bg-sidebar/40 flex-shrink-0">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-text-primary">
              Post to Campus To-Let
            </h2>
            <p className="text-[11px] text-text-muted mt-0.5 font-mono tabular-nums">
              {isAdmin
                ? "Admin bypass enabled"
                : `Active listings: ${myActiveCount} / ${maxActivePerUser}`}
              {requireApproval && !isAdmin ? " · Admin review required" : ""}
            </p>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 -mr-1 rounded-xl hover:bg-bg-card-hover text-text-muted hover:text-text-primary transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-4"
        >
          {isAtQuota && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>
                You reached the active limit of{" "}
                <strong className="font-mono tabular-nums">{maxActivePerUser}</strong> To-Let
                listings. Mark an older listing as booked or delete it first.
              </span>
            </div>
          )}

          {formError && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-danger/10 border border-danger/25 text-danger text-xs font-medium"
            >
              {formError}
            </div>
          )}

          {/* Mode Selector */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setListingMode("OFFERING")}
              className={`p-3 rounded-xl border text-left transition-colors ${
                listingMode === "OFFERING"
                  ? "bg-emerald-500/12 border-emerald-500/45 text-emerald-700 dark:text-emerald-300"
                  : "bg-bg-card border-border/80 text-text-secondary hover:border-border-hover"
              }`}
            >
              <div className="flex items-center gap-2 font-bold text-xs sm:text-sm">
                <Home className="w-4 h-4 flex-shrink-0" />
                <span>Available To-Let</span>
              </div>
              <p className="text-[11px] opacity-80 mt-0.5">
                Offer a seat, single room, sublet, or flat
              </p>
            </button>

            <button
              type="button"
              onClick={() => setListingMode("WANTED")}
              className={`p-3 rounded-xl border text-left transition-colors ${
                listingMode === "WANTED"
                  ? "bg-indigo-500/12 border-indigo-500/45 text-indigo-700 dark:text-indigo-300"
                  : "bg-bg-card border-border/80 text-text-secondary hover:border-border-hover"
              }`}
            >
              <div className="flex items-center gap-2 font-bold text-xs sm:text-sm">
                <Users className="w-4 h-4 flex-shrink-0" />
                <span>Roommate / Seat Wanted</span>
              </div>
              <p className="text-[11px] opacity-80 mt-0.5">
                Looking for a seat, room, or SEU roommate
              </p>
            </button>
          </div>

          {/* Title */}
          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1.5">
              Headline <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              required
              minLength={4}
              maxLength={110}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                listingMode === "OFFERING"
                  ? "e.g. 1 Male Seat Available in Tejgaon Kunipara (5 min from SEU)"
                  : "e.g. Looking for 1 Seat or Single Room near Tejgaon / Nakhalpara"
              }
              className="studio-input w-full px-3.5 py-2.5 text-base sm:text-sm"
            />
          </div>

          {/* Property Type, Gender, Area */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                Property Type <span className="text-danger">*</span>
              </label>
              <select
                value={propertyType}
                onChange={(e) => setPropertyType(e.target.value)}
                className="studio-input w-full px-3 py-2.5 text-base sm:text-sm"
              >
                {TO_LET_PROPERTY_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                Preferred Tenant <span className="text-danger">*</span>
              </label>
              <select
                value={genderPreference}
                onChange={(e) => setGenderPreference(e.target.value)}
                className="studio-input w-full px-3 py-2.5 text-base sm:text-sm"
              >
                {TO_LET_GENDER_PREFS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                Area <span className="text-danger">*</span>
              </label>
              <select
                value={area}
                onChange={(e) => setArea(e.target.value)}
                className="studio-input w-full px-3 py-2.5 text-base sm:text-sm"
              >
                {TO_LET_AREAS.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Rent, Advance, Seats, Available From */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                {listingMode === "WANTED" ? "Max Budget (৳)" : "Rent / Month (৳)"}{" "}
                <span className="text-danger">*</span>
              </label>
              <input
                type="number"
                required
                min={0}
                max={200000}
                step={50}
                value={rentBdt}
                onChange={(e) => setRentBdt(e.target.value)}
                placeholder="e.g. 4500"
                className="studio-input w-full px-3 py-2.5 text-base sm:text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                Advance (৳ Opt.)
              </label>
              <input
                type="number"
                min={0}
                max={500000}
                step={100}
                value={advanceBdt}
                onChange={(e) => setAdvanceBdt(e.target.value)}
                placeholder="Optional"
                className="studio-input w-full px-3 py-2.5 text-base sm:text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                Seats / Rooms
              </label>
              <input
                type="number"
                min={1}
                max={10}
                value={seatsCount}
                onChange={(e) => setSeatsCount(e.target.value)}
                className="studio-input w-full px-3 py-2.5 text-base sm:text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                Available From <span className="text-danger">*</span>
              </label>
              <input
                type="text"
                required
                maxLength={40}
                value={availableFrom}
                onChange={(e) => setAvailableFrom(e.target.value)}
                placeholder="e.g. Jan 2027"
                className="studio-input w-full px-3 py-2.5 text-base sm:text-sm"
              />
            </div>
          </div>

          {/* Landmark & Distance */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                Road / Landmark Hint (Optional)
              </label>
              <input
                type="text"
                maxLength={140}
                value={addressHint}
                onChange={(e) => setAddressHint(e.target.value)}
                placeholder="e.g. Kunipara Mosque Lane, near Tejgaon Link Rd"
                className="studio-input w-full px-3.5 py-2.5 text-base sm:text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                Distance to SEU Campus
              </label>
              <select
                value={distanceToCampus}
                onChange={(e) => setDistanceToCampus(e.target.value)}
                className="studio-input w-full px-3 py-2.5 text-base sm:text-sm"
              >
                {TO_LET_DISTANCE_PRESETS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Utilities & Amenities */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-text-secondary">Amenities</span>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-text-primary cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={utilitiesIncluded}
                  onChange={(e) => setUtilitiesIncluded(e.target.checked)}
                  className="rounded border-border accent-emerald-500"
                />
                Utility bills included in rent
              </label>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {TO_LET_AMENITIES.map((item) => {
                const selected = amenities.includes(item);
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => toggleAmenity(item)}
                    className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                      selected
                        ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300 font-semibold"
                        : "bg-bg-input border-border/80 text-text-muted hover:text-text-primary hover:border-border-hover"
                    }`}
                  >
                    {item}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Description */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-text-secondary">
                Details &amp; Rules <span className="text-danger">*</span>
              </label>
              <span className="text-[11px] font-mono tabular-nums text-text-muted">
                {description.length} / 1,500
              </span>
            </div>
            <textarea
              required
              minLength={12}
              maxLength={1500}
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Room size, floor number, meal arrangement, non-smoking rule, utility split, nearest bus stop..."
              className="studio-input w-full px-3.5 py-2.5 text-base sm:text-sm resize-none leading-relaxed"
            />
          </div>

          {/* Contact */}
          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1.5">
              Contact (Phone / WhatsApp / Messenger){" "}
              <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              required
              minLength={5}
              maxLength={120}
              value={contactInfo}
              onChange={(e) => setContactInfo(e.target.value)}
              placeholder="e.g. Call / WhatsApp 017XXXXXXXX"
              className="studio-input w-full px-3.5 py-2.5 text-base sm:text-sm"
            />
          </div>

          {/* Room Photo Uploader */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-text-secondary">
                Room / Flat Photos (Optional · Up to {effectiveMaxPhotos})
              </label>
              <span className="text-[11px] font-mono tabular-nums text-text-muted">
                {photos.length} / {effectiveMaxPhotos} selected
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {photos.map((photo, idx) => (
                <div
                  key={photo.id}
                  className="relative aspect-[4/3] rounded-xl overflow-hidden bg-bg-sidebar border border-border/80 group"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photo.previewUrl}
                    alt={`Room photo ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                  {idx === 0 && (
                    <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/70 text-white text-[10px] font-semibold">
                      Cover
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => removePhoto(photo.id)}
                    aria-label={`Remove photo ${idx + 1}`}
                    className="absolute top-1.5 right-1.5 p-1 rounded-lg bg-black/70 text-white hover:bg-danger transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}

              {photos.length < effectiveMaxPhotos && (
                <button
                  type="button"
                  disabled={isCompressing || isSubmitting}
                  onClick={() => fileInputRef.current?.click()}
                  className="aspect-[4/3] rounded-xl border-2 border-dashed border-border/80 hover:border-accent/60 bg-bg-sidebar/40 flex flex-col items-center justify-center gap-1.5 text-text-muted hover:text-text-primary transition-colors disabled:opacity-50"
                >
                  {isCompressing ? (
                    <Loader2 className="w-5 h-5 animate-spin text-accent" />
                  ) : (
                    <Camera className="w-5 h-5 text-accent" />
                  )}
                  <span className="text-[11px] font-semibold">
                    {isCompressing ? "Optimizing..." : "Add Photos"}
                  </span>
                </button>
              )}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => void handlePhotoFiles(e)}
              className="hidden"
            />
            <p className="text-[11px] text-text-muted">
              Photos are auto-compressed and stripped of GPS/EXIF metadata, visible only to verified Student Pass holders.
            </p>
          </div>

          <div className="flex gap-2.5 pt-2 border-t border-border/80">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="flex-1 px-4 py-2.5 rounded-xl bg-bg-card border border-border hover:border-border-hover text-sm font-semibold text-text-secondary hover:text-text-primary transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || isCompressing || isReadOnly || isAtQuota}
              className="flex-1 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 font-semibold text-sm hover:brightness-105 transition-colors disabled:opacity-50"
            >
              {isSubmitting ? "Publishing..." : "Publish Listing"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
