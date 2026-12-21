"use client";
import Link from "next/link";
import { useState, useRef } from "react";
import { useSession } from "next-auth/react";
import { motion } from "framer-motion";
import { User, Mail, Hash, BookOpen, GraduationCap, Camera, Loader2, Crown } from "lucide-react";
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
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState("");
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

  const clearFileInput = () => {
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (isUploading) return;
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setError("Please select a valid image file (JPEG, PNG, or WebP).");
      clearFileInput();
      return;
    }

    if (file.size > MAX_RAW_AVATAR_BYTES) {
      setError("Image file must be under 10 MB before compression.");
      clearFileInput();
      return;
    }

    setError("");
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
          ctx.drawImage(img, 0, 0, targetW, targetH);

          const base64String = canvas.toDataURL("image/jpeg", 0.82);
          setPreviewImage(base64String);

          const res = await updateProfileImage(base64String);
          if (res.error || !res.success) {
            setPreviewImage(previousPreview);
            setError(res.error || "Failed to update profile photo.");
          } else {
            if (res.url) setPreviewImage(res.url);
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

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Profile</h1>

      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="glass-card p-4 sm:p-6">
        {error && (
          <div
            role="alert"
            className="mb-4 p-3 rounded-xl bg-danger/10 border border-danger/20 text-danger text-sm"
          >
            {error}
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-center sm:items-center text-center sm:text-left gap-4 mb-6">
          <div className="relative flex-shrink-0">
            <button
              type="button"
              disabled={isUploading}
              aria-label="Change profile photo"
              className="relative w-20 h-20 rounded-2xl flex items-center justify-center text-white text-2xl font-bold overflow-hidden cursor-pointer group disabled:cursor-wait"
              onClick={() => fileInputRef.current?.click()}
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
                <div className="w-full h-full bg-gradient-to-br from-primary-light to-accent flex items-center justify-center">
                  {initials}
                </div>
              )}

              <div
                className={`absolute inset-0 bg-black/50 transition-opacity flex items-center justify-center backdrop-blur-sm ${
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

            </button>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
            />
            <button
              type="button"
              disabled={isUploading}
              aria-label="Upload new photo"
              onClick={() => fileInputRef.current?.click()}
              className="[@media(hover:hover)_and_(pointer:fine)]:hidden absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-amber-400 text-slate-950 shadow-md flex items-center justify-center border-2 border-bg-dark disabled:opacity-60"
            >
              {isUploading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Camera className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
          <div className="w-full sm:w-auto sm:flex-1 min-w-0">
            <h2 className="text-lg font-bold break-words">{user?.name || "Student"}</h2>
            <p className="text-sm text-text-secondary break-all">{user?.email}</p>
            {(user?.department || user?.batch) && (
              <span className="inline-block px-2.5 py-0.5 rounded-lg bg-primary/15 text-primary-light dark:text-sky-300 text-xs font-medium mt-1.5">
                {user?.department?.code || "Unknown Dept"} — Batch {user?.batch || "N/A"}
              </span>
            )}
          </div>
        </div>

        <div className="space-y-3 sm:space-y-4">
          {[
            { icon: User, label: "Full Name", value: user?.name || "Not provided" },
            { icon: Mail, label: "Email", value: user?.email || "Not provided" },
            { icon: Hash, label: "Student ID", value: user?.studentId || "Not provided" },
            { icon: BookOpen, label: "Department", value: user?.department?.name || "Not provided" },
            { icon: GraduationCap, label: "Batch", value: user?.batch || "Not provided" },
          ].map((field) => (
            <div key={field.label} className="flex items-center gap-3 p-3 rounded-xl bg-bg-card border border-border">
              <field.icon className="w-4 h-4 text-text-muted flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-xs text-text-muted">{field.label}</p>
                <p className="text-sm font-medium [overflow-wrap:anywhere]">{field.value}</p>
              </div>
            </div>
          ))}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25">
            <div className="flex items-center gap-3 min-w-0">
              <Crown className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0" />
              <div className="min-w-0">
                <p className="text-xs text-text-muted">SEU Student Pass</p>
                <p className="text-sm font-semibold text-text-primary">
                  {user?.role === "ADMIN"
                    ? "Administrator (Unlimited)"
                    : user?.membershipExpiresLabel
                      ? `Active until ${user.membershipExpiresLabel}`
                      : "Active · Lifetime Pass"}
                </p>
              </div>
            </div>
            {user?.role !== "ADMIN" && user?.membershipExpiresLabel && (
              <Link
                href="/activate?renew=1"
                className="px-3 py-1.5 rounded-lg bg-amber-400 text-slate-950 text-xs font-bold hover:bg-amber-300 transition-colors"
              >
                Renew / Upgrade
              </Link>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
}
