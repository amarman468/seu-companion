"use client";

import { motion, AnimatePresence } from "framer-motion";
import {
  Upload,
  Download,
  Search,
  Star,
  FileText,
  File,
  Video,
  Link2,
  X,
  Send,
  CheckCircle2,
  BookOpen,
  Lock,
  ExternalLink,
  Share2,
  Check,
  RotateCcw,
  Layers,
  Loader2,
} from "lucide-react";
import { usePageOverride } from "@/components/studio/StudioContext";
import {
  StudioEmptyState,
  StudioPageHeader,
  StudioStatCard,
  StudioToolbar,
} from "@/components/studio/StudioUI";
import { SEU_DEPARTMENTS } from "@/lib/constants";
import { acquireBodyScrollLock } from "@/lib/scroll-lock";
import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { getResources, downloadResource, createResource } from "./actions";

const PAGE_SIZE = 40;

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

const RESOURCE_TYPES = [
  { key: "all", label: "All Types" },
  { key: "pdf", label: "PDF" },
  { key: "doc", label: "Slides / Doc" },
  { key: "video", label: "Video" },
  { key: "link", label: "Link" },
] as const;

type ResourceTypeFilter = (typeof RESOURCE_TYPES)[number]["key"];

function getFileTypeMeta(type: string) {
  const t = type.toLowerCase();
  if (t.includes("pdf")) {
    return {
      label: "PDF",
      icon: <FileText className="w-5 h-5" />,
      tileClass: "bg-rose-500/12 border-rose-500/25 text-rose-600 dark:text-rose-400",
      pillClass: "bg-rose-500/12 border-rose-500/25 text-rose-700 dark:text-rose-300",
    };
  }
  if (t.includes("doc")) {
    return {
      label: "Slides / Doc",
      icon: <File className="w-5 h-5" />,
      tileClass: "bg-amber-500/12 border-amber-500/25 text-amber-600 dark:text-amber-400",
      pillClass: "bg-amber-500/12 border-amber-500/25 text-amber-700 dark:text-amber-300",
    };
  }
  if (t.includes("video")) {
    return {
      label: "Video",
      icon: <Video className="w-5 h-5" />,
      tileClass: "bg-violet-500/12 border-violet-500/25 text-violet-600 dark:text-violet-400",
      pillClass: "bg-violet-500/12 border-violet-500/25 text-violet-700 dark:text-violet-300",
    };
  }
  return {
    label: "Link",
    icon: <Link2 className="w-5 h-5" />,
    tileClass: "bg-sky-500/12 border-sky-500/25 text-sky-600 dark:text-sky-400",
    pillClass: "bg-sky-500/12 border-sky-500/25 text-sky-700 dark:text-sky-300",
  };
}

function isSafeOpenUrl(rawUrl: string): boolean {
  if (/^\/uploads\/[a-zA-Z0-9/_.-]+$/.test(rawUrl) && !rawUrl.includes("..")) return true;
  try {
    const u = new URL(rawUrl);
    return u.protocol === "https:";
  } catch {
    return false;
  }
}

export default function ResourcesPage() {
  const page = usePageOverride("/dashboard/resources");
  const isReadOnly = page.isReadOnlyForUser;

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [dept, setDept] = useState("all");
  const [typeFilter, setTypeFilter] = useState<ResourceTypeFilter>("all");
  const [resources, setResources] = useState<Resource[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [showShareModal, setShowShareModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [shareError, setShareError] = useState("");
  const [shareNotice, setShareNotice] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const shareNoticeTimerRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const reqSeqRef = useRef(0);
  const [form, setForm] = useState({
    title: "",
    description: "",
    courseCode: "",
    departmentCode: "all",
    fileType: "pdf" as "pdf" | "doc" | "video" | "link",
    fileUrl: "",
  });

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const fetchResources = useCallback(
    async (opts?: {
      deptFilter?: string;
      queryFilter?: string;
      fileTypeFilter?: ResourceTypeFilter;
      cursor?: string | null;
      append?: boolean;
      silent?: boolean;
    }) => {
      const seq = ++reqSeqRef.current;
      const isAppend = Boolean(opts?.append && opts?.cursor);
      if (isAppend) {
        setLoadingMore(true);
      } else if (!opts?.silent) {
        setIsLoading(true);
      }
      try {
        const res = await getResources({
          departmentCode: opts?.deptFilter ?? dept,
          query: (opts?.queryFilter ?? debouncedSearch) || undefined,
          fileType: opts?.fileTypeFilter ?? typeFilter,
          cursor: isAppend ? (opts?.cursor ?? undefined) : undefined,
          limit: PAGE_SIZE,
        });
        if (seq !== reqSeqRef.current) return;
        if (res.data) {
          const incoming = res.data;
          setResources((prev) => {
            if (!isAppend) return incoming;
            const seen = new Set(prev.map((r) => r.id));
            return [...prev, ...incoming.filter((r) => !seen.has(r.id))];
          });
          setNextCursor(res.nextCursor ?? null);
          setTotalCount(res.totalCount ?? incoming.length);
          setLoadError("");
        } else if (res.error) {
          setLoadError(res.error);
        }
      } catch {
        if (seq === reqSeqRef.current) {
          setLoadError("Failed to load study resources. Please refresh.");
        }
      } finally {
        if (seq === reqSeqRef.current) {
          setIsLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [dept, debouncedSearch, typeFilter]
  );

  useEffect(() => {
    const t = window.setTimeout(() => {
      void fetchResources();
    }, 0);
    return () => window.clearTimeout(t);
  }, [fetchResources]);

  useEffect(() => {
    return () => {
      if (shareNoticeTimerRef.current !== null) {
        window.clearTimeout(shareNoticeTimerRef.current);
      }
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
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
    setResources((prev) =>
      prev.map((r) => (r.id === id ? { ...r, downloads: r.downloads + 1 } : r))
    );
    try {
      const res = await downloadResource(id);
      if (!res || !("success" in res) || !res.success || res.counted === false) {
        setResources((prev) =>
          prev.map((r) =>
            r.id === id ? { ...r, downloads: Math.max(0, r.downloads - 1) } : r
          )
        );
      }
    } catch {
      setResources((prev) =>
        prev.map((r) =>
          r.id === id ? { ...r, downloads: Math.max(0, r.downloads - 1) } : r
        )
      );
    }
  };

  const handleCopyLink = async (resource: Resource) => {
    if (!isSafeOpenUrl(resource.url)) return;
    try {
      const shareTarget = resource.url.startsWith("/")
        ? `${window.location.origin}${resource.url}`
        : resource.url;
      await navigator.clipboard.writeText(shareTarget);
      setCopiedId(resource.id);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedId(null);
        copyTimerRef.current = null;
      }, 1800);
    } catch {
      // Ignore clipboard unavailability
    }
  };

  const openShareModal = () => {
    if (isReadOnly) return;
    setShareError("");
    setShowShareModal(true);
  };

  const handleShareSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) {
      setShareError("Study Resources is currently set to read-only by Campus Admin.");
      return;
    }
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
        void fetchResources();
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
    const q = search.toLowerCase().trim();
    return resources.filter((r) => {
      const matchSearch =
        q === "" ||
        r.title.toLowerCase().includes(q) ||
        r.course.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q);
      const matchDept = dept === "all" || r.department.toLowerCase() === dept.toLowerCase();
      const matchType =
        typeFilter === "all" || r.type.toLowerCase().includes(typeFilter);
      return matchSearch && matchDept && matchType;
    });
  }, [resources, search, dept, typeFilter]);

  const totalDownloads = useMemo(
    () => resources.reduce((sum, r) => sum + r.downloads, 0),
    [resources]
  );

  const uniqueCourseCount = useMemo(() => {
    const set = new Set(resources.map((r) => r.course.toUpperCase()).filter(Boolean));
    return set.size;
  }, [resources]);

  const hasActiveFilters = search.trim() !== "" || dept !== "all" || typeFilter !== "all";

  const clearFilters = () => {
    setSearch("");
    setDept("all");
    setTypeFilter("all");
  };

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      {/* Unified Studio Header */}
      <StudioPageHeader
        routePath="/dashboard/resources"
        icon={<BookOpen className="w-5 h-5" />}
        iconAccent="from-blue-400 to-indigo-500"
        title="Study Resources"
        subtitle="Curated lecture slides, lab manuals, books, and reference links shared by SEU students."
        statusPill={
          !isLoading ? (
            <span className="studio-pill font-mono tabular-nums text-[10px]">
              {totalCount || resources.length} item{(totalCount || resources.length) === 1 ? "" : "s"}
            </span>
          ) : undefined
        }
        actions={
          <button
            type="button"
            disabled={isReadOnly}
            onClick={openShareModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-semibold hover:opacity-95 transition-opacity duration-150 shadow-xs disabled:opacity-45 disabled:cursor-not-allowed"
          >
            {isReadOnly ? <Lock className="w-3.5 h-3.5" /> : <Upload className="w-3.5 h-3.5" />}
            Share Resource
          </button>
        }
      />

      {loadError && (
        <div
          role="alert"
          className="studio-card p-3.5 bg-danger/10 border-danger/30 text-danger text-xs font-medium"
        >
          {loadError}
        </div>
      )}

      {shareNotice && (
        <div className="studio-card p-3.5 bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs sm:text-sm flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          <span>{shareNotice}</span>
        </div>
      )}

      {/* Quick Studio Metrics */}
      {!isLoading && resources.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <StudioStatCard
            icon={<BookOpen className="w-4 h-4" />}
            iconClassName="bg-blue-500/12 text-blue-600 dark:text-blue-400"
            label="Library Items"
            value={totalCount || resources.length}
            hint={
              hasActiveFilters
                ? `${filtered.length} shown of ${totalCount || resources.length}`
                : "Verified student notes & links"
            }
          />
          <StudioStatCard
            icon={<Layers className="w-4 h-4" />}
            iconClassName="bg-indigo-500/12 text-indigo-600 dark:text-indigo-400"
            label="Courses Covered"
            value={uniqueCourseCount}
            hint={dept === "all" ? "Across all departments" : `Filtered by ${dept}`}
          />
          <StudioStatCard
            icon={<Download className="w-4 h-4" />}
            iconClassName="bg-amber-500/12 text-amber-600 dark:text-amber-400"
            label="Total Opens"
            value={totalDownloads.toLocaleString()}
            hint="Direct Drive, PDF & GitHub access"
          />
        </div>
      )}

      {/* Search & Category Filters Toolbar */}
      <StudioToolbar className="flex-col items-stretch sm:flex-col sm:items-stretch gap-3 p-3.5 sm:p-4">
        <div className="flex flex-col sm:flex-row gap-2.5 w-full">
          <div className="relative flex-1 min-w-0">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search resources by title, course code, or topic..."
              className="studio-input w-full pl-10 pr-4 py-2 text-base sm:text-sm"
            />
          </div>
          <select
            aria-label="Filter by department"
            value={dept}
            onChange={(e) => setDept(e.target.value)}
            className="studio-input min-w-0 px-3.5 py-2 text-base sm:text-sm sm:w-48"
          >
            <option value="all">All Departments</option>
            {SEU_DEPARTMENTS.map((d) => (
              <option key={d.code} value={d.code}>
                {d.code}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {RESOURCE_TYPES.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setTypeFilter(item.key)}
                className={`px-3 py-1 rounded-xl text-xs font-semibold border transition-colors duration-150 ${
                  typeFilter === item.key
                    ? "bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 border-amber-400 shadow-xs"
                    : "bg-bg-input border-border/80 text-text-secondary hover:text-text-primary hover:border-border-hover"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border border-border/80 bg-bg-card text-xs font-medium text-text-secondary hover:text-text-primary hover:border-border-hover transition-colors duration-150"
            >
              <RotateCcw className="w-3 h-3" />
              Reset filters
            </button>
          )}
        </div>
      </StudioToolbar>

      {/* Resource Cards */}
      {isLoading ? (
        <div className="space-y-3 animate-pulse" aria-busy="true" aria-label="Loading resources">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div key={idx} className="studio-card p-4 flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-bg-input flex-shrink-0" />
              <div className="flex-1 min-w-0 space-y-2">
                <div className="h-4 w-2/3 rounded bg-bg-input" />
                <div className="h-3 w-1/2 rounded bg-bg-input" />
                <div className="flex gap-2">
                  <div className="h-4 w-16 rounded bg-bg-input" />
                  <div className="h-4 w-12 rounded bg-bg-input" />
                </div>
              </div>
              <div className="w-20 h-9 rounded-xl bg-bg-input flex-shrink-0" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <StudioEmptyState
          icon={<BookOpen className="w-6 h-6" />}
          iconAccent="from-blue-400 to-indigo-500"
          title={hasActiveFilters ? "No matching study resources" : "No study resources yet"}
          description={
            hasActiveFilters
              ? "Try broadening your search query, choosing another department, or switching to All Types."
              : "Share helpful lecture slides, lab sheets, or Google Drive folders to help fellow SEU students."
          }
          action={
            hasActiveFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-primary transition-colors duration-150"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Clear Filters
              </button>
            ) : !isReadOnly ? (
              <button
                type="button"
                onClick={openShareModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-semibold hover:opacity-95 transition-opacity duration-150"
              >
                <Upload className="w-3.5 h-3.5" />
                Share First Resource
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((resource, i) => {
            const typeMeta = getFileTypeMeta(resource.type);
            const isCopied = copiedId === resource.id;
            return (
              <motion.article
                key={resource.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.16,
                  delay: Math.min(i * 0.025, 0.18),
                  ease: [0.23, 1, 0.32, 1],
                }}
                className="studio-card studio-card-interactive p-4 flex flex-col sm:flex-row sm:items-center gap-3.5"
              >
                <div className="flex items-start gap-3.5 flex-1 min-w-0">
                  <div
                    className={`w-11 h-11 rounded-xl border flex items-center justify-center flex-shrink-0 ${typeMeta.tileClass}`}
                  >
                    {typeMeta.icon}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-bold text-sm sm:text-[15px] text-text-primary leading-snug line-clamp-2 sm:truncate break-words">
                      {resource.title}
                    </h3>
                    {resource.description && (
                      <p className="text-xs text-text-secondary line-clamp-2 sm:truncate mt-0.5 leading-relaxed">
                        {resource.description}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-1.5 mt-2 text-[11px] text-text-muted">
                      <span className="px-2 py-0.5 rounded-lg bg-blue-500/12 border border-blue-500/25 text-blue-700 dark:text-blue-300 font-mono font-semibold max-w-full truncate">
                        {resource.course}
                      </span>
                      {resource.department && resource.department !== "General" && (
                        <span className="px-2 py-0.5 rounded-lg bg-bg-input border border-border/80 text-text-secondary font-medium">
                          {resource.department}
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded-lg border font-semibold ${typeMeta.pillClass}`}
                      >
                        {typeMeta.label}
                      </span>
                      {resource.rating > 0 && (
                        <span className="inline-flex items-center gap-0.5 font-mono tabular-nums pl-1">
                          <Star className="w-3 h-3 fill-accent text-accent" />
                          {resource.rating.toFixed(1)}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums pl-1">
                        <Download className="w-3 h-3" />
                        {resource.downloads}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2.5 sm:pt-0 border-t sm:border-t-0 border-border/70 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCopyLink(resource)}
                    aria-label={`Copy link for ${resource.title}`}
                    title="Copy share link"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-bg-card border border-border/80 hover:border-border-hover text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors duration-150"
                  >
                    {isCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-success" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Share2 className="w-3.5 h-3.5" />
                        Share
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownload(resource.id, resource.url)}
                    aria-label={`Open ${resource.title}`}
                    title="Open resource"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-semibold hover:opacity-95 transition-opacity duration-150"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open
                  </button>
                </div>
              </motion.article>
            );
          })}

          {nextCursor && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => void fetchResources({ cursor: nextCursor, append: true })}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-border/80 bg-bg-card hover:border-border-hover text-xs font-semibold text-text-primary transition-colors duration-150 disabled:opacity-50"
              >
                {loadingMore ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Loading more resources...
                  </>
                ) : (
                  <>
                    Load more resources
                    {totalCount > resources.length && (
                      <span className="font-mono tabular-nums text-text-muted">
                        ({resources.length} / {totalCount})
                      </span>
                    )}
                  </>
                )}
              </button>
            </div>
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
            transition={{ duration: 0.15 }}
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/65 backdrop-blur-sm modal-safe"
            onClick={() => !isSubmitting && setShowShareModal(false)}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Share Study Resource"
              initial={{ scale: 0.97, opacity: 0, y: 6 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.97, opacity: 0, y: 6 }}
              transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="modal-surface w-full max-w-md max-h-[90dvh] flex flex-col overflow-hidden"
            >
              <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 sm:py-4 border-b border-border/80 bg-bg-sidebar/50 flex-shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-400 to-indigo-500 text-slate-950 flex items-center justify-center flex-shrink-0">
                    <Upload className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-bold text-text-primary leading-tight">
                      Share Study Resource
                    </h2>
                    <p className="text-[11px] text-text-muted">
                      Contribute notes, slides, or verified reference links
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => !isSubmitting && setShowShareModal(false)}
                  aria-label="Close share resource modal"
                  className="p-1.5 rounded-xl text-text-muted hover:text-text-primary hover:bg-bg-card transition-colors duration-150"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4">
                {shareError && (
                  <div className="p-3 rounded-xl bg-danger/10 border border-danger/25 text-danger text-xs font-medium">
                    {shareError}
                  </div>
                )}

                <form onSubmit={handleShareSubmit} className="space-y-3.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                      Title *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={3}
                      maxLength={150}
                      value={form.title}
                      onChange={(e) => setForm({ ...form, title: e.target.value })}
                      placeholder="e.g. CSE 203 Midterm Past Papers (2023-2025)"
                      className="studio-input w-full min-w-0 max-w-full px-3.5 py-2 text-base sm:text-sm"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="min-w-0">
                      <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                        Course Code
                      </label>
                      <input
                        type="text"
                        maxLength={20}
                        value={form.courseCode}
                        onChange={(e) => setForm({ ...form, courseCode: e.target.value })}
                        placeholder="CSE 203"
                        className="studio-input w-full min-w-0 max-w-full px-3.5 py-2 font-mono uppercase text-base sm:text-sm"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                        Department
                      </label>
                      <select
                        value={form.departmentCode}
                        onChange={(e) => setForm({ ...form, departmentCode: e.target.value })}
                        className="studio-input w-full min-w-0 max-w-full px-3.5 py-2 text-base sm:text-sm"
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
                      <label className="block text-[11px] font-semibold text-text-secondary mb-1">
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
                        className="studio-input w-full min-w-0 max-w-full px-3 py-2 text-base sm:text-sm"
                      >
                        <option value="pdf">PDF</option>
                        <option value="doc">Slides/Doc</option>
                        <option value="video">Video</option>
                        <option value="link">Link</option>
                      </select>
                    </div>
                    <div className="sm:col-span-3 min-w-0">
                      <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                        Resource Link (Drive / GitHub / URL) *
                      </label>
                      <input
                        type="url"
                        required
                        maxLength={2000}
                        pattern="https://.*"
                        title="Please enter a valid https:// URL"
                        value={form.fileUrl}
                        onChange={(e) => setForm({ ...form, fileUrl: e.target.value })}
                        placeholder="https://drive.google.com/..."
                        className="studio-input w-full min-w-0 max-w-full px-3.5 py-2 text-base sm:text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                      Description
                    </label>
                    <textarea
                      rows={2}
                      maxLength={1000}
                      value={form.description}
                      onChange={(e) => setForm({ ...form, description: e.target.value })}
                      placeholder="Brief summary of topics covered..."
                      className="studio-input w-full min-w-0 max-w-full px-3.5 py-2 text-base sm:text-sm resize-none leading-relaxed"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting || isReadOnly}
                    className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 hover:opacity-95 transition-opacity duration-150 disabled:opacity-50"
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
