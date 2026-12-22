"use client";

import { useState, useEffect, useRef } from "react";
import {
  FileSpreadsheet,
  Printer,
  RotateCcw,
  Download,
  Upload,
  X,
  Loader2,
  Eye,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { SEU_DEPARTMENTS, SEU_PROGRAMS } from "@/lib/constants";
import type { CoverTemplateKey } from "@/lib/pdf-export";
import { usePageOverride } from "@/components/studio/StudioContext";
import {
  StudioPageHeader,
  StudioToolbar,
  StudioSection,
} from "@/components/studio/StudioUI";

export interface FacultyOption {
  name: string;
  initials: string;
}

interface CoverData {
  taskType: "Assignment" | "Lab Report" | "Project Report" | "Term Paper";
  taskTitle: string;
  courseCode: string;
  courseTitle: string;
  facultyInitial: string;
  facultyName: string;
  program: string;
  department: string;
  semester: string;
  submissionDate: string;
  studentName: string;
  studentCode: string;
}

const PROFILE_STORAGE_KEY = "seu_coverpage_student_v1";

function todayDhakaFormatted(): string {
  return new Date().toLocaleDateString("en-GB", {
    timeZone: "Asia/Dhaka",
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

function SeuAcademicCrest({ size = 76 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Southeast University Academic Crest"
    >
      <circle cx="60" cy="60" r="56" fill="#f8fafc" stroke="#1e3a5f" strokeWidth="4" />
      <circle cx="60" cy="60" r="48" stroke="#d97706" strokeWidth="1.75" strokeDasharray="3 2" />
      <path d="M60 22L92 36L60 50L28 36L60 22Z" fill="#1e3a5f" />
      <path d="M38 43V57C38 63 48 68 60 68C72 68 82 63 82 57V43L60 53L38 43Z" fill="#2d5a8e" />
      <line x1="88" y1="38" x2="88" y2="56" stroke="#d97706" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="88" cy="58" r="3" fill="#d97706" />
      <text
        x="60"
        y="91"
        textAnchor="middle"
        fill="#1e3a5f"
        fontSize="18"
        fontWeight="800"
        fontFamily="serif"
        letterSpacing="2"
      >
        SEU
      </text>
    </svg>
  );
}

const TEMPLATES: Array<{ key: CoverTemplateKey; label: string }> = [
  { key: "classic", label: "Classic" },
  { key: "modern", label: "Modern" },
  { key: "minimal", label: "Minimal" },
  { key: "lab", label: "Lab Report" },
];

export function CoverPageClient({
  facultyOptions,
  defaultSemester = "Spring 2026",
}: {
  facultyOptions: FacultyOption[];
  defaultSemester?: string;
}) {
  const page = usePageOverride("/tools/cover-page");
  const isReadOnly = page.isReadOnlyForUser;

  const [template, setTemplate] = useState<CoverTemplateKey>("classic");
  const [data, setData] = useState<CoverData>({
    taskType: "Assignment",
    taskTitle: "Assignment 01: Normalization & ER Modeling",
    courseCode: "CSE384.2",
    courseTitle: "Database Design Lab",
    facultyInitial: "",
    facultyName: "",
    program: "B.Sc in CSE",
    department: "Computer Science & Engineering",
    semester: defaultSemester,
    submissionDate: "",
    studentName: "",
    studentCode: "",
  });
  const [customLogo, setCustomLogo] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [idSlots, setIdSlots] = useState<string[]>(() => Array.from({ length: 13 }, () => ""));
  const idInputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const logoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const today = todayDhakaFormatted();
    try {
      const saved = localStorage.getItem(PROFILE_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        const savedCode =
          typeof parsed?.studentCode === "string"
            ? parsed.studentCode.replace(/\D/g, "").slice(0, 13)
            : "";
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setData((prev) => ({
          ...prev,
          submissionDate: prev.submissionDate || today,
          studentName: typeof parsed?.studentName === "string" ? parsed.studentName : prev.studentName,
          studentCode: savedCode || prev.studentCode,
          program: typeof parsed?.program === "string" ? parsed.program : prev.program,
          department: typeof parsed?.department === "string" ? parsed.department : prev.department,
        }));
        if (savedCode) {
          setIdSlots(Array.from({ length: 13 }, (_, i) => savedCode[i] || ""));
        }
      } else {
        setData((prev) => ({ ...prev, submissionDate: prev.submissionDate || today }));
      }
    } catch {
      setData((prev) => ({ ...prev, submissionDate: prev.submissionDate || today }));
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(
        PROFILE_STORAGE_KEY,
        JSON.stringify({
          studentName: data.studentName,
          studentCode: data.studentCode,
          program: data.program,
          department: data.department,
        })
      );
    } catch {
      // Ignore storage errors
    }
  }, [data.studentName, data.studentCode, data.program, data.department, hydrated]);

  const syncStudentCodeFromSlots = (slots: string[]) => {
    setIdSlots(slots);
    const compacted = slots.map((d) => (/\d/.test(d) ? d : "")).join("").slice(0, 13);
    setData((prev) => ({ ...prev, studentCode: compacted }));
  };

  const digits = idSlots;

  const setDigitAt = (index: number, raw: string) => {
    if (isReadOnly) return;
    const cleaned = raw.replace(/\D/g, "");
    const nextSlots = [...idSlots];
    // Take only the newly typed digit (last char) so editing an already-filled box never wipes the ID
    const digit = cleaned.slice(-1);
    nextSlots[index] = digit;
    syncStudentCodeFromSlots(nextSlots);
    if (digit && index < 12) {
      idInputRefs.current[index + 1]?.focus();
    }
  };

  const handleDigitPaste = (index: number, e: React.ClipboardEvent<HTMLInputElement>) => {
    if (isReadOnly) return;
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 13);
    if (!pasted) return;
    e.preventDefault();
    const nextSlots = [...idSlots];
    const start = pasted.length >= 13 ? 0 : index;
    for (let i = 0; i < pasted.length && start + i < 13; i++) {
      nextSlots[start + i] = pasted[i];
    }
    syncStudentCodeFromSlots(nextSlots);
    const focusIdx = Math.min(12, start + pasted.length);
    idInputRefs.current[focusIdx]?.focus();
  };

  const handleDigitKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (isReadOnly) return;
    if (e.key === "Backspace") {
      e.preventDefault();
      const nextSlots = [...idSlots];
      if (nextSlots[index]) {
        nextSlots[index] = "";
        syncStudentCodeFromSlots(nextSlots);
      } else if (index > 0) {
        nextSlots[index - 1] = "";
        syncStudentCodeFromSlots(nextSlots);
        idInputRefs.current[index - 1]?.focus();
      }
    } else if (e.key === "ArrowLeft" && index > 0) {
      idInputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < 12) {
      idInputRefs.current[index + 1]?.focus();
    }
  };

  const handleFacultyNameChange = (value: string) => {
    const matched = facultyOptions.find(
      (f) => f.name.toLowerCase() === value.trim().toLowerCase()
    );
    setData((prev) => ({
      ...prev,
      facultyName: value,
      facultyInitial: matched ? matched.initials : value.trim() ? prev.facultyInitial : "",
    }));
  };

  const handleProgramChange = (programId: string) => {
    const prog = SEU_PROGRAMS.find((p) => p.id === programId);
    const dept = prog ? SEU_DEPARTMENTS.find((d) => d.code === prog.departmentCode) : undefined;
    setData((p) => ({
      ...p,
      program: programId,
      ...(dept ? { department: dept.name } : {}),
    }));
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (isReadOnly) return;
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/png", "image/jpeg"].includes(file.type)) {
      toast.error("Please upload a PNG or JPEG logo image.");
      e.target.value = "";
      return;
    }
    if (file.size > 1.5 * 1024 * 1024) {
      toast.error("Logo must be under 1.5MB.");
      e.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setCustomLogo(reader.result);
        toast.success("Custom university logo applied!");
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleDownloadPdf = async () => {
    setExporting(true);
    try {
      const { downloadCoverPagePdf, hasUnsupportedPdfChars } = await import("@/lib/pdf-export");
      const hasUnicode = hasUnsupportedPdfChars([
        data.taskTitle,
        data.courseCode,
        data.courseTitle,
        data.facultyName,
        data.program,
        data.department,
        data.semester,
        data.studentName,
      ]);
      await downloadCoverPagePdf(data, template, customLogo);
      if (hasUnicode) {
        toast.info("PDF downloaded — for Bengali or special Unicode text, use Print -> Save as PDF.");
      } else {
        toast.success("Vector A4 PDF downloaded!");
      }
    } catch (err) {
      console.error("Cover page PDF error:", err);
      toast.error("Direct PDF failed — try Save / Print PDF.");
    } finally {
      setExporting(false);
    }
  };

  const clearSavedStudent = () => {
    if (isReadOnly) return;
    try {
      localStorage.removeItem(PROFILE_STORAGE_KEY);
    } catch {
      // Ignore
    }
    setData((prev) => ({ ...prev, studentName: "", studentCode: "" }));
    setIdSlots(Array.from({ length: 13 }, () => ""));
    toast.info("Cleared saved student profile.");
  };

  const activeTemplateLabel =
    TEMPLATES.find((t) => t.key === template)?.label ?? "Classic";

  return (
    <div className="space-y-5 print:space-y-0">
      {/* Studio Header (hidden on print) */}
      <StudioPageHeader
        routePath="/tools/cover-page"
        className="no-print"
        icon={<FileSpreadsheet className="w-5 h-5" />}
        iconAccent="from-rose-400 to-pink-500"
        title="SEU Cover Page Generator"
        subtitle="Generate print-ready Assignment, Lab Report, or Project cover pages in 4 academic templates. Zero paywalls, instant vector A4 PDF."
        badge={
          <span className="studio-pill font-mono tabular-nums">
            {facultyOptions.length} Faculty Autofill
          </span>
        }
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={exporting}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold hover:opacity-95 disabled:opacity-50 transition-opacity duration-150 whitespace-nowrap"
            >
              {exporting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              Download PDF
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-primary transition-colors duration-150 whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" /> Print
            </button>
          </div>
        }
      />

      {/* Template Switcher Toolbar (hidden on print) */}
      <StudioToolbar className="no-print justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted pl-1">
            Template
          </span>
          <div className="inline-flex flex-wrap rounded-xl border border-border/80 bg-bg-input p-1 gap-0.5">
            {TEMPLATES.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setTemplate(t.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors duration-150 ${
                  template === t.key
                    ? "bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950"
                    : "text-text-secondary hover:text-text-primary"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="studio-pill font-mono tabular-nums">A4 · 210×297mm</span>
          <span className="studio-pill text-accent border-accent/25 bg-accent/10">
            <Sparkles className="w-3 h-3" /> Vector PDF
          </span>
        </div>
      </StudioToolbar>

      <div className="grid grid-cols-1 lg:grid-cols-12 print:block gap-5 items-start">
        {/* Editor Form (hidden on print) */}
        <StudioSection
          title="Cover Sheet Details"
          subtitle="Updates the live A4 preview instantly"
          badge={<span className="studio-pill text-[10px]">{data.taskType}</span>}
          className="no-print lg:col-span-5 min-w-0"
          bodyClassName="p-4 sm:p-5 space-y-4"
        >
          <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
            <label className="block min-w-0">
              <span className="text-xs font-medium text-text-secondary">Document Type</span>
              <select
                disabled={isReadOnly}
                value={data.taskType}
                onChange={(e) =>
                  setData((p) => ({ ...p, taskType: e.target.value as CoverData["taskType"] }))
                }
                className="studio-input mt-1.5 w-full min-w-0 px-3 py-2 text-base sm:text-xs disabled:opacity-55"
              >
                <option value="Assignment">Assignment</option>
                <option value="Lab Report">Lab Report</option>
                <option value="Project Report">Project Report</option>
                <option value="Term Paper">Term Paper</option>
              </select>
            </label>
            <label className="block min-w-0">
              <span className="text-xs font-medium text-text-secondary">Semester</span>
              <input
                type="text"
                disabled={isReadOnly}
                value={data.semester}
                onChange={(e) => setData((p) => ({ ...p, semester: e.target.value }))}
                placeholder={`e.g. ${defaultSemester}`}
                className="studio-input mt-1.5 w-full min-w-0 px-3 py-2 text-base sm:text-xs disabled:opacity-55"
              />
            </label>
          </div>

          <label className="block min-w-0">
            <span className="text-xs font-medium text-text-secondary">Task / Report Title</span>
            <input
              type="text"
              disabled={isReadOnly}
              value={data.taskTitle}
              onChange={(e) => setData((p) => ({ ...p, taskTitle: e.target.value }))}
              className="studio-input mt-1.5 w-full min-w-0 px-3 py-2 text-base sm:text-xs disabled:opacity-55"
            />
          </label>

          <div className="grid grid-cols-1 min-[420px]:grid-cols-3 gap-2.5 items-end">
            <label className="min-[420px]:col-span-1 block min-w-0">
              <span className="text-xs font-medium text-text-secondary">Code &amp; Sec</span>
              <input
                type="text"
                disabled={isReadOnly}
                value={data.courseCode}
                onChange={(e) => setData((p) => ({ ...p, courseCode: e.target.value }))}
                placeholder="CSE384.2"
                className="studio-input mt-1.5 w-full min-w-0 px-3 py-2 text-base sm:text-xs font-mono disabled:opacity-55"
              />
            </label>
            <label className="min-[420px]:col-span-2 block min-w-0">
              <span className="text-xs font-medium text-text-secondary">Course Title</span>
              <input
                type="text"
                disabled={isReadOnly}
                value={data.courseTitle}
                onChange={(e) => setData((p) => ({ ...p, courseTitle: e.target.value }))}
                className="studio-input mt-1.5 w-full min-w-0 px-3 py-2 text-base sm:text-xs disabled:opacity-55"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 min-[420px]:grid-cols-3 gap-2.5 items-end">
            <label className="min-[420px]:col-span-2 block min-w-0">
              <span className="text-xs font-medium text-text-secondary">
                Faculty Name ({facultyOptions.length} SEU autofill)
              </span>
              <input
                type="text"
                list="seu-faculty-list"
                disabled={isReadOnly}
                value={data.facultyName}
                onChange={(e) => handleFacultyNameChange(e.target.value)}
                placeholder="Start typing faculty name..."
                className="studio-input mt-1.5 w-full min-w-0 px-3 py-2 text-base sm:text-xs disabled:opacity-55"
              />
              <datalist id="seu-faculty-list">
                {facultyOptions.map((f) => (
                  <option key={`${f.name}-${f.initials}`} value={f.name} />
                ))}
              </datalist>
            </label>
            <label className="min-[420px]:col-span-1 block min-w-0">
              <span className="text-xs font-medium text-text-secondary">Initials</span>
              <input
                type="text"
                disabled={isReadOnly}
                value={data.facultyInitial}
                onChange={(e) => setData((p) => ({ ...p, facultyInitial: e.target.value }))}
                placeholder="e.g. RIC"
                className="studio-input mt-1.5 w-full min-w-0 px-3 py-2 text-base sm:text-xs uppercase font-mono disabled:opacity-55"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-2.5">
            <label className="block min-w-0">
              <span className="text-xs font-medium text-text-secondary">Program</span>
              <select
                disabled={isReadOnly}
                value={data.program}
                onChange={(e) => handleProgramChange(e.target.value)}
                className="studio-input mt-1.5 w-full min-w-0 px-3 py-2 text-base sm:text-xs disabled:opacity-55"
              >
                {SEU_PROGRAMS.map((pr) => (
                  <option key={pr.id} value={pr.id}>
                    {pr.id}
                  </option>
                ))}
              </select>
            </label>
            <label className="block min-w-0">
              <span className="text-xs font-medium text-text-secondary">Department</span>
              <select
                disabled={isReadOnly}
                value={data.department}
                onChange={(e) => setData((p) => ({ ...p, department: e.target.value }))}
                className="studio-input mt-1.5 w-full min-w-0 px-3 py-2 text-base sm:text-xs disabled:opacity-55"
              >
                {SEU_DEPARTMENTS.map((d) => (
                  <option key={d.code} value={d.name}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-2.5 items-end">
            <label className="block min-w-0">
              <span className="text-xs font-medium text-text-secondary">Submission Date</span>
              <input
                type="text"
                disabled={isReadOnly}
                value={data.submissionDate}
                onChange={(e) => setData((p) => ({ ...p, submissionDate: e.target.value }))}
                placeholder="DD Month YYYY"
                className="studio-input mt-1.5 w-full min-w-0 px-3 py-2 text-base sm:text-xs font-mono tabular-nums disabled:opacity-55"
              />
            </label>
            <div>
              <input
                ref={logoInputRef}
                type="file"
                accept="image/png,image/jpeg"
                disabled={isReadOnly}
                onChange={handleLogoUpload}
                className="hidden"
              />
              {customLogo ? (
                <button
                  type="button"
                  disabled={isReadOnly}
                  onClick={() => setCustomLogo(null)}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-danger/40 bg-danger/10 text-danger px-3 py-2 text-xs font-semibold hover:bg-danger/15 transition-colors duration-150 disabled:opacity-45"
                >
                  <X className="w-3.5 h-3.5" /> Remove Logo
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isReadOnly}
                  onClick={() => logoInputRef.current?.click()}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-bg-card border border-border hover:border-border-hover text-text-secondary hover:text-text-primary px-3 py-2 text-xs font-semibold transition-colors duration-150 disabled:opacity-45"
                >
                  <Upload className="w-3.5 h-3.5" /> Custom Logo (PNG/JPG)
                </button>
              )}
            </div>
          </div>

          {/* Student Info */}
          <div className="pt-3.5 border-t border-border/80 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-text-primary">
                Submitted By (Auto-saved)
              </span>
              <button
                type="button"
                disabled={isReadOnly}
                onClick={clearSavedStudent}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-text-muted hover:text-danger transition-colors duration-150 disabled:opacity-45"
              >
                <RotateCcw className="w-3 h-3" /> Clear saved
              </button>
            </div>
            <label className="block">
              <span className="text-xs font-medium text-text-secondary">Student Name</span>
              <input
                type="text"
                disabled={isReadOnly}
                value={data.studentName}
                onChange={(e) => setData((p) => ({ ...p, studentName: e.target.value }))}
                placeholder="Your full name"
                className="studio-input mt-1.5 w-full px-3 py-2 text-base sm:text-xs disabled:opacity-55"
              />
            </label>

            <div>
              <span className="text-xs font-medium text-text-secondary block mb-1.5">
                SEU 13-Digit Student ID
              </span>
              {/* Mobile friendly single numeric input (< sm) */}
              <input
                type="text"
                inputMode="numeric"
                maxLength={13}
                disabled={isReadOnly}
                value={data.studentCode}
                onChange={(e) => {
                  const cleaned = e.target.value.replace(/\D/g, "").slice(0, 13);
                  setData((p) => ({
                    ...p,
                    studentCode: cleaned,
                  }));
                  setIdSlots(Array.from({ length: 13 }, (_, i) => cleaned[i] || ""));
                }}
                placeholder="2023000000123"
                aria-label="SEU 13-Digit Student ID"
                className="studio-input sm:hidden w-full px-3 py-2.5 text-base font-mono font-bold tracking-widest tabular-nums disabled:opacity-55"
              />
              {/* Desktop 13-box ID strip (sm+) */}
              <div className="hidden sm:grid grid-cols-13 gap-0.5 xl:gap-1">
                {digits.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={(el) => {
                      idInputRefs.current[idx] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    maxLength={2}
                    disabled={isReadOnly}
                    value={digit}
                    aria-label={`Student ID digit ${idx + 1}`}
                    onFocus={(e) => e.currentTarget.select()}
                    onPaste={(e) => handleDigitPaste(idx, e)}
                    onChange={(e) => setDigitAt(idx, e.target.value)}
                    onKeyDown={(e) => handleDigitKeyDown(idx, e)}
                    className="studio-input w-full min-w-0 h-9 px-0 text-center rounded-lg text-xs font-mono font-bold tabular-nums disabled:opacity-55"
                  />
                ))}
              </div>
            </div>
          </div>
        </StudioSection>

        {/* Live 1:1 A4 Preview */}
        <div className="lg:col-span-7 min-w-0 print:block">
          <div className="rounded-2xl bg-bg-sidebar/50 border border-border/80 p-3 sm:p-5 space-y-3 print:p-0 print:border-0 print:bg-transparent print:rounded-none print:space-y-0">
            <div className="no-print flex items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2 min-w-0">
                <Eye className="w-4 h-4 text-accent flex-shrink-0" />
                <span className="text-xs font-bold text-text-primary truncate">
                  Live A4 Sheet Preview
                </span>
                <span className="studio-pill text-[10px]">{activeTemplateLabel}</span>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-text-muted flex-shrink-0">
                1:1 Print Layout
              </span>
            </div>

            <div className="flex justify-center print:block">
              <div
                className={`a4-print-sheet a4-single-page w-full max-w-[680px] sm:min-h-[820px] sm:aspect-[210/297] bg-white text-slate-900 rounded-xl shadow-2xl border border-slate-200 flex flex-col justify-between p-4 sm:p-11 md:p-14 overflow-x-hidden break-words ${
                  template === "classic" || template === "minimal" ? "font-serif" : "font-sans"
                }`}
              >
                {template === "classic" || template === "minimal" ? (
                  <div
                    className={`flex-1 flex flex-col justify-between gap-6 ${
                      template === "classic" ? "border-2 border-[#1e3a5f] p-3.5 sm:p-7" : ""
                    }`}
                  >
                    <div className="space-y-6">
                      <div className="text-center space-y-2 border-b-2 border-[#1e3a5f] pb-5">
                        <p className="text-[11px] uppercase tracking-[0.22em] text-[#1e3a5f] font-bold">
                          Southeast University · Dhaka, Bangladesh
                        </p>
                        <div className="py-2 flex justify-center">
                          {customLogo ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={customLogo}
                              alt="University logo"
                              className="h-16 w-auto object-contain"
                            />
                          ) : (
                            <SeuAcademicCrest size={72} />
                          )}
                        </div>
                        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-amber-700">
                          {data.taskType}
                        </p>
                        <h2 className="text-xl sm:text-2xl font-bold text-slate-900 leading-snug">
                          {data.taskTitle || `${data.taskType} Title`}
                        </h2>
                      </div>

                      <table className="w-full table-fixed text-xs sm:text-sm border-collapse">
                        <tbody>
                          {[
                            ["Course Code & Section", data.courseCode || "—"],
                            ["Course Title", data.courseTitle || "—"],
                            ["Submitted To", data.facultyName || "—"],
                            ["Faculty Initial", data.facultyInitial || "—"],
                            ["Program", data.program || "—"],
                            ["Department", data.department || "—"],
                            ["Semester", data.semester || "—"],
                            ["Submission Date", data.submissionDate || "—"],
                          ].map(([k, v]) => (
                            <tr key={k}>
                              <td className="py-1.5 pr-2 font-semibold text-slate-800 w-[44%] align-top">
                                {k}
                              </td>
                              <td className="py-1.5 px-1.5 text-slate-500 w-4 align-top">:</td>
                              <td className="py-1.5 text-slate-900 break-words">{v}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="rounded-lg bg-slate-50 border border-[#1e3a5f]/30 p-3 sm:p-4 space-y-2">
                      <h3 className="text-center text-xs font-bold uppercase tracking-widest text-[#1e3a5f]">
                        Submitted By
                      </h3>
                      <table className="w-full table-fixed text-xs sm:text-sm border-collapse">
                        <tbody>
                          <tr>
                            <td className="py-1 font-semibold w-[40%] text-slate-700 align-top">
                              Student Name
                            </td>
                            <td className="py-1 px-1.5 w-4 align-top">:</td>
                            <td className="py-1 font-bold text-slate-900 break-words">
                              {data.studentName || "—"}
                            </td>
                          </tr>
                          <tr>
                            <td className="py-1 font-semibold text-slate-700 align-top">
                              Student ID
                            </td>
                            <td className="py-1 px-1.5 align-top">:</td>
                            <td className="py-1 font-mono font-bold tracking-normal sm:tracking-wider break-all text-[#1e3a5f]">
                              {data.studentCode || "0000000000000"}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : (
                  <div className="flex-1 flex flex-col justify-between gap-6">
                    <div className="space-y-6">
                      <div
                        className={`rounded-xl p-3.5 sm:p-5 text-white flex flex-col min-[430px]:flex-row min-[430px]:items-center justify-between gap-2.5 sm:gap-3 border-b-4 border-amber-500 ${
                          template === "lab" ? "bg-cyan-800" : "bg-[#1e3a5f]"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                          {customLogo ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={customLogo}
                              alt="University logo"
                              className="w-10 h-10 sm:w-12 sm:h-12 rounded-lg bg-white p-1 object-contain flex-shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-white flex items-center justify-center flex-shrink-0">
                              <SeuAcademicCrest size={38} />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-bold uppercase tracking-wide">
                              Southeast University
                            </p>
                            <p className="text-[11px] text-slate-200 truncate">
                              Department of {data.department}
                            </p>
                          </div>
                        </div>
                        <span className="self-start min-[430px]:self-auto text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-amber-400 text-slate-950 flex-shrink-0">
                          {data.taskType}
                        </span>
                      </div>

                      <div className="py-1">
                        <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 leading-snug">
                          {data.taskTitle || `${data.taskType} Title`}
                        </h2>
                        <p className="text-xs text-slate-500 mt-1">
                          {data.semester} · Submitted on {data.submissionDate || "—"}
                        </p>
                      </div>

                      <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                        <div>
                          <p className="text-[10px] uppercase text-slate-500 font-semibold">
                            Course
                          </p>
                          <p className="font-bold font-mono text-slate-900 mt-0.5">
                            {data.courseCode || "—"}
                          </p>
                          <p className="text-slate-600">{data.courseTitle || "—"}</p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase text-slate-500 font-semibold">
                            Submitted To
                          </p>
                          <p className="font-bold text-slate-900 mt-0.5">
                            {data.facultyName || "—"}
                          </p>
                          <p className="text-slate-600">
                            {data.facultyInitial ? `Initials: ${data.facultyInitial}` : "Faculty"}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase text-slate-500 font-semibold">
                            Program
                          </p>
                          <p className="font-medium text-slate-800 mt-0.5">{data.program || "—"}</p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase text-slate-500 font-semibold">
                            Department
                          </p>
                          <p className="font-medium text-slate-800 mt-0.5">
                            {data.department || "—"}
                          </p>
                        </div>
                      </div>

                      {template === "lab" && (
                        <div className="rounded-xl border border-cyan-700/30 bg-cyan-50/60 p-4 text-[11px] text-slate-700 space-y-2">
                          <p className="font-bold uppercase tracking-wider text-cyan-900 text-[10px]">
                            Lab Evaluation &amp; Instructor Remarks
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 pt-2">
                            <div className="flex items-end gap-1.5">
                              <span className="flex-shrink-0">Marks:</span>
                              <span className="flex-1 border-b border-slate-500" />
                              <span className="flex-shrink-0">/</span>
                              <span className="flex-1 border-b border-slate-500" />
                            </div>
                            <div className="flex items-end gap-1.5">
                              <span className="flex-shrink-0">Signature:</span>
                              <span className="flex-1 border-b border-slate-500" />
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="space-y-4">
                      <div
                        className={`rounded-xl p-4 sm:p-5 border ${
                          template === "lab"
                            ? "bg-cyan-50/70 border-cyan-700/30"
                            : "bg-[#1e3a5f]/5 border-[#1e3a5f]/25"
                        }`}
                      >
                        <p
                          className={`text-[10px] uppercase tracking-wider font-bold mb-2 ${
                            template === "lab" ? "text-cyan-800" : "text-[#1e3a5f]"
                          }`}
                        >
                          Submitted By
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                          <div>
                            <p className="text-[10px] text-slate-500">Student Name</p>
                            <p className="text-sm font-bold text-slate-900">
                              {data.studentName || "—"}
                            </p>
                          </div>
                          <div>
                            <p className="text-[10px] text-slate-500">Student ID</p>
                            <p className="text-sm font-mono font-bold text-[#1e3a5f] tabular-nums">
                              {data.studentCode || "0000000000000"}
                            </p>
                          </div>
                        </div>
                      </div>
                      <p className="text-center text-[10px] text-slate-400">
                        Academic {data.taskType} Cover Page · Southeast University, Permanent
                        Campus, Tejgaon, Dhaka
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
