"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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
} from "lucide-react";
import { toast } from "sonner";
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
const MAX_UPLOAD_FILES = 6;
const MAX_SINGLE_FILE_BYTES = 2_500_000;
const MAX_TOTAL_UPLOAD_BYTES = 4_000_000;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function QuestionBankPage() {
  const [papers, setPapers] = useState<QuestionPaperItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [selectedDept, setSelectedDept] = useState("ALL");
  const [selectedExamType, setSelectedExamType] = useState<(typeof EXAM_TYPES)[number]>("All");
  const [selectedCourseFolder, setSelectedCourseFolder] = useState<string>("ALL");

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

  const loadPapers = async () => {
    const res = await getQuestionPapers();
    if (res.error) setError(res.error);
    else setError("");
    setPapers(res.data);
  };

  useEffect(() => {
    let cancelled = false;
    getQuestionPapers()
      .then((res) => {
        if (cancelled) return;
        if (res.error) setError(res.error);
        setPapers(res.data);
      })
      .catch(() => {
        if (!cancelled) setError("Could not load Question Bank.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Course folder counts (sorted by most papers)
  const courseFolders = useMemo(() => {
    const map = new Map<string, { code: string; count: number; title: string | null }>();
    for (const p of papers) {
      if (selectedDept !== "ALL" && p.departmentCode !== selectedDept) continue;
      const prev = map.get(p.courseCode);
      if (prev) {
        prev.count++;
        if (!prev.title && p.courseTitle) prev.title = p.courseTitle;
      } else {
        map.set(p.courseCode, { code: p.courseCode, count: 1, title: p.courseTitle });
      }
    }
    return [...map.values()].sort((a, b) => b.count - a.count || a.code.localeCompare(b.code));
  }, [papers, selectedDept]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const compactQ = stripCourseSectionSuffix(q).toLowerCase().replace(/[^a-z0-9]/g, "");
    return papers.filter((p) => {
      if (selectedDept !== "ALL" && p.departmentCode !== selectedDept) return false;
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
  }, [papers, query, selectedDept, selectedExamType, selectedCourseFolder]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (picked.length === 0) return;

    const accepted: File[] = [...files];
    let totalBytes = accepted.reduce((sum, f) => sum + f.size, 0);
    const warnings: string[] = [];

    for (const f of picked) {
      if (accepted.length >= MAX_UPLOAD_FILES) {
        warnings.push(`Maximum ${MAX_UPLOAD_FILES} files allowed per question paper.`);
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
    if (!form.courseCode.trim()) {
      toast.error("Course code is required (e.g. CSE261).");
      return;
    }
    if (files.length === 0 && !form.externalUrl.trim()) {
      toast.error("Attach 1–6 images/PDF files or paste a Google Drive/PDF link.");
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
      await loadPapers();
    } catch {
      toast.error("Network error while uploading question paper.");
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (paper: QuestionPaperItem) => {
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
    if (previewPaper?.id === paper.id) setPreviewPaper(null);
    toast.info(`Removed "${paper.title}"`);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent mb-1">
            <Sparkles className="w-3.5 h-3.5" /> Multi-Image &amp; PDF Uploads · Zero Coin Paywalls
          </span>
          <h1 className="text-2xl font-bold text-text-primary">SEU Past Question Bank</h1>
          <p className="text-sm text-text-secondary mt-0.5">
            Browse and share Midterm, Final, Quiz, and Lab questions by course &amp; faculty.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowUpload(true)}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold hover:opacity-95 self-start sm:self-auto whitespace-nowrap"
        >
          <Upload className="w-4 h-4" />
          Upload Question Paper
        </button>
      </div>

      {error && (
        <div role="alert" className="p-3.5 rounded-xl bg-danger/10 border border-danger/30 text-danger text-xs">
          {error}
        </div>
      )}

      {/* Search & Filters */}
      <div className="glass-card p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by course (CSE261, MAT1303), faculty name/initials, or semester..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-bg-dark/60 border border-border text-sm text-text-primary focus:outline-none focus:border-accent"
            />
          </div>
          <select
            aria-label="Filter by department"
            value={selectedDept}
            onChange={(e) => {
              setSelectedDept(e.target.value);
              setSelectedCourseFolder("ALL");
            }}
            className="px-3.5 py-2.5 rounded-xl bg-bg-dark/60 border border-border text-sm text-text-primary focus:outline-none focus:border-accent"
          >
            <option value="ALL">All Departments</option>
            {SEU_DEPARTMENTS.map((d) => (
              <option key={d.code} value={d.code}>
                {d.code}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {EXAM_TYPES.map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => setSelectedExamType(type)}
              className={`px-3 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                selectedExamType === type
                  ? "bg-amber-400 text-slate-950 border-amber-400"
                  : "border-border text-text-secondary hover:text-text-primary"
              }`}
            >
              {type}
            </button>
          ))}
        </div>
      </div>

      {/* Course Folders Strip */}
      {courseFolders.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-text-muted flex items-center gap-1.5">
            <FolderOpen className="w-3.5 h-3.5 text-accent" /> Course Folders ({courseFolders.length})
          </p>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedCourseFolder("ALL")}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                selectedCourseFolder === "ALL"
                  ? "bg-accent/15 text-accent border-accent/40"
                  : "bg-bg-card border-border text-text-secondary hover:text-text-primary"
              }`}
            >
              All ({courseFolders.reduce((sum, folder) => sum + folder.count, 0)})
            </button>
            {courseFolders.slice(0, 20).map((folder) => (
              <button
                key={folder.code}
                type="button"
                onClick={() =>
                  setSelectedCourseFolder((cur) => (cur === folder.code ? "ALL" : folder.code))
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-mono font-semibold border transition-colors ${
                  selectedCourseFolder === folder.code
                    ? "bg-accent/15 text-accent border-accent/40"
                    : "bg-bg-card border-border text-text-secondary hover:text-text-primary"
                }`}
              >
                <FolderOpen className="w-3 h-3 text-amber-500" />
                {folder.code}
                <span className="text-[10px] opacity-75">({folder.count})</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Papers List */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-pulse">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="glass-card p-5 h-36" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="glass-card p-10 text-center space-y-3">
          <FileText className="w-10 h-10 text-text-muted mx-auto" />
          <p className="text-sm font-semibold text-text-primary">No question papers yet</p>
          <p className="text-xs text-text-muted max-w-md mx-auto">
            Be the first to share a Midterm or Final paper (multiple photos or a full PDF) — every
            student benefits with zero coin fees.
          </p>
          <button
            type="button"
            onClick={() => setShowUpload(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold"
          >
            <Plus className="w-4 h-4" /> Upload First Paper
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((paper) => (
            <div key={paper.id} className="glass-card p-4 sm:p-5 flex flex-col justify-between gap-3">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-md bg-primary/15 text-accent font-mono text-xs font-bold">
                      {paper.courseCode}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[11px] font-semibold">
                      {paper.examType}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-bg-dark/60 border border-border text-[11px] text-text-muted">
                      {paper.semester}
                    </span>
                  </div>
                  {paper.canDelete && (
                    <button
                      type="button"
                      onClick={() => handleDelete(paper)}
                      aria-label={`Delete ${paper.title}`}
                      className="p-1.5 rounded-lg text-text-muted hover:text-danger hover:bg-danger/10"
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
                    <p className="text-xs text-text-muted">{paper.courseTitle}</p>
                  )}
                </div>

                {(paper.facultyName || paper.facultyInitials) && (
                  <p className="text-xs text-text-secondary flex items-center gap-1">
                    <User className="w-3.5 h-3.5 text-accent" />
                    {paper.facultyName || paper.facultyInitials}
                    {paper.facultyName && paper.facultyInitials && (
                      <span className="font-mono text-accent">({paper.facultyInitials})</span>
                    )}
                  </p>
                )}

                {paper.notes && (
                  <p className="text-xs text-text-secondary line-clamp-2">{paper.notes}</p>
                )}

                <div className="flex flex-wrap items-center gap-3 text-[11px] text-text-muted pt-0.5">
                  <span>By {paper.uploaderName}</span>
                  <span>· {paper.createdAt}</span>
                  <span>· {paper.downloads} downloads</span>
                  {paper.files.length > 0 && (
                    <span>
                      · {paper.files.length} file{paper.files.length === 1 ? "" : "s"}
                    </span>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-border/60 flex flex-wrap items-center gap-2">
                {paper.files.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setPreviewPaper(paper)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold hover:opacity-95"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    View Files ({paper.files.length})
                  </button>
                )}
                {paper.externalUrl && /^https:\/\//i.test(paper.externalUrl) && (
                  <a
                    href={paper.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => void trackExternalQuestionClick(paper.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-bg-dark/60 hover:border-accent text-xs font-semibold text-text-primary"
                  >
                    Open Drive / Link <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>
          ))}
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
            <div className="flex items-start justify-between gap-3 p-4 sm:p-5 border-b border-border/60">
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded bg-primary/15 text-accent font-mono text-xs font-bold">
                    {previewPaper.courseCode}
                  </span>
                  <span className="text-xs text-text-muted">
                    {previewPaper.examType} · {previewPaper.semester}
                  </span>
                </div>
                <h3 className="text-base font-bold text-text-primary mt-1">{previewPaper.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewPaper(null)}
                aria-label="Close preview"
                className="p-2 rounded-lg text-text-muted hover:text-text-primary"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
              {previewPaper.files.map((f, idx) => {
                const isPdf = f.mimeType === "application/pdf";
                const inlineUrl = `/api/question-bank/file/${f.id}`;
                const dlUrl = `/api/question-bank/file/${f.id}?download=1`;
                return (
                  <div key={f.id} className="rounded-xl border border-border bg-bg-dark/45 overflow-hidden">
                    <div className="px-3.5 py-2.5 border-b border-border/60 flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-text-primary truncate flex items-center gap-1.5">
                        {isPdf ? (
                          <FileText className="w-3.5 h-3.5 text-danger" />
                        ) : (
                          <ImageIcon className="w-3.5 h-3.5 text-accent" />
                        )}
                        Page {idx + 1}: {f.fileName} ({formatBytes(f.sizeBytes)})
                      </span>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        {isPdf && (
                          <a
                            href={inlineUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border bg-bg-card text-text-primary hover:border-accent text-[11px] font-semibold"
                          >
                            Open PDF <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                        <a
                          href={dlUrl}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-400 text-slate-950 text-[11px] font-bold"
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
                        className="w-full max-h-[65dvh] object-contain bg-black/20"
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
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-sm modal-safe"
          onClick={() => !uploading && setShowUpload(false)}
        >
          <form
            onSubmit={handleUpload}
            onClick={(e) => e.stopPropagation()}
            className="modal-surface w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between gap-3 p-4 sm:p-5 border-b border-border/60">
              <h2 className="text-base font-bold text-text-primary flex items-center gap-2">
                <Upload className="w-4 h-4 text-accent" /> Upload Past Question Paper
              </h2>
              <button
                type="button"
                onClick={() => !uploading && setShowUpload(false)}
                aria-label="Close upload modal"
                className="p-1.5 rounded-lg text-text-muted hover:text-text-primary"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-text-muted font-medium">Course Code *</span>
                  <input
                    type="text"
                    required
                    value={form.courseCode}
                    onChange={(e) => setForm((p) => ({ ...p, courseCode: e.target.value }))}
                    placeholder="CSE261"
                    className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2 font-mono uppercase text-text-primary"
                  />
                </label>
                <label className="block">
                  <span className="text-text-muted font-medium">Exam Type</span>
                  <select
                    value={form.examType}
                    onChange={(e) => setForm((p) => ({ ...p, examType: e.target.value }))}
                    className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-text-primary"
                  >
                    <option value="Midterm">Midterm</option>
                    <option value="Final">Final</option>
                    <option value="Quiz">Quiz</option>
                    <option value="Lab Exam">Lab Exam</option>
                  </select>
                </label>
              </div>

              <label className="block">
                <span className="text-text-muted font-medium">Course Title (Optional)</span>
                <input
                  type="text"
                  maxLength={120}
                  value={form.courseTitle}
                  onChange={(e) => setForm((p) => ({ ...p, courseTitle: e.target.value }))}
                  placeholder="e.g. Numerical Methods"
                  className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-text-primary"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-text-muted font-medium">Semester</span>
                  <input
                    type="text"
                    value={form.semester}
                    onChange={(e) => setForm((p) => ({ ...p, semester: e.target.value }))}
                    placeholder="Fall 2026"
                    className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-text-primary"
                  />
                </label>
                <label className="block">
                  <span className="text-text-muted font-medium">Department (Auto)</span>
                  <select
                    value={form.departmentCode}
                    onChange={(e) => setForm((p) => ({ ...p, departmentCode: e.target.value }))}
                    className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-text-primary"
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
                  <span className="text-text-muted font-medium">Faculty Full Name (Optional)</span>
                  <input
                    type="text"
                    value={form.facultyName}
                    onChange={(e) => setForm((p) => ({ ...p, facultyName: e.target.value }))}
                    placeholder="e.g. Gazi Maliha Raisa Noor"
                    className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-text-primary"
                  />
                </label>
                <label className="block">
                  <span className="text-text-muted font-medium">Initials</span>
                  <input
                    type="text"
                    value={form.facultyInitials}
                    onChange={(e) => setForm((p) => ({ ...p, facultyInitials: e.target.value }))}
                    placeholder="GMRN"
                    className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2 font-mono uppercase text-text-primary"
                  />
                </label>
              </div>

              <label className="block">
                <span className="text-text-muted font-medium">Title (Optional)</span>
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="e.g. CSE261 Midterm Set A (Fall 2026)"
                  className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-text-primary"
                />
              </label>

              {/* Multi-image & PDF Picker */}
              <div className="p-3.5 rounded-xl border border-dashed border-accent/50 bg-accent/5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-text-primary">
                    Attach Multi-Image or PDF (up to 6 files, 4 MB total)
                  </span>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-1 rounded-lg bg-amber-400 text-slate-950 font-bold"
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
                  <ul className="space-y-1 pt-1">
                    {files.map((f, i) => (
                      <li
                        key={`${f.name}-${i}`}
                        className="flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg bg-bg-card border border-border"
                      >
                        <span className="truncate text-text-primary">
                          {f.name} ({formatBytes(f.size)})
                        </span>
                        <button
                          type="button"
                          onClick={() => setFiles((prev) => prev.filter((_, idx) => idx !== i))}
                          className="text-text-muted hover:text-danger"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <label className="block">
                <span className="text-text-muted font-medium">
                  Or External Google Drive / PDF Link (Optional)
                </span>
                <input
                  type="url"
                  value={form.externalUrl}
                  onChange={(e) => setForm((p) => ({ ...p, externalUrl: e.target.value }))}
                  placeholder="https://drive.google.com/..."
                  className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-text-primary"
                />
              </label>

              <label className="block">
                <span className="text-text-muted font-medium">Notes / Hints (Optional)</span>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                  placeholder="Chapters covered, solved / unsolved, exam tips..."
                  className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-text-primary"
                />
              </label>
            </div>

            <div className="p-4 border-t border-border/60 flex justify-end gap-2">
              <button
                type="button"
                disabled={uploading}
                onClick={() => setShowUpload(false)}
                className="px-4 py-2 rounded-xl text-xs font-medium text-text-muted hover:text-text-primary"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={uploading}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold disabled:opacity-50"
              >
                {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                {uploading ? "Uploading..." : "Publish Paper"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
