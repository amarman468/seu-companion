"use client";
import { useState, useRef } from "react";
import { useSession } from "next-auth/react";
import { motion } from "framer-motion";
import { User, Mail, Hash, BookOpen, GraduationCap, Camera, Loader2 } from "lucide-react";
import { updateProfileImage } from "./actions";

interface ProfileUser {
  id: string;
  name?: string | null;
  email?: string | null;
  studentId?: string | null;
  department?: { name: string; code: string } | null;
  batch?: string | null;
  image?: string | null;
}

export function ProfileClient({ user }: { user: ProfileUser }) {
  const { update } = useSession();
  const [isUploading, setIsUploading] = useState(false);
  const [previewImage, setPreviewImage] = useState<string | null>(user?.image || null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const initials = user?.name ? user.name.split(" ").map((n) => n[0]).join("").toUpperCase().substring(0, 2) : "U";

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = async () => {
        const canvas = document.createElement("canvas");
        const MAX_SIZE = 200;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > MAX_SIZE) {
            height *= MAX_SIZE / width;
            width = MAX_SIZE;
          }
        } else {
          if (height > MAX_SIZE) {
            width *= MAX_SIZE / height;
            height = MAX_SIZE;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx?.drawImage(img, 0, 0, width, height);

        const base64String = canvas.toDataURL("image/jpeg", 0.8);
        setPreviewImage(base64String);

        // Upload to server
        await updateProfileImage(base64String);
        await update({ image: `/api/avatar/${user.id}?t=${Date.now()}` });
        setIsUploading(false);
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Profile</h1>

      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="glass-card p-6">
        <div className="flex items-center gap-4 mb-6">
          <div 
            className="relative w-20 h-20 rounded-2xl flex items-center justify-center text-white text-2xl font-bold overflow-hidden cursor-pointer group"
            onClick={() => fileInputRef.current?.click()}
          >
            {previewImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={previewImage} alt="Profile" className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-primary-light to-accent flex items-center justify-center">
                {initials}
              </div>
            )}
            
            <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center backdrop-blur-sm">
              {isUploading ? (
                <Loader2 className="w-6 h-6 text-white animate-spin" />
              ) : (
                <Camera className="w-6 h-6 text-white" />
              )}
            </div>
            
            <input 
              type="file" 
              ref={fileInputRef} 
              onChange={handleFileChange} 
              accept="image/*" 
              className="hidden" 
            />
          </div>
          <div>
            <h2 className="text-lg font-bold">{user?.name || "Student"}</h2>
            <p className="text-sm text-text-secondary">{user?.email}</p>
            {(user?.department || user?.batch) && (
              <span className="inline-block px-2.5 py-0.5 rounded-lg bg-primary/15 text-primary-light text-xs font-medium mt-1">
                {user?.department?.code || "Unknown Dept"} — Batch {user?.batch || "N/A"}
              </span>
            )}
          </div>
        </div>

        <div className="space-y-4">
          {[
            { icon: User, label: "Full Name", value: user?.name || "Not provided" },
            { icon: Mail, label: "Email", value: user?.email || "Not provided" },
            { icon: Hash, label: "Student ID", value: user?.studentId || "Not provided" },
            { icon: BookOpen, label: "Department", value: user?.department?.name || "Not provided" },
            { icon: GraduationCap, label: "Batch", value: user?.batch || "Not provided" },
          ].map((field) => (
            <div key={field.label} className="flex items-center gap-3 p-3 rounded-xl bg-bg-card border border-border">
              <field.icon className="w-4 h-4 text-text-muted flex-shrink-0" />
              <div className="flex-1">
                <p className="text-xs text-text-muted">{field.label}</p>
                <p className="text-sm font-medium">{field.value}</p>
              </div>
            </div>
          ))}
        </div>
      </motion.div>
    </div>
  );
}
