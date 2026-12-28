"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FileText,
  Upload,
  Search,
  FolderOpen,
  Download,
  ExternalLink,
  Trash2,
  X,
  Image as ImageIcon,
  Loader2,
  Plus,
  User,
  Eye,
  Sparkles,
  BookOpen,
  Lock,
  Info,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";
import { usePageOverride, useUiConfig } from "@/components/studio/StudioContext";
import {
  StudioEmptyState,
  StudioPageHeader,
  StudioStatCard,
  StudioToolbar,
} from "@/components/studio/StudioUI";
import { SEU_DEPARTMENTS } from "@/lib/constants";
import { getCurrentSeuSemester } from "@/lib/timezone";
import { stripCourseSectionSuffix } from "@/lib/course-faculty-utils";
import { acquireBodyScrollLock } from "@/lib/scroll-lock";
import {
  deleteQuestionPaper,
  getQuestionPapers,
  trackExternalQuestionClick,
  type QuestionPaperItem,
} from "./actions";

const EXAM_TYPES = ["All", "Midterm", "Final", "Quiz", "Lab Exam"] as const;
const MAX_SINGLE_FILE_BYTES = 2_500_000;
const MAX_TOTAL_UPLOAD_BYTES = 4_000_000;
const PAGE_SIZE = 40;
const ALLOWED_UPLOAD_MIMES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
]);
const ALLOWED_UPLOAD_EXTS = new Set([".pdf", ".jpg", ".jpeg", ".png", ".webp"]);

function isAllowedUploadFile(file: File): boolean {
  if (file.type) {
    return ALLOWED_UPLOAD_MIMES.has(file.type.toLowerCase());
  }
  const dotIdx = file.name.lastIndexOf(".");
  if (dotIdx < 0) return false;
  return ALLOWED_UPLOAD_EXTS.has(file.name.slice(dotIdx).toLowerCase());
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getExamTypeBadgeClass(examType: string): string {
  switch (examType) {
    case "Final":
      return "bg-rose-500/12 border-rose-500/25 text-rose-700 dark:text-rose-300";
    case "Midterm":
      return "bg-amber-500/12 border-amber-500/25 text-amber-700 dark:text-amber-300";
    case "Quiz":
      return "bg-sky-500/12 border-sky-500/25 text-sky-700 dark:text-sky-300";
    case "Lab Exam":
      return "bg-violet-500/12 border-violet-500/25 text-violet-700 dark:text-violet-300";
    default:
      return "bg-bg-input border-border/80 text-text-secondary";
  }
}

export default function QuestionBankPage() {
  const ui = useUiConfig();
  const page = usePageOverride("/dashboard/question-bank");
  const isReadOnly = page.isReadOnlyForUser;
  const maxUploadFiles = Math.max(1, Math.min(10, ui.modules.questionBank.maxFilesPerSubmission));
  const uploadNotice = ui.modules.questionBank.uploadNotice?.trim() || "";

  const [papers, setPapers] = useState<QuestionPaperItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [knownSemesters, setKnownSemesters] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [selectedDept, setSelectedDept] = useState("ALL");
  const [selectedSemester, setSelectedSemester] = useState("ALL");
  const [selectedExamType, setSelectedExamType] = useState<(typeof EXAM_TYPES)[number]>("All");
  const [selectedCourseFolder, setSelectedCourseFolder] = useState<string>("ALL");
  const reqSeqRef = useRef(0);

  // Upload modal
  const [showUpload, setShowUpload] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const defaultSemester = useMemo(() => getCurrentSeuSemester(), []);
  const [form, setForm] = useState({
    courseCode: "",
    courseTitle: "",
    departmentCode: "",
    facultyName: "",
    facultyInitials: "",
    examType: "Midterm",
    semester: defaultSemester,
    title: "",
    notes: "",
    externalUrl: "",
  });

  // Preview modal
  const [previewPaper, setPreviewPaper] = useState<QuestionPaperItem | null>(null);

  useEffect(() => {
    if (!previewPaper && !showUpload) return;
    const releaseLock = acquireBodyScrollLock();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (previewPaper) setPreviewPaper(null);
        else if (!uploading) setShowUpload(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      releaseLock();
    };
  }, [previewPaper, showUpload, uploading]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  const fetchPapers = useCallback(
    async (opts?: { cursor?: string | null; append?: boolean }) => {
      const seq = ++reqSeqRef.current;
      const isAppend = Boolean(opts?.append && opts?.cursor);
      if (isAppend) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }
      try {
        const res = await getQuestionPapers({
          query: debouncedQuery || undefined,
          departmentCode: selectedDept,
          examType: selectedExamType,
          semester: selectedSemester,
          cursor: isAppend ? (opts?.cursor ?? undefined) : undefined,
          limit: PAGE_SIZE,
        });
        if (seq !== reqSeqRef.current) return;
        if (res.error) setError(res.error);
        else setError("");
        setNextCursor(res.nextCursor ?? null);
        setTotalCount(res.totalCount ?? res.data.length);
        setPapers((prev) => {
          if (!isAppend) return res.data;
          const seen = new Set(prev.map((p) => p.id));
          return [...prev, ...res.data.filter((p) => !seen.has(p.id))];
        });
        setKnownSemesters((prev) => {
          const next = new Set(prev);
          for (const p of res.data) {
            if (p.semester.trim()) next.add(p.semester.trim());
          }
          return [...next].sort((a, b) => b.localeCompare(a));
        });
      } catch {
        if (seq === reqSeqRef.current) {
          setError("Could not load Question Bank.");
        }
      } finally {
        if (seq === reqSeqRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [debouncedQuery, selectedDept, selectedExamType, selectedSemester]
  );

  useEffect(() => {
    const t = window.setTimeout(() => {
      void fetchPapers();
    }, 0);
    return () => window.clearTimeout(t);
  }, [fetchPapers]);

  // Unique semesters for filter dropdown (accumulated so selecting one doesn't hide others)
  const availableSemesters = useMemo(() => {
    const set = new Set<string>(knownSemesters);
    for (const p of papers) {
      if (p.semester.trim()) set.add(p.semester.trim());
    }
    return [...set].sort((a, b) => b.localeCompare(a));
  }, [knownSemesters, papers]);

  // Course folder counts (sorted by most papers)
  const courseFolders = useMemo(() => {
    const map = new Map<string, { code: string; count: number; title: string | null }>();
    for (const p of papers) {
      if (selectedDept !== "ALL" && p.departmentCode !== selectedDept) continue;
      if (selectedSemester !== "ALL" && p.semester !== selectedSemester) continue;
      const prev = map.get(p.courseCode);
      if (prev) {
        prev.count++;
        if (!prev.title && p.courseTitle) prev.title = p.courseTitle;
      } else {
        map.set(p.courseCode, { code: p.courseCode, count: 1, title: p.courseTitle });
      }
    }
    return [...map.values()].sort((a, b) => b.count - a.count || a.code.localeCompare(b.code));
  }, [papers, selectedDept, selectedSemester]);

  const totalDownloads = useMemo(
    () => papers.reduce((sum, p) => sum + p.downloads, 0),
    [papers]
  );

  const hasActiveFilters =
    query.trim() !== "" ||
    selectedDept !== "ALL" ||
    selectedSemester !== "ALL" ||
    selectedExamType !== "All" ||
    selectedCourseFolder !== "ALL";

  const clearFilters = () => {
    setQuery("");
    setSelectedDept("ALL");
    setSelectedSemester("ALL");
    setSelectedExamType("All");
    setSelectedCourseFolder("ALL");
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const compactQ = stripCourseSectionSuffix(q).toLowerCase().replace(/[^a-z0-9]/g, "");
    return papers.filter((p) => {
      if (selectedDept !== "ALL" && p.departmentCode !== selectedDept) return false;
      if (selectedSemester !== "ALL" && p.semester !== selectedSemester) return false;
      if (selectedExamType !== "All" && p.examType !== selectedExamType) return false;
      if (selectedCourseFolder !== "ALL" && p.courseCode !== selectedCourseFolder) return false;
      if (!q) return true;
      return (
        p.courseCode.toLowerCase().includes(compactQ || q) ||
        (p.courseTitle || "").toLowerCase().includes(q) ||
        p.title.toLowerCase().includes(q) ||
        (p.facultyName || "").toLowerCase().includes(q) ||
        (p.facultyInitials || "").toLowerCase().includes(q) ||
        p.semester.toLowerCase().includes(q)
      );
    });
  }, [papers, query, selectedDept, selectedSemester, selectedExamType, selectedCourseFolder]);

  const openUploadModal = () => {
    if (isReadOnly) {
      toast.error("Question Bank is currently set to read-only by Campus Admin.");
      return;
    }
    setShowUpload(true);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (picked.length === 0 || isReadOnly) return;

    const accepted: File[] = [...files];
    let totalBytes = accepted.reduce((sum, f) => sum + f.size, 0);
    const warnings: string[] = [];

    for (const f of picked) {
      if (!isAllowedUploadFile(f)) {
        warnings.push(
          `Unsupported file type for "${f.name}" — only PDF, JPG, PNG, or WebP files are allowed.`
        );
        continue;
      }
      if (accepted.length >= maxUploadFiles) {
        warnings.push(
          `Maximum ${maxUploadFiles} file${maxUploadFiles === 1 ? "" : "s"} allowed per question paper.`
        );
        break;
      }
      if (f.size > MAX_SINGLE_FILE_BYTES) {
        warnings.push(`"${f.name}" exceeds 2.5 MB per-file limit.`);
        continue;
      }
      if (totalBytes + f.size > MAX_TOTAL_UPLOAD_BYTES) {
        warnings.push("Total size exceeds 4 MB — share a Google Drive link for larger sets.");
        continue;
      }
      accepted.push(f);
      totalBytes += f.size;
    }

    if (warnings.length > 0) {
      toast.error(warnings[0]);
    }
    setFiles(accepted);
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) {
      toast.error("Question Bank is currently set to read-only by Campus Admin.");
      return;
    }
    if (!form.courseCode.trim()) {
      toast.error("Course code is required (e.g. CSE261).");
      return;
    }
    if (files.length === 0 && !form.externalUrl.trim()) {
      toast.error(
        `Attach 1–${maxUploadFiles} image/PDF file${maxUploadFiles === 1 ? "" : "s"} or paste a Google Drive/PDF link.`
      );
      return;
    }
    if (files.length > maxUploadFiles) {
      toast.error(
        `Maximum ${maxUploadFiles} file${maxUploadFiles === 1 ? "" : "s"} allowed per submission.`
      );
      return;
    }

    setUploading(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, v));
      for (const f of files) {
        fd.append("files", f);
      }

      const res = await fetch("/api/question-bank/upload", {
        method: "POST",
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Upload failed.");
        return;
      }
      toast.success("Question paper uploaded to SEU Question Bank!");
      setShowUpload(false);
      setFiles([]);
      setForm({
        courseCode: "",
        courseTitle: "",
        departmentCode: "",
        facultyName: "",
        facultyInitials: "",
        examType: "Midterm",
        semester: defaultSemester,
        title: "",
        notes: "",
        externalUrl: "",
      });
      await fetchPapers();
    } catch {
      toast.error("Network error while uploading question paper.");
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (paper: QuestionPaperItem) => {
    if (isReadOnly) {
      toast.error("Question Bank is currently set to read-only by Campus Admin.");
      return;
    }
    if (
      typeof window !== "undefined" &&
      !window.confirm(`Permanently delete "${paper.title}" from Question Bank?`)
    ) {
      return;
    }
    const res = await deleteQuestionPaper(paper.id);
    if (!res.ok) {
      toast.error(res.error || "Could not delete paper.");
      return;
    }
    setPapers((prev) => prev.filter((p) => p.id !== paper.id));
    setTotalCount((c) => Math.max(0, c - 1));
    if (previewPaper?.id === paper.id) setPreviewPaper(null);
    toast.info(`Removed "${paper.title}"`);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      {/* Unified Studio Header */}
      <StudioPageHeader
        routePath="/dashboard/question-bank"
        icon={<BookOpen className="w-5 h-5" />}
        iconAccent="from-emerald-400 to-teal-500"
        title="SEU Past Question Bank"
        subtitle="Browse and share Midterm, Final, Quiz, and Lab exam papers by course, semester & faculty."
        extraNotice={uploadNotice}
        statusPill={
          <span className="studio-pill text-[10px]">
            <Sparkles className="w-3 h-3 text-emerald-500 dark:text-emerald-400" />
            Zero Paywalls
          </span>
        }
        actions={
          <button
            type="button"
            disabled={isReadOnly}
            onClick={openUploadModal}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-semibold hover:opacity-95 transition-opacity duration-150 whitespace-nowrap shadow-xs disabled:opacity-45 disabled:cursor-not-allowed"
          >
            {isReadOnly ? <Lock className="w-3.5 h-3.5" /> : <Upload className="w-3.5 h-3.5" />}
            Upload Paper
          </button>
        }
      />

      {error && (
        <div
          role="alert"
          className="studio-card p-3.5 bg-danger/10 border-danger/30 text-danger text-xs font-medium"
        >
          {error}
        </div>
      )}

      {/* Quick Studio Metrics */}
      {!loading && papers.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <StudioStatCard
            icon={<FileText className="w-4 h-4" />}
            iconClassName="bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
            label="Published Papers"
            value={totalCount || papers.length}
            hint={
              hasActiveFilters
                ? `${filtered.length} shown of ${totalCount || papers.length}`
                : "Free community archive"
            }
          />
          <StudioStatCard
            icon={<FolderOpen className="w-4 h-4" />}
            iconClassName="bg-amber-500/12 text-amber-600 dark:text-amber-400"
            label="Course Folders"
            value={courseFolders.length}
            hint={availableSemesters[0] ? `Latest: ${availableSemesters[0]}` : "Across SEU departments"}
          />
          <StudioStatCard
            icon={<Download className="w-4 h-4" />}
            iconClassName="bg-sky-500/12 text-sky-600 dark:text-sky-400"
            label="Total Downloads"
            value={totalDownloads.toLocaleString()}
            hint={`Up to ${maxUploadFiles} file${maxUploadFiles === 1 ? "" : "s"} / upload`}
          />
        </div>
      )}

      {/* Search, Department, Semester & Exam Type Filter Bar */}
      <StudioToolbar className="flex-col items-stretch sm:flex-col sm:items-stretch gap-3 p-3.5 sm:p-4">
        <div className="flex flex-col md:flex-row gap-2.5 w-full">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search course (CSE261, MAT1303), faculty name/initials, or title..."
              className="studio-input w-full pl-10 pr-4 py-2 text-base sm:text-sm"
            />
          </div>
          <div className="grid grid-cols-2 md:flex items-center gap-2">
            <select
              aria-label="Filter by department"
              value={selectedDept}
              onChange={(e) => {
                setSelectedDept(e.target.value);
                setSelectedCourseFolder("ALL");
              }}
              className="studio-input min-w-0 px-3 py-2 text-base sm:text-sm"
            >
              <option value="ALL">All Departments</option>
              {SEU_DEPARTMENTS.map((d) => (
                <option key={d.code} value={d.code}>
                  {d.code}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by semester"
              value={selectedSemester}
              onChange={(e) => {
                setSelectedSemester(e.target.value);
                setSelectedCourseFolder("ALL");
              }}
              className="studio-input min-w-0 px-3 py-2 text-base sm:text-sm"
            >
              <option value="ALL">All Semesters</option>
              {availableSemesters.map((sem) => (
                <option key={sem} value={sem}>
                  {sem}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {EXAM_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setSelectedExamType(type)}
                className={`px-3 py-1 rounded-xl text-xs font-semibold border transition-colors duration-150 ${
                  selectedExamType === type
                    ? "bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 border-amber-400 shadow-xs"
                    : "bg-bg-input border-border/80 text-text-secondary hover:text-text-primary hover:border-border-hover"
                }`}
              >
                {type}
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

      {/* Course Folders Strip */}
      {courseFolders.length > 0 && (
        <div className="studio-card p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-text-muted flex items-center gap-1.5">
              <FolderOpen className="w-3.5 h-3.5 text-emerald-500 dark:text-emerald-400" />
              Course Folders
              <span className="font-mono tabular-nums text-text-secondary">
                ({courseFolders.length})
              </span>
            </p>
            {selectedCourseFolder !== "ALL" && (
              <button
                type="button"
                onClick={() => setSelectedCourseFolder("ALL")}
                className="text-[11px] font-semibold text-accent hover:opacity-80 transition-opacity duration-150"
              >
                Show all courses
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedCourseFolder("ALL")}
              className={`px-2.5 py-1 rounded-xl text-xs font-semibold border transition-colors duration-150 ${
                selectedCourseFolder === "ALL"
                  ? "bg-accent/15 text-accent border-accent/40"
                  : "bg-bg-input border-border/80 text-text-secondary hover:text-text-primary hover:border-border-hover"
              }`}
            >
              All{" "}
              <span className="font-mono tabular-nums opacity-80">
                ({courseFolders.reduce((sum, folder) => sum + folder.count, 0)})
              </span>
            </button>
            {courseFolders.slice(0, 24).map((folder) => (
              <button
                key={folder.code}
                type="button"
                onClick={() =>
                  setSelectedCourseFolder((cur) => (cur === folder.code ? "ALL" : folder.code))
                }
                title={folder.title || folder.code}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-mono tabular-nums font-semibold border transition-colors duration-150 ${
                  selectedCourseFolder === folder.code
                    ? "bg-accent/15 text-accent border-accent/40"
                    : "bg-bg-input border-border/80 text-text-secondary hover:text-text-primary hover:border-border-hover"
                }`}
              >
                <FolderOpen className="w-3 h-3 text-emerald-500 dark:text-emerald-400" />
                {folder.code}
                <span className="text-[10px] opacity-75">({folder.count})</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Papers List */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-pulse" aria-busy="true">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="studio-card p-5 space-y-3">
              <div className="flex gap-2">
                <div className="h-5 w-16 rounded-md bg-bg-input" />
                <div className="h-5 w-16 rounded-md bg-bg-input" />
                <div className="h-5 w-20 rounded-md bg-bg-input" />
              </div>
              <div className="h-4 w-3/4 rounded bg-bg-input" />
              <div className="h-3 w-1/2 rounded bg-bg-input" />
              <div className="pt-3 border-t border-border/60 flex gap-2">
                <div className="h-8 w-28 rounded-xl bg-bg-input" />
              </div>
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <StudioEmptyState
          icon={<FileText className="w-6 h-6" />}
          iconAccent="from-emerald-400 to-teal-500"
          title={hasActiveFilters ? "No matching question papers" : "No question papers yet"}
          description={
            hasActiveFilters
              ? "Try clearing your search or adjusting the department, semester, or exam type filter."
              : "Be the first to share a Midterm or Final paper (multiple photos or a full PDF) — every student benefits with zero coin fees."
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
                onClick={openUploadModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-semibold hover:opacity-95 transition-opacity duration-150"
              >
                <Plus className="w-4 h-4" /> Upload First Paper
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filtered.map((paper) => (
              <article
                key={paper.id}
                className="studio-card studio-card-interactive p-4 sm:p-5 flex flex-col justify-between gap-3.5"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2.5 py-0.5 rounded-lg bg-emerald-500/12 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 font-mono text-xs font-bold">
                        {paper.courseCode}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-lg border text-[11px] font-semibold ${getExamTypeBadgeClass(paper.examType)}`}
                      >
                        {paper.examType}
                      </span>
                      <span className="px-2 py-0.5 rounded-lg bg-bg-input border border-border/80 text-[11px] font-medium text-text-muted">
                        {paper.semester}
                      </span>
                    </div>
                    {paper.canDelete && !isReadOnly && (
                      <button
                        type="button"
                        onClick={() => handleDelete(paper)}
                        aria-label={`Delete ${paper.title}`}
                        className="p-1.5 rounded-lg text-text-muted hover:text-danger hover:bg-danger/10 transition-colors duration-150"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div>
                    <h2 className="text-sm sm:text-base font-bold text-text-primary leading-snug">
                      {paper.title}
                    </h2>
                    {paper.courseTitle && (
                      <p className="text-xs text-text-muted mt-0.5">{paper.courseTitle}</p>
                    )}
                  </div>

                  {(paper.facultyName || paper.facultyInitials) && (
                    <p className="text-xs text-text-secondary flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-accent flex-shrink-0" />
                      <span className="truncate">
                        {paper.facultyName || paper.facultyInitials}
                      </span>
                      {paper.facultyName && paper.facultyInitials && (
                        <span className="font-mono text-[11px] px-1.5 py-0.25 rounded bg-accent/10 text-accent font-semibold flex-shrink-0">
                          {paper.facultyInitials}
                        </span>
                      )}
                    </p>
                  )}

                  {paper.notes && (
                    <p className="text-xs text-text-secondary line-clamp-2 leading-relaxed">
                      {paper.notes}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-text-muted pt-0.5">
                    <span>By {paper.uploaderName}</span>
                    <span className="font-mono tabular-nums">· {paper.createdAt}</span>
                    <span className="font-mono tabular-nums">
                      · {paper.downloads} download{paper.downloads === 1 ? "" : "s"}
                    </span>
                    {paper.files.length > 0 && (
                      <span className="font-mono tabular-nums">
                        · {paper.files.length} file{paper.files.length === 1 ? "" : "s"}
                      </span>
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-border/80 flex flex-wrap items-center gap-2">
                  {paper.files.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setPreviewPaper(paper)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-semibold hover:opacity-95 transition-opacity duration-150"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      View Files{" "}
                      <span className="font-mono tabular-nums">({paper.files.length})</span>
                    </button>
                  )}
                  {paper.externalUrl && /^https:\/\//i.test(paper.externalUrl) && (
                    <a
                      href={paper.externalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => void trackExternalQuestionClick(paper.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border/80 bg-bg-card hover:border-border-hover text-xs font-semibold text-text-primary transition-colors duration-150"
                    >
                      Open Drive / Link <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </article>
            ))}
          </div>

          {nextCursor && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => void fetchPapers({ cursor: nextCursor, append: true })}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-border/80 bg-bg-card hover:border-border-hover text-xs font-semibold text-text-primary transition-colors duration-150 disabled:opacity-50"
              >
                {loadingMore ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Loading more papers...
                  </>
                ) : (
                  <>
                    Load more papers
                    {totalCount > papers.length && (
                      <span className="font-mono tabular-nums text-text-muted">
                        ({papers.length} / {totalCount})
                      </span>
                    )}
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      )}

      {/* File Preview Modal */}
      {previewPaper && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 backdrop-blur-sm modal-safe"
          onClick={() => setPreviewPaper(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={previewPaper.title}
            onClick={(e) => e.stopPropagation()}
            className="modal-surface w-full max-w-3xl max-h-[90dvh] flex flex-col overflow-hidden"
          >
            <div className="flex items-start justify-between gap-3 px-4 py-3.5 sm:px-5 sm:py-4 border-b border-border/80 bg-bg-sidebar/50">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded-lg bg-emerald-500/12 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 font-mono text-xs font-bold">
                    {previewPaper.courseCode}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-lg border text-[11px] font-semibold ${getExamTypeBadgeClass(previewPaper.examType)}`}
                  >
                    {previewPaper.examType}
                  </span>
                  <span className="text-xs text-text-muted">{previewPaper.semester}</span>
                </div>
                <h3 className="text-sm sm:text-base font-bold text-text-primary mt-1.5 leading-snug">
                  {previewPaper.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewPaper(null)}
                aria-label="Close preview"
                className="p-2 rounded-xl text-text-muted hover:text-text-primary hover:bg-bg-card transition-colors duration-150 flex-shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4 bg-bg-sidebar/30">
              {previewPaper.files.map((f, idx) => {
                const isPdf = f.mimeType === "application/pdf";
                const inlineUrl = `/api/question-bank/file/${f.id}`;
                const dlUrl = `/api/question-bank/file/${f.id}?download=1`;
                return (
                  <div key={f.id} className="studio-card overflow-hidden">
                    <div className="px-3.5 py-2.5 border-b border-border/80 bg-bg-sidebar/50 flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-text-primary truncate flex items-center gap-1.5">
                        {isPdf ? (
                          <FileText className="w-3.5 h-3.5 text-rose-500 flex-shrink-0" />
                        ) : (
                          <ImageIcon className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" />
                        )}
                        <span className="truncate">
                          Page {idx + 1}: {f.fileName}
                        </span>
                        <span className="font-mono tabular-nums text-[11px] text-text-muted flex-shrink-0">
                          ({formatBytes(f.sizeBytes)})
                        </span>
                      </span>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        {isPdf && (
                          <a
                            href={inlineUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border border-border/80 bg-bg-card text-text-primary hover:border-border-hover text-[11px] font-semibold transition-colors duration-150"
                          >
                            Open PDF <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                        <a
                          href={dlUrl}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-[11px] font-semibold hover:opacity-95 transition-opacity duration-150"
                        >
                          <Download className="w-3 h-3" /> Download
                        </a>
                      </div>
                    </div>
                    {isPdf ? (
                      <iframe
                        src={inlineUrl}
                        title={f.fileName}
                        className="w-full h-[55dvh] bg-white"
                      />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={inlineUrl}
                        alt={f.fileName}
                        className="w-full max-h-[65dvh] object-contain bg-bg-input"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Upload Modal */}
      {showUpload && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 backdrop-blur-sm modal-safe"
          onClick={() => !uploading && setShowUpload(false)}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-label="Upload Past Question Paper"
            onSubmit={handleUpload}
            onClick={(e) => e.stopPropagation()}
            className="modal-surface w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5 sm:py-4 border-b border-border/80 bg-bg-sidebar/50">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-400 to-teal-500 text-slate-950 flex items-center justify-center flex-shrink-0">
                  <Upload className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-bold text-text-primary leading-tight">
                    Upload Past Question Paper
                  </h2>
                  <p className="text-[11px] text-text-muted">
                    Up to{" "}
                    <span className="font-mono tabular-nums font-semibold">
                      {maxUploadFiles}
                    </span>{" "}
                    file{maxUploadFiles === 1 ? "" : "s"} · PDF, JPG, PNG, WebP
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !uploading && setShowUpload(false)}
                aria-label="Close upload modal"
                className="p-1.5 rounded-xl text-text-muted hover:text-text-primary hover:bg-bg-card transition-colors duration-150"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-3.5 text-xs">
              {uploadNotice && (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-xs flex items-start gap-2">
                  <Info className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
                  <span className="leading-snug">{uploadNotice}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-[11px] font-semibold text-text-secondary">
                    Course Code *
                  </span>
                  <input
                    type="text"
                    required
                    value={form.courseCode}
                    onChange={(e) => setForm((p) => ({ ...p, courseCode: e.target.value }))}
                    placeholder="CSE261"
                    className="studio-input mt-1 w-full px-3 py-2 font-mono uppercase text-base sm:text-xs"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-semibold text-text-secondary">Exam Type</span>
                  <select
                    value={form.examType}
                    onChange={(e) => setForm((p) => ({ ...p, examType: e.target.value }))}
                    className="studio-input mt-1 w-full px-3 py-2 text-base sm:text-xs"
                  >
                    <option value="Midterm">Midterm</option>
                    <option value="Final">Final</option>
                    <option value="Quiz">Quiz</option>
                    <option value="Lab Exam">Lab Exam</option>
                  </select>
                </label>
              </div>

              <label className="block">
                <span className="text-[11px] font-semibold text-text-secondary">
                  Course Title (Optional)
                </span>
                <input
                  type="text"
                  maxLength={120}
                  value={form.courseTitle}
                  onChange={(e) => setForm((p) => ({ ...p, courseTitle: e.target.value }))}
                  placeholder="e.g. Numerical Methods"
                  className="studio-input mt-1 w-full px-3 py-2 text-base sm:text-xs"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-[11px] font-semibold text-text-secondary">Semester</span>
                  <input
                    type="text"
                    value={form.semester}
                    onChange={(e) => setForm((p) => ({ ...p, semester: e.target.value }))}
                    placeholder="Fall 2026"
                    className="studio-input mt-1 w-full px-3 py-2 text-base sm:text-xs"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-semibold text-text-secondary">
                    Department (Auto)
                  </span>
                  <select
                    value={form.departmentCode}
                    onChange={(e) => setForm((p) => ({ ...p, departmentCode: e.target.value }))}
                    className="studio-input mt-1 w-full px-3 py-2 text-base sm:text-xs"
                  >
                    <option value="">Auto-detect from code</option>
                    {SEU_DEPARTMENTS.map((d) => (
                      <option key={d.code} value={d.code}>
                        {d.code}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <label className="block col-span-2">
                  <span className="text-[11px] font-semibold text-text-secondary">
                    Faculty Full Name (Optional)
                  </span>
                  <input
                    type="text"
                    value={form.facultyName}
                    onChange={(e) => setForm((p) => ({ ...p, facultyName: e.target.value }))}
                    placeholder="e.g. Gazi Maliha Raisa Noor"
                    className="studio-input mt-1 w-full px-3 py-2 text-base sm:text-xs"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-semibold text-text-secondary">Initials</span>
                  <input
                    type="text"
                    value={form.facultyInitials}
                    onChange={(e) => setForm((p) => ({ ...p, facultyInitials: e.target.value }))}
                    placeholder="GMRN"
                    className="studio-input mt-1 w-full px-3 py-2 font-mono uppercase text-base sm:text-xs"
                  />
                </label>
              </div>

              <label className="block">
                <span className="text-[11px] font-semibold text-text-secondary">
                  Title (Optional)
                </span>
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="e.g. CSE261 Midterm Set A (Fall 2026)"
                  className="studio-input mt-1 w-full px-3 py-2 text-base sm:text-xs"
                />
              </label>

              {/* Multi-image & PDF Picker */}
              <div className="p-3.5 rounded-xl border border-dashed border-emerald-500/45 bg-emerald-500/5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-text-primary block">
                      Attach Multi-Image or PDF
                    </span>
                    <span className="text-[11px] text-text-muted font-mono tabular-nums">
                      {files.length} / {maxUploadFiles} file{maxUploadFiles === 1 ? "" : "s"} · 4 MB total max
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={files.length >= maxUploadFiles || isReadOnly}
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-semibold hover:opacity-95 transition-opacity duration-150 disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    Choose Files
                  </button>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="application/pdf,image/jpeg,image/png,image/webp"
                  onChange={handleFileSelect}
                  className="hidden"
                />
                {files.length > 0 && (
                  <ul className="space-y-1.5 pt-1">
                    {files.map((f, i) => (
                      <li
                        key={`${f.name}-${i}`}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-bg-card border border-border/80"
                      >
                        <span className="truncate text-text-primary flex items-center gap-1.5">
                          {f.type === "application/pdf" ? (
                            <FileText className="w-3.5 h-3.5 text-rose-500 flex-shrink-0" />
                          ) : (
                            <ImageIcon className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" />
                          )}
                          <span className="truncate">{f.name}</span>
                          <span className="font-mono tabular-nums text-[10px] text-text-muted flex-shrink-0">
                            ({formatBytes(f.size)})
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setFiles((prev) => prev.filter((_, idx) => idx !== i))}
                          aria-label={`Remove ${f.name}`}
                          className="p-1 rounded-lg text-text-muted hover:text-danger hover:bg-danger/10 transition-colors duration-150 flex-shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <label className="block">
                <span className="text-[11px] font-semibold text-text-secondary">
                  Or External Google Drive / PDF Link (Optional)
                </span>
                <input
                  type="url"
                  value={form.externalUrl}
                  onChange={(e) => setForm((p) => ({ ...p, externalUrl: e.target.value }))}
                  placeholder="https://drive.google.com/..."
                  className="studio-input mt-1 w-full px-3 py-2 text-base sm:text-xs"
                />
              </label>

              <label className="block">
                <span className="text-[11px] font-semibold text-text-secondary">
                  Notes / Hints (Optional)
                </span>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                  placeholder="Chapters covered, solved / unsolved, exam tips..."
                  className="studio-input mt-1 w-full px-3 py-2 text-base sm:text-xs leading-relaxed"
                />
              </label>
            </div>

            <div className="px-4 py-3.5 sm:px-5 border-t border-border/80 bg-bg-sidebar/50 flex justify-end gap-2">
              <button
                type="button"
                disabled={uploading}
                onClick={() => setShowUpload(false)}
                className="px-4 py-2 rounded-xl border border-border/80 bg-bg-card text-xs font-semibold text-text-secondary hover:text-text-primary hover:border-border-hover transition-colors duration-150"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={uploading || isReadOnly}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-semibold hover:opacity-95 transition-opacity duration-150 disabled:opacity-50"
              >
                {uploading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                {uploading ? "Uploading..." : "Publish Paper"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
