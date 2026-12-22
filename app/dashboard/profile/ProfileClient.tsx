"use client";

import Link from "next/link";
import { useState, useRef } from "react";
import { useSession } from "next-auth/react";
import {
  User,
  Mail,
  Hash,
  BookOpen,
  GraduationCap,
  Camera,
  Loader2,
  Crown,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  ArrowRight,
  Lock,
} from "lucide-react";
import { useUiConfig, usePageOverride } from "@/components/studio/StudioContext";
import { StudioPageHeader, StudioSection } from "@/components/studio/StudioUI";
import { updateProfileImage } from "./actions";

interface ProfileUser {
  id: string;
  name?: string | null;
  email?: string | null;
  studentId?: string | null;
  department?: { name: string; code: string } | null;
  batch?: string | null;
  image?: string | null;
  avatarVersion?: number;
  role?: string;
  membershipExpiresLabel?: string | null;
}

export function ProfileClient({ user }: { user: ProfileUser }) {
  const { update } = useSession();
  const ui = useUiConfig();
  const page = usePageOverride("/dashboard/profile");
  const siteName = `${ui.brand.siteNamePrefix} ${ui.brand.siteNameAccent}`.trim();

  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [previewImage, setPreviewImage] = useState<string | null>(
    user?.image
      ? `/api/avatar/${user.id}${user.avatarVersion ? `?v=${user.avatarVersion}` : ""}`
      : null
  );
  const fileInputRef = useRef<HTMLInputElement>(null);

  const initials = user?.name
    ? user.name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .substring(0, 2)
    : "U";

  const MAX_RAW_AVATAR_BYTES = 10 * 1024 * 1024;
  const uploadDisabled = isUploading || page.isReadOnlyForUser;

  const clearFileInput = () => {
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const triggerFilePicker = () => {
    if (uploadDisabled) return;
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (isUploading || page.isReadOnlyForUser) return;
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setError("Please select a valid image file (JPEG, PNG, or WebP).");
      setSuccessMsg("");
      clearFileInput();
      return;
    }

    if (file.size > MAX_RAW_AVATAR_BYTES) {
      setError("Image file must be under 10 MB before compression.");
      setSuccessMsg("");
      clearFileInput();
      return;
    }

    setError("");
    setSuccessMsg("");
    setIsUploading(true);

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = async () => {
        const previousPreview = previewImage;
        try {
          const canvas = document.createElement("canvas");
          const MAX_SIZE = 200;
          let width = img.width;
          let height = img.height;

          if (width > height) {
            if (width > MAX_SIZE) {
              height *= MAX_SIZE / width;
              width = MAX_SIZE;
            }
          } else if (height > MAX_SIZE) {
            width *= MAX_SIZE / height;
            height = MAX_SIZE;
          }

          const targetW = Math.max(1, Math.round(width));
          const targetH = Math.max(1, Math.round(height));
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            setError("Unable to process image in this browser.");
            return;
          }
          // Fill white background so transparent PNG/WebP avatars don't turn black on JPEG export
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, targetW, targetH);
          ctx.drawImage(img, 0, 0, targetW, targetH);

          const base64String = canvas.toDataURL("image/jpeg", 0.82);
          setPreviewImage(base64String);

          const res = await updateProfileImage(base64String);
          if (res.error || !res.success) {
            setPreviewImage(previousPreview);
            setError(res.error || "Failed to update profile photo.");
          } else {
            if (res.url) setPreviewImage(res.url);
            setSuccessMsg("Profile photo updated.");
            await update({});
          }
        } catch {
          setPreviewImage(previousPreview);
          setError("Failed to upload profile photo.");
        } finally {
          setIsUploading(false);
          clearFileInput();
        }
      };
      img.onerror = () => {
        setError("Could not decode the selected image.");
        setIsUploading(false);
        clearFileInput();
      };
      img.src = event.target?.result as string;
    };
    reader.onerror = () => {
      setError("Could not read the selected image file.");
      setIsUploading(false);
      clearFileInput();
    };
    reader.onabort = () => {
      setIsUploading(false);
      clearFileInput();
    };
    reader.readAsDataURL(file);
  };

  const passStatusLabel =
    user?.role === "ADMIN"
      ? "Administrator (Unlimited)"
      : user?.membershipExpiresLabel
        ? `Active until ${user.membershipExpiresLabel}`
        : "Active · Lifetime Pass";

  const passStatusPill =
    user?.role === "ADMIN"
      ? "Admin Access"
      : user?.membershipExpiresLabel
        ? "Semester Pass"
        : "Lifetime Pass";

  return (
    <div className="max-w-3xl mx-auto space-y-5 sm:space-y-6">
      {/* Studio Page Header */}
      <StudioPageHeader
        routePath="/dashboard/profile"
        icon={<User className="w-5 h-5" />}
        iconAccent="from-amber-400 to-amber-500"
        title="Student Profile"
        subtitle="Identity, department settings, avatar, and Student Pass status."
        statusPill={
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold">
            <Crown className="w-3 h-3" />
            {passStatusPill}
          </span>
        }
        actions={
          user?.role !== "ADMIN" && user?.membershipExpiresLabel ? (
            <Link
              href="/activate?renew=1"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-semibold shadow-sm hover:brightness-105 transition-[filter] duration-150"
            >
              Renew / Upgrade
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          ) : undefined
        }
      />

      {/* Profile Summary Header + Avatar Upload Panel */}
      <div className="studio-card p-5 sm:p-6 space-y-4">
        {error && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-danger/10 border border-danger/25 text-danger text-xs sm:text-sm flex items-start gap-2.5"
          >
            <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && !error && (
          <div
            role="status"
            className="p-3.5 rounded-xl bg-emerald-500/12 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs sm:text-sm flex items-start gap-2.5"
          >
            <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-center sm:items-center text-center sm:text-left gap-4 sm:gap-5">
          <div className="relative flex-shrink-0">
            <button
              type="button"
              disabled={uploadDisabled}
              aria-label="Change profile photo"
              className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-2xl border border-border flex items-center justify-center text-slate-950 text-2xl font-extrabold overflow-hidden cursor-pointer group disabled:cursor-not-allowed disabled:opacity-75 shadow-sm"
              onClick={triggerFilePicker}
            >
              {previewImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={previewImage}
                  alt="Profile"
                  onError={() => setPreviewImage(null)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-amber-400 to-amber-500 flex items-center justify-center">
                  {initials}
                </div>
              )}

              {!page.isReadOnlyForUser && (
                <div
                  className={`absolute inset-0 bg-slate-950/55 transition-opacity duration-150 flex items-center justify-center backdrop-blur-[2px] ${
                    isUploading
                      ? "opacity-100"
                      : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
                  }`}
                >
                  {isUploading ? (
                    <Loader2 className="w-6 h-6 text-white animate-spin" />
                  ) : (
                    <Camera className="w-6 h-6 text-white" />
                  )}
                </div>
              )}
            </button>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              disabled={uploadDisabled}
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
            />
            {!page.isReadOnlyForUser && (
              <button
                type="button"
                disabled={uploadDisabled}
                aria-label="Upload new photo"
                onClick={triggerFilePicker}
                className="[@media(hover:hover)_and_(pointer:fine)]:hidden absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-amber-400 text-slate-950 shadow-md flex items-center justify-center border-2 border-bg-card disabled:opacity-50"
              >
                {isUploading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Camera className="w-3.5 h-3.5" />
                )}
              </button>
            )}
          </div>

          <div className="w-full sm:w-auto sm:flex-1 min-w-0 space-y-2">
            <div>
              <h2 className="text-lg sm:text-xl font-bold tracking-tight text-text-primary break-words">
                {user?.name || "Student"}
              </h2>
              <p className="text-xs sm:text-sm text-text-secondary break-all mt-0.5">
                {user?.email}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              {(user?.department || user?.batch) && (
                <span className="studio-pill">
                  <GraduationCap className="w-3 h-3 text-accent" />
                  <span>
                    {user?.department?.code || "SEU"} · Batch{" "}
                    <span className="font-mono tabular-nums">{user?.batch || "N/A"}</span>
                  </span>
                </span>
              )}
              {user?.studentId && (
                <span className="studio-pill font-mono tabular-nums">
                  <Hash className="w-3 h-3 text-accent" />
                  {user.studentId}
                </span>
              )}
            </div>

            <div className="pt-1 flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
              <button
                type="button"
                disabled={uploadDisabled}
                onClick={triggerFilePicker}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-bg-input border border-border hover:border-border-hover text-xs font-semibold text-text-primary transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isUploading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-accent" />
                    Uploading Photo...
                  </>
                ) : page.isReadOnlyForUser ? (
                  <>
                    <Lock className="w-3.5 h-3.5 text-text-muted" />
                    Photo Locked
                  </>
                ) : (
                  <>
                    <Camera className="w-3.5 h-3.5 text-accent" />
                    Change Photo
                  </>
                )}
              </button>
              <span className="text-[11px] text-text-muted">
                JPEG, PNG, or WebP · Max 10 MB
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Academic Identity Fields */}
      <StudioSection
        title="Academic Information"
        subtitle="Verified Southeast University identity records"
        badge={
          <span className="studio-pill">
            <BookOpen className="w-3 h-3 text-accent" />
            SEU Record
          </span>
        }
        bodyClassName="p-5 sm:p-6"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {[
            {
              icon: User,
              label: "Full Name",
              value: user?.name || "Not provided",
              mono: false,
              full: false,
            },
            {
              icon: Mail,
              label: "Email Address",
              value: user?.email || "Not provided",
              mono: false,
              full: false,
            },
            {
              icon: Hash,
              label: "Student ID",
              value: user?.studentId || "Not provided",
              mono: true,
              full: false,
            },
            {
              icon: GraduationCap,
              label: "Batch",
              value: user?.batch || "Not provided",
              mono: true,
              full: false,
            },
            {
              icon: BookOpen,
              label: "Department / Program",
              value: user?.department?.name || "Not provided",
              mono: false,
              full: true,
            },
          ].map((field) => (
            <div key={field.label} className={field.full ? "sm:col-span-2" : ""}>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-text-muted mb-1.5">
                {field.label}
              </label>
              <div className="studio-input flex items-center gap-2.5 px-3.5 py-2.5 text-base sm:text-sm">
                <field.icon className="w-4 h-4 text-text-muted flex-shrink-0" />
                <span
                  className={`font-medium text-text-primary [overflow-wrap:anywhere] ${
                    field.mono ? "font-mono tabular-nums" : ""
                  }`}
                >
                  {field.value}
                </span>
              </div>
            </div>
          ))}
        </div>
      </StudioSection>

      {/* Student Pass & Account Security Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Student Pass Badge Card */}
        <StudioSection
          title={`${siteName} Pass`}
          subtitle="Cloud studio membership status"
          badge={
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
              <Crown className="w-3 h-3" />
              Active
            </span>
          }
          bodyClassName="p-5 space-y-4"
        >
          <div className="p-3.5 rounded-xl bg-amber-500/8 border border-amber-500/25 flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center flex-shrink-0">
              <Crown className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                Membership Plan
              </p>
              <p className="text-sm font-bold text-text-primary font-mono tabular-nums mt-0.5">
                {passStatusLabel}
              </p>
            </div>
          </div>

          {user?.role !== "ADMIN" && user?.membershipExpiresLabel ? (
            <Link
              href="/activate?renew=1"
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-semibold shadow-sm hover:brightness-105 transition-[filter] duration-150"
            >
              Renew / Upgrade Pass
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          ) : (
            <p className="text-xs text-text-muted leading-relaxed">
              Full cloud access is active across Routine, CGPA, Exam OCR, Question Bank, UniChat,
              AI Study Studio, and Live Bus GPS.
            </p>
          )}
        </StudioSection>

        {/* Account & Security Card */}
        <StudioSection
          title="Account & Security"
          subtitle="Session protection & privacy"
          badge={
            <span className="studio-pill">
              <ShieldCheck className="w-3 h-3 text-emerald-500" />
              Protected
            </span>
          }
          bodyClassName="p-5 space-y-3"
        >
          <div className="p-3 rounded-xl bg-bg-input/70 border border-border/80 flex items-center justify-between gap-2 text-xs">
            <span className="text-text-muted font-medium">Account Role</span>
            <span className="font-mono font-semibold text-text-primary">
              {user?.role || "STUDENT"}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-bg-input/70 border border-border/80 flex items-center justify-between gap-2 text-xs">
            <span className="text-text-muted font-medium">Avatar Privacy</span>
            <span className="text-emerald-700 dark:text-emerald-300 font-semibold">
              EXIF Stripped · Private
            </span>
          </div>
          <p className="text-[11px] text-text-muted leading-relaxed pt-1">
            Your session is authenticated via encrypted HTTP-only cookies. Need to update your
            registrar details or reset access? Contact campus administration.
          </p>
        </StudioSection>
      </div>
    </div>
  );
}
