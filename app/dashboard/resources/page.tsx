"use client";

import { motion, AnimatePresence } from "framer-motion";
import {
  Upload,
  Download,
  Search,
  Star,
  FileText,
  File,
  X,
  Send,
  CheckCircle2,
} from "lucide-react";
import { SEU_DEPARTMENTS } from "@/lib/constants";
import { acquireBodyScrollLock } from "@/lib/scroll-lock";
import { useState, useEffect, useCallback, useDeferredValue, useMemo, useRef } from "react";
import { getResources, downloadResource, createResource } from "./actions";

interface Resource {
  id: string;
  title: string;
  description: string;
  course: string;
  department: string;
  type: string;
  url: string;
  downloads: number;
  rating: number;
}

function getFileIcon(type: string) {
  const t = type.toLowerCase();
  if (t.includes("pdf")) return <FileText className="w-5 h-5 text-danger" />;
  if (t.includes("doc")) return <File className="w-5 h-5 text-warning" />;
  return <File className="w-5 h-5 text-text-muted" />;
}

function isSafeOpenUrl(rawUrl: string): boolean {
  if (/^\/uploads\/[a-zA-Z0-9/_.-]+$/.test(rawUrl) && !rawUrl.includes("..")) return true;
  try {
    const u = new URL(rawUrl);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

export default function ResourcesPage() {
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [dept, setDept] = useState("all");
  const [resources, setResources] = useState<Resource[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [showShareModal, setShowShareModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [shareError, setShareError] = useState("");
  const [shareNotice, setShareNotice] = useState("");
  const shareNoticeTimerRef = useRef<number | null>(null);
  const [form, setForm] = useState({
    title: "",
    description: "",
    courseCode: "",
    departmentCode: "all",
    fileType: "pdf" as "pdf" | "doc" | "video" | "link",
    fileUrl: "",
  });

  const fetchResources = useCallback((deptFilter: string, isCancelled?: () => boolean) => {
    getResources(deptFilter)
      .then((res) => {
        if (isCancelled?.()) return;
        if (res.data) {
          setResources(res.data);
          setLoadError("");
        } else if (res.error) {
          setLoadError(res.error);
        }
      })
      .catch(() => {
        if (!isCancelled?.()) {
          setLoadError("Failed to load study resources. Please refresh.");
        }
      })
      .finally(() => {
        if (!isCancelled?.()) setIsLoading(false);
      });
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchResources(dept, () => cancelled);
    return () => {
      cancelled = true;
    };
  }, [dept, fetchResources]);

  useEffect(() => {
    return () => {
      if (shareNoticeTimerRef.current !== null) {
        window.clearTimeout(shareNoticeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!showShareModal) return;
    const releaseLock = acquireBodyScrollLock();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowShareModal(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      releaseLock();
    };
  }, [showShareModal]);

  const handleDownload = async (id: string, url: string) => {
    if (!isSafeOpenUrl(url)) return;
    window.open(url, "_blank", "noopener,noreferrer");
    try {
      await downloadResource(id);
      fetchResources(dept);
    } catch {
      // Non-fatal download count tracking error
    }
  };

  const handleShareSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setShareError("");
    setIsSubmitting(true);
    try {
      const res = await createResource(form);
      if (res.success) {
        setShowShareModal(false);
        setForm({
          title: "",
          description: "",
          courseCode: "",
          departmentCode: "all",
          fileType: "pdf",
          fileUrl: "",
        });
        setShareNotice(
          res.pendingModeration
            ? "Resource submitted! It will appear once approved by moderators."
            : "Resource published successfully!"
        );
        if (shareNoticeTimerRef.current !== null) {
          window.clearTimeout(shareNoticeTimerRef.current);
        }
        shareNoticeTimerRef.current = window.setTimeout(() => {
          setShareNotice("");
          shareNoticeTimerRef.current = null;
        }, 5000);
        fetchResources(dept);
      } else {
        setShareError(res.error || "Failed to share resource");
      }
    } catch {
      setShareError("Network error while sharing resource.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const filtered = useMemo(() => {
    const q = deferredSearch.toLowerCase().trim();
    return resources.filter((r) => {
      const matchSearch =
        q === "" ||
        r.title.toLowerCase().includes(q) ||
        r.course.toLowerCase().includes(q);
      const matchDept = dept === "all" || r.department.toLowerCase() === dept.toLowerCase();
      return matchSearch && matchDept;
    });
  }, [resources, deferredSearch, dept]);

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Resource Library</h1>
          <p className="text-text-secondary text-sm mt-1">
            Notes, past papers, slides shared by students
          </p>
        </div>
        <button
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-primary-light to-primary text-white text-sm font-medium hover:shadow-lg hover:shadow-primary/25 transition-all hover:-translate-y-0.5 self-start sm:self-auto"
          onClick={() => {
            setShareError("");
            setShowShareModal(true);
          }}
        >
          <Upload className="w-4 h-4" />
          Share Resource
        </button>
      </div>

      {loadError && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-danger/10 border border-danger/20 text-danger text-sm"
        >
          {loadError}
        </div>
      )}

      {shareNotice && (
        <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          <span>{shareNotice}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 min-w-0">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search resources by title or course..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-primary-light transition-all"
          />
        </div>
        <select
          value={dept}
          onChange={(e) => setDept(e.target.value)}
          className="min-w-0 px-4 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary focus:outline-none focus:border-primary-light transition-all"
        >
          <option value="all">All Departments</option>
          {SEU_DEPARTMENTS.map((d) => (
            <option key={d.code} value={d.code}>
              {d.code}
            </option>
          ))}
        </select>
      </div>

      {isLoading ? (
        <div className="space-y-3 animate-pulse" aria-busy="true" aria-label="Loading resources">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div key={idx} className="glass-card p-3 sm:p-4 flex items-center gap-3 sm:gap-4">
              <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-xl bg-bg-card-hover flex-shrink-0" />
              <div className="flex-1 min-w-0 space-y-2">
                <div className="h-4 w-2/3 rounded bg-bg-card-hover" />
                <div className="h-3 w-1/2 rounded bg-bg-card-hover/70" />
                <div className="flex gap-2">
                  <div className="h-4 w-16 rounded bg-bg-card-hover/70" />
                  <div className="h-4 w-10 rounded bg-bg-card-hover/60" />
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-bg-card-hover flex-shrink-0" />
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((resource, i) => (
            <motion.div
              key={resource.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(i * 0.03, 0.24) }}
              className="glass-card p-3 sm:p-4 flex items-start sm:items-center gap-2.5 sm:gap-4"
            >
              <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-xl bg-bg-card border border-border flex items-center justify-center flex-shrink-0">
                {getFileIcon(resource.type)}
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="font-semibold text-sm line-clamp-2 sm:truncate break-words">
                  {resource.title}
                </h3>
                {resource.description && (
                  <p className="text-xs text-text-secondary truncate mt-0.5">
                    {resource.description}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-text-muted">
                  <span className="px-2 py-0.5 rounded-md bg-primary/15 text-primary-light dark:text-sky-300 font-medium max-w-full truncate">
                    {resource.course}
                  </span>
                  <span className="uppercase">{resource.type}</span>
                  {resource.rating > 0 && (
                    <span className="flex items-center gap-0.5">
                      <Star className="w-3 h-3 fill-accent text-accent" />
                      {resource.rating.toFixed(1)}
                    </span>
                  )}
                  <span className="flex items-center gap-0.5">
                    <Download className="w-3 h-3" />
                    {resource.downloads}
                  </span>
                </div>
              </div>
              <button
                onClick={() => handleDownload(resource.id, resource.url)}
                aria-label={`Open ${resource.title}`}
                className="p-2.5 rounded-xl bg-bg-card border border-border hover:border-primary-light hover:bg-primary/10 text-text-muted hover:text-primary-light dark:hover:text-sky-300 transition-colors flex-shrink-0"
                title="Open resource"
              >
                <Download className="w-4 h-4" />
              </button>
            </motion.div>
          ))}
          {filtered.length === 0 && (
            <div className="text-center p-8 text-text-muted text-sm">No resources found.</div>
          )}
        </div>
      )}

      {/* Share Resource Modal */}
      <AnimatePresence>
        {showShareModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 modal-safe"
            onClick={() => setShowShareModal(false)}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Share Study Resource"
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="modal-surface w-full max-w-md max-h-[90dvh] flex flex-col overflow-hidden"
            >
              <div className="flex items-center justify-between px-4 sm:px-6 pt-4 sm:pt-6 pb-3 border-b border-border/60 flex-shrink-0">
                <h2 className="text-lg font-bold">Share Study Resource</h2>
                <button
                  onClick={() => setShowShareModal(false)}
                  aria-label="Close share resource modal"
                  className="p-2 -mr-1 rounded-lg hover:bg-bg-card-hover text-text-muted"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
              {shareError && (
                <div className="p-3 rounded-xl bg-danger/10 border border-danger/20 text-danger text-xs">
                  {shareError}
                </div>
              )}

              <form onSubmit={handleShareSubmit} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1">
                    Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    placeholder="e.g. CSE 203 Midterm Past Papers (2023-2025)"
                    className="w-full min-w-0 max-w-full px-3.5 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary focus:outline-none focus:border-accent"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="min-w-0">
                    <label className="block text-xs font-medium text-text-secondary mb-1">
                      Course Code
                    </label>
                    <input
                      type="text"
                      value={form.courseCode}
                      onChange={(e) => setForm({ ...form, courseCode: e.target.value })}
                      placeholder="CSE 203"
                      className="w-full min-w-0 max-w-full px-3.5 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary focus:outline-none focus:border-accent"
                    />
                  </div>
                  <div className="min-w-0">
                    <label className="block text-xs font-medium text-text-secondary mb-1">
                      Department
                    </label>
                    <select
                      value={form.departmentCode}
                      onChange={(e) => setForm({ ...form, departmentCode: e.target.value })}
                      className="w-full min-w-0 max-w-full px-3.5 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary focus:outline-none focus:border-accent"
                    >
                      <option value="all">General</option>
                      {SEU_DEPARTMENTS.map((d) => (
                        <option key={d.code} value={d.code}>
                          {d.code}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                  <div className="sm:col-span-2 min-w-0">
                    <label className="block text-xs font-medium text-text-secondary mb-1">
                      Type
                    </label>
                    <select
                      value={form.fileType}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          fileType: e.target.value as "pdf" | "doc" | "video" | "link",
                        })
                      }
                      className="w-full min-w-0 max-w-full px-3 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary focus:outline-none focus:border-accent"
                    >
                      <option value="pdf">PDF</option>
                      <option value="doc">Slides/Doc</option>
                      <option value="video">Video</option>
                      <option value="link">Link</option>
                    </select>
                  </div>
                  <div className="sm:col-span-3 min-w-0">
                    <label className="block text-xs font-medium text-text-secondary mb-1">
                      Resource Link (Drive / GitHub / URL) *
                    </label>
                    <input
                      type="url"
                      required
                      value={form.fileUrl}
                      onChange={(e) => setForm({ ...form, fileUrl: e.target.value })}
                      placeholder="https://drive.google.com/..."
                      className="w-full min-w-0 max-w-full px-3.5 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary focus:outline-none focus:border-accent"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1">
                    Description
                  </label>
                  <textarea
                    rows={2}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    placeholder="Brief summary of topics covered..."
                    className="w-full min-w-0 max-w-full px-3.5 py-2 rounded-xl bg-bg-card border border-border text-sm text-text-primary focus:outline-none focus:border-accent resize-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  {isSubmitting ? "Submitting..." : "Submit Resource"}
                </button>
              </form>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
