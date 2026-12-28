"use client";

import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import {
  FileUser,
  Printer,
  RotateCcw,
  Plus,
  Trash2,
  Download,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Eye,
  PencilLine,
  Cloud,
  CloudCheck,
  CloudUpload,
  Wand2,
  UserCheck,
  ArrowUp,
  ArrowDown,
  Upload,
  FileJson,
  LayoutTemplate,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { usePageOverride } from "@/components/studio/StudioContext";
import { StudioPageHeader, StudioToolbar } from "@/components/studio/StudioUI";
import { formatDhakaTime } from "@/lib/timezone";
import { acquireBodyScrollLock } from "@/lib/scroll-lock";
import {
  EMPTY_RESUME,
  RESUME_TEMPLATES,
  SAMPLE_SEU_RESUME,
  evaluateResumeAts,
  hasResumeContent,
  moveArrayItem,
  normalizeResumeTemplate,
  sanitizeResumeData,
  type ResumeData,
  type ResumeTemplateKey,
} from "@/lib/resume-utils";
import {
  getSeuProfileForResume,
  resetStudentResume,
  saveStudentResume,
} from "./actions";

const LEGACY_STORAGE_KEY = "seu_resume_builder_v1";

const TABS = [
  "Personal",
  "Skills",
  "Education",
  "Projects",
  "Experience",
  "Extras",
] as const;

type TabKey = (typeof TABS)[number];
type SyncState = "idle" | "dirty" | "saving" | "saved" | "error";

const DEGREE_BY_DEPT: Record<string, string> = {
  CSE: "B.Sc. in Computer Science & Engineering",
  SWE: "B.Sc. in Software Engineering",
  EEE: "B.Sc. in Electrical & Electronic Engineering",
  TEX: "B.Sc. in Textile Engineering",
  ARC: "Bachelor of Architecture (B.Arch)",
  PHR: "Bachelor of Pharmacy (B.Pharm)",
  ICT: "B.Sc. in Information & Communication Technology",
  BBA: "Bachelor of Business Administration (BBA)",
  LAW: "Bachelor of Laws (LL.B. Hons.)",
  ENG: "B.A. (Hons.) in English",
  BAN: "B.A. (Hons.) in Bangla",
  ECO: "B.S.S. (Hons.) in Economics",
};

interface Props {
  initialData: ResumeData;
  initialTemplate: ResumeTemplateKey;
  initialExists: boolean;
  initialUpdatedAt: string | null;
  initialError?: string | null;
}

export function ResumeStudioClient({
  initialData,
  initialTemplate,
  initialExists,
  initialUpdatedAt,
  initialError = null,
}: Props) {
  const page = usePageOverride("/dashboard/resume");
  const readOnly = page.isReadOnlyForUser;

  const [data, setData] = useState<ResumeData>(initialData);
  const [template, setTemplate] = useState<ResumeTemplateKey>(initialTemplate);
  const [activeTab, setActiveTab] = useState<TabKey>("Personal");
  const [mobilePane, setMobilePane] = useState<"edit" | "preview">("edit");
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [autofilling, setAutofilling] = useState(false);
  const [polishingKey, setPolishingKey] = useState<string | null>(null);
  const [syncState, setSyncState] = useState<SyncState>(
    initialError ? "error" : initialExists ? "saved" : "idle"
  );
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(initialUpdatedAt);
  const [legacyDraft, setLegacyDraft] = useState<ResumeData | null>(null);
  const [loadFailed] = useState<string | null>(initialError);
  const [syncErrorBanner, setSyncErrorBanner] = useState<string | null>(null);

  const jsonInputRef = useRef<HTMLInputElement>(null);
  const hasEditedRef = useRef(false);
  const skipNextDebounceRef = useRef(false);
  const saveSeqRef = useRef(0);
  const editRevisionRef = useRef(0);
  const lastSavedSnapshotRef = useRef<string | null>(
    initialExists && !initialError
      ? JSON.stringify({ template: initialTemplate, data: initialData })
      : null
  );
  const rateLimitNotifiedRef = useRef(false);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Warn before closing/reloading tab if cloud edits are still unsaved or saving
  useEffect(() => {
    if (syncState !== "dirty" && syncState !== "saving" && syncState !== "error") return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [syncState]);

  useEffect(() => {
    if (!confirmResetOpen) return;
    const releaseLock = acquireBodyScrollLock();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !resetting) setConfirmResetOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      releaseLock();
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [confirmResetOpen, resetting]);

  // Check for legacy localStorage resume draft from before cloud migration
  useEffect(() => {
    try {
      const raw = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (!raw) return;
      const parsed = sanitizeResumeData(JSON.parse(raw));
      if (hasResumeContent(parsed)) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setLegacyDraft(parsed);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const persistToCloud = useCallback(
    async (nextData: ResumeData, nextTemplate: ResumeTemplateKey, showToast = false) => {
      if (readOnly) {
        if (showToast) toast.error("ATS Resume Studio is currently set to read-only by Campus Admin.");
        return false;
      }
      if (loadFailed) {
        if (showToast) toast.error("Reload the page before saving so existing cloud data isn't overwritten.");
        return false;
      }
      const saveRev = editRevisionRef.current;
      const serialized = JSON.stringify({ template: nextTemplate, data: nextData });
      if (serialized === lastSavedSnapshotRef.current) {
        if (editRevisionRef.current === saveRev) {
          setSyncState("saved");
          setSyncErrorBanner(null);
        }
        if (showToast) toast.success("Resume is already synced to your SEU Companion cloud account!");
        return true;
      }

      const seq = ++saveSeqRef.current;
      setSyncState("saving");
      try {
        const res = await saveStudentResume({ data: nextData, template: nextTemplate });
        // Ignore out-of-order stale response if a newer save or reset started
        if (seq !== saveSeqRef.current) return false;
        if (res.error) {
          setSyncState("error");
          const isRateLimit = /too many|rate|try again/i.test(res.error);
          if (isRateLimit) {
            setSyncErrorBanner(res.error);
            if (showToast || !rateLimitNotifiedRef.current) {
              rateLimitNotifiedRef.current = true;
              toast.error(res.error);
            }
          } else if (showToast) {
            toast.error(res.error);
          }
          return false;
        }
        lastSavedSnapshotRef.current = serialized;
        rateLimitNotifiedRef.current = false;
        setSyncErrorBanner(null);
        if (res.updatedAt) setLastSavedAt(res.updatedAt);
        // Never clear "dirty" if newer edits occurred while this save was in flight
        setSyncState(editRevisionRef.current === saveRev ? "saved" : "dirty");
        if (showToast) toast.success("Resume synced to your SEU Companion cloud account!");
        return true;
      } catch {
        if (seq !== saveSeqRef.current) return false;
        setSyncState("error");
        if (showToast) toast.error("Network error syncing resume to cloud.");
        return false;
      }
    },
    [loadFailed, readOnly]
  );

  // Debounced cloud auto-save whenever user modifies resume data or template
  useEffect(() => {
    if (!hasEditedRef.current || loadFailed || readOnly) return;
    if (skipNextDebounceRef.current) {
      skipNextDebounceRef.current = false;
      return;
    }
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);

    saveTimerRef.current = setTimeout(() => {
      void persistToCloud(data, template, false);
    }, 2500);

    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [data, template, persistToCloud, loadFailed, readOnly]);

  const updateData = useCallback(
    (updater: (prev: ResumeData) => ResumeData) => {
      if (readOnly) return;
      hasEditedRef.current = true;
      editRevisionRef.current += 1;
      setSyncState("dirty");
      setData(updater);
    },
    [readOnly]
  );

  const updateTemplate = useCallback(
    (next: ResumeTemplateKey) => {
      if (readOnly) return;
      hasEditedRef.current = true;
      editRevisionRef.current += 1;
      setSyncState("dirty");
      setTemplate(next);
    },
    [readOnly]
  );

  const isGhost = !hasResumeContent(data);
  const ats = useMemo(() => evaluateResumeAts(data), [data]);

  const handleManualSave = async () => {
    if (readOnly) {
      toast.error("ATS Resume Studio is currently set to read-only by Campus Admin.");
      return;
    }
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    hasEditedRef.current = true;
    await persistToCloud(data, template, true);
  };

  const handleImportLegacy = async () => {
    if (!legacyDraft || readOnly || loadFailed) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    hasEditedRef.current = true;
    editRevisionRef.current += 1;
    skipNextDebounceRef.current = true;
    setData(legacyDraft);
    const ok = await persistToCloud(legacyDraft, template, false);
    if (ok) {
      try {
        localStorage.removeItem(LEGACY_STORAGE_KEY);
      } catch {
        // Ignore
      }
      setLegacyDraft(null);
      toast.success("Local resume imported & synced to cloud!");
    } else {
      toast.error("Imported locally, but cloud sync failed — click Save Now to retry.");
    }
  };

  const handleDismissLegacy = () => {
    setLegacyDraft(null);
    try {
      localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch {
      // Ignore
    }
  };

  const handleAutofillProfile = async () => {
    if (readOnly || loadFailed) {
      toast.error(
        loadFailed
          ? "Reload the page before editing so existing cloud data isn't overwritten."
          : "ATS Resume Studio is currently set to read-only by Campus Admin."
      );
      return;
    }
    setAutofilling(true);
    try {
      const res = await getSeuProfileForResume();
      if (res.error || !res.data) {
        toast.error(res.error || "Could not load your SEU profile.");
        return;
      }

      const p = res.data;
      const deptLabel = p.departmentName || "Computer Science & Engineering";
      const cgpaNote = p.cgpa
        ? `CGPA ${p.cgpa} / 4.00${p.earnedCredits > 0 ? ` (${p.earnedCredits} Credits)` : ""}`
        : "";
      const baseDegree =
        (p.departmentCode && DEGREE_BY_DEPT[p.departmentCode]) || `B.Sc. in ${deptLabel}`;
      const degreeLine = [baseDegree, cgpaNote].filter(Boolean).join(" · ");

      hasEditedRef.current = true;
      editRevisionRef.current += 1;
      setSyncState("dirty");
      setData((prev) => {
        const nextLinks = [...prev.links];
        if (
          p.cpHandle &&
          nextLinks.length < 10 &&
          !nextLinks.some((l) => l.url.toLowerCase().includes("codeforces.com"))
        ) {
          nextLinks.push({
            id: `l-cf-${Date.now()}`,
            platform: "Codeforces",
            url: `codeforces.com/profile/${p.cpHandle}`,
          });
        }

        const nextEdu = [...prev.education];
        const seuIdx = nextEdu.findIndex((e) =>
          e.institute.toLowerCase().includes("southeast university")
        );
        if (seuIdx >= 0) {
          nextEdu[seuIdx] = {
            ...nextEdu[seuIdx],
            degree: nextEdu[seuIdx].degree.trim() ? nextEdu[seuIdx].degree : degreeLine,
          };
        } else if (nextEdu.length < 10) {
          nextEdu.unshift({
            id: `ed-seu-${Date.now()}`,
            institute: "Southeast University, Dhaka",
            degree: degreeLine,
            year: p.batch ? `Batch ${p.batch} – Present` : "Present",
          });
        }

        const nextAchievements = [...prev.achievements];
        if (
          p.cpHandle &&
          p.cpMaxRating > 0 &&
          nextAchievements.length < 20 &&
          !nextAchievements.some((a) => a.toLowerCase().includes("codeforces"))
        ) {
          const rankLabel = p.cpRank
            ? p.cpRank.charAt(0).toUpperCase() + p.cpRank.slice(1)
            : "Rated";
          nextAchievements.push(
            `Codeforces ${rankLabel} (${p.cpHandle}) — Max Rating ${p.cpMaxRating}`
          );
        }

        return {
          ...prev,
          name: prev.name.trim() || p.name,
          email: prev.email.trim() || p.email,
          location: prev.location.trim() || "Dhaka, Bangladesh",
          title:
            prev.title.trim() ||
            `${p.departmentCode ? `${p.departmentCode} ` : ""}Undergraduate · Southeast University`,
          links: nextLinks,
          education: nextEdu,
          achievements: nextAchievements,
        };
      });

      toast.success(
        p.cgpa
          ? `Autofilled SEU profile & exact CGPA (${p.cgpa})!`
          : "Autofilled your SEU profile & education!"
      );
    } catch {
      toast.error("Network error while loading your SEU profile. Please try again.");
    } finally {
      setAutofilling(false);
    }
  };

  const handleAiPolish = async (
    key: string,
    fieldType: "summary" | "project" | "experience",
    currentText: string,
    context: string,
    apply: (polished: string) => void
  ) => {
    if (readOnly) {
      toast.error("AI Polish is disabled while ATS Resume Studio is read-only.");
      return;
    }
    const trimmed = currentText.trim();
    if (trimmed.length < 8) {
      toast.info("Write a brief draft first (at least 8 characters), then click AI Polish.");
      return;
    }

    setPolishingKey(key);
    try {
      const res = await fetch("/api/ai/polish-resume", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fieldType, text: trimmed, context: context.slice(0, 180) }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.polished) {
        toast.error(json.error || "Could not polish text right now.");
        return;
      }

      const previous = currentText;
      apply(json.polished);
      toast.success("Polished for ATS impact!", {
        action: {
          label: "Undo",
          onClick: () => apply(previous),
        },
      });
    } catch {
      toast.error("Network error while calling AI Polisher.");
    } finally {
      setPolishingKey(null);
    }
  };

  const handleDownloadPdf = async () => {
    setExporting(true);
    try {
      const { downloadAtsResumePdf, hasUnsupportedPdfChars } = await import("@/lib/pdf-export");
      const payload = isGhost ? SAMPLE_SEU_RESUME : data;
      const hasUnicode = hasUnsupportedPdfChars([
        payload.name,
        payload.title,
        payload.email,
        payload.phone,
        payload.location,
        payload.summary,
        payload.technicalSkills,
        payload.softSkills,
        payload.languages,
        ...payload.links.flatMap((l) => [l.platform, l.url]),
        ...payload.education.flatMap((e) => [e.institute, e.degree, e.year]),
        ...payload.projects.flatMap((p) => [p.name, p.tools, p.description, p.link]),
        ...payload.experience.flatMap((e) => [e.org, e.role, e.duration, e.details]),
        ...payload.achievements,
        ...payload.certifications,
      ]);
      await downloadAtsResumePdf(payload, template);
      if (hasUnicode) {
        toast.info("ATS PDF downloaded — for Bengali or non-Latin glyphs, use Print -> Save as PDF.");
      } else {
        toast.success("Selectable ATS vector PDF downloaded!");
      }
    } catch (err) {
      console.error("Resume PDF error:", err);
      toast.error("Direct PDF failed — try Print / Save PDF.");
    } finally {
      setExporting(false);
    }
  };

  const handleExportJson = () => {
    const payload = {
      version: 2,
      exportedAt: new Date().toISOString(),
      template,
      data,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const safeName = (data.name || "SEU_Resume").replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 40);
    a.href = url;
    a.download = `${safeName}_Backup.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    toast.success("Resume JSON backup exported.");
  };

  const handleImportJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || readOnly || loadFailed) return;
    if (file.size > 512_000) {
      toast.error("Backup JSON file is too large (max 500 KB).");
      return;
    }

    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      const rawData =
        parsed && typeof parsed === "object" && "data" in parsed ? parsed.data : parsed;
      const sanitized = sanitizeResumeData(rawData);
      const nextTpl =
        parsed && typeof parsed === "object" && "template" in parsed
          ? normalizeResumeTemplate(parsed.template)
          : template;

      if (!hasResumeContent(sanitized)) {
        toast.error("That JSON file didn't contain valid resume fields.");
        return;
      }

      hasEditedRef.current = true;
      editRevisionRef.current += 1;
      setSyncState("dirty");
      setData(sanitized);
      setTemplate(nextTpl);
      toast.success("Resume restored from JSON backup!");
    } catch {
      toast.error("Invalid JSON backup file.");
    }
  };

  const handleConfirmReset = async () => {
    if (resetting || readOnly || loadFailed) return;
    setResetting(true);
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    // Invalidate any in-flight save so it can never re-populate the reset cloud row
    saveSeqRef.current++;
    try {
      const res = await resetStudentResume();
      if (res.error) {
        toast.error(res.error);
        setSyncState("error");
      } else {
        hasEditedRef.current = false;
        editRevisionRef.current += 1;
        lastSavedSnapshotRef.current = null;
        setSyncErrorBanner(null);
        setData(EMPTY_RESUME);
        setTemplate("classic");
        setConfirmResetOpen(false);
        try {
          localStorage.removeItem(LEGACY_STORAGE_KEY);
        } catch {
          // Ignore
        }
        setSyncState("idle");
        setLastSavedAt(null);
        toast.info("Cloud resume cleared.");
      }
    } catch {
      toast.error("Network error while clearing cloud resume.");
      setSyncState("error");
    } finally {
      setResetting(false);
    }
  };

  const contactItems = isGhost
    ? ["student@seu.edu.bd", "+880 1XXX-XXXXXX", "Dhaka, Bangladesh"]
    : [
        data.email.trim(),
        data.phone.trim(),
        data.location.trim(),
        ...data.links
          .filter((l) => l.url.trim())
          .map((l) =>
            l.platform.trim() ? `${l.platform.trim()}: ${l.url.trim()}` : l.url.trim()
          ),
      ].filter(Boolean);

  // Template preview classes
  const sheetClass =
    template === "classic"
      ? "font-serif p-4 sm:p-8 xl:p-11 text-[12px] leading-relaxed space-y-5"
      : template === "modern"
        ? "font-sans p-4 sm:p-8 xl:p-11 text-[12px] leading-relaxed space-y-5"
        : "font-sans p-4 sm:p-7 xl:p-8 text-[11px] leading-snug space-y-3.5";

  const headerBorderClass =
    template === "modern" ? "border-b-2 border-[#1e3a5f] pb-3" : "border-b-2 border-black pb-3";

  const nameColorClass = template === "modern" ? "text-[#1e3a5f]" : "text-black";

  const handleHeaderAiPolish = () => {
    if (readOnly) {
      toast.error("AI Polish is disabled while ATS Resume Studio is read-only.");
      return;
    }
    if (data.summary.trim().length >= 8) {
      void handleAiPolish(
        "summary",
        "summary",
        data.summary,
        `${data.title} | Skills: ${data.technicalSkills.slice(0, 100)}`,
        (polished) => updateData((p) => ({ ...p, summary: polished }))
      );
      return;
    }
    setActiveTab("Personal");
    setMobilePane("edit");
    toast.info("Write a brief Summary draft first (at least 8 chars), or use AI Polish inside Projects & Experience.");
  };

  const getTabCount = (tab: TabKey): number | null => {
    if (tab === "Education") return data.education.length || null;
    if (tab === "Projects") return data.projects.length || null;
    if (tab === "Experience") return data.experience.length || null;
    if (tab === "Extras") {
      const count =
        data.achievements.filter((a) => a.trim()).length +
        data.certifications.filter((c) => c.trim()).length;
      return count || null;
    }
    return null;
  };

  const activeTemplateMeta =
    RESUME_TEMPLATES.find((t) => t.key === template) ?? RESUME_TEMPLATES[0];

  const sectionHeadingClass =
    template === "modern"
      ? "text-xs font-bold uppercase tracking-wider text-[#1e3a5f] border-b border-[#1e3a5f]/70 pb-0.5 mb-1.5"
      : template === "compact"
        ? "text-[11px] font-bold uppercase tracking-wider text-black border-b border-neutral-400 pb-0.5 mb-1"
        : "text-xs font-bold uppercase tracking-wider text-black border-b border-neutral-400 pb-0.5 mb-1.5";

  const syncStatusPill = (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
        syncState === "saved"
          ? "bg-success/10 border-success/30 text-success"
          : syncState === "saving"
            ? "bg-accent/10 border-accent/30 text-accent"
            : syncState === "error"
              ? "bg-danger/10 border-danger/30 text-danger"
              : "bg-bg-card border-border/80 text-text-muted"
      }`}
    >
      {syncState === "saving" ? (
        <>
          <Loader2 className="w-3 h-3 animate-spin" /> Syncing…
        </>
      ) : syncState === "saved" ? (
        <>
          <CloudCheck className="w-3 h-3" /> Synced
          {lastSavedAt ? (
            <span className="font-mono tabular-nums" suppressHydrationWarning>
              {" "}
              · {formatDhakaTime(new Date(lastSavedAt))}
            </span>
          ) : null}
        </>
      ) : syncState === "dirty" ? (
        <>
          <CloudUpload className="w-3 h-3" /> Unsaved
        </>
      ) : syncState === "error" ? (
        <>
          <AlertCircle className="w-3 h-3" /> Sync failed
        </>
      ) : (
        <>
          <Cloud className="w-3 h-3" /> Cloud Ready
        </>
      )}
    </span>
  );

  return (
    <div className="max-w-[1440px] mx-auto space-y-4 pb-20 xl:pb-0 print:pb-0 print:space-y-0">
      {loadFailed && (
        <div
          role="alert"
          className="no-print studio-card p-3.5 border-danger/40 bg-danger/10 text-xs text-danger flex flex-wrap items-center justify-between gap-3"
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            {loadFailed} Cloud saving is paused to protect your existing resume.
          </span>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-3 py-1.5 rounded-xl bg-bg-card border border-border text-text-primary font-semibold hover:border-border-hover transition-colors duration-150"
          >
            Reload Page
          </button>
        </div>
      )}

      {syncErrorBanner && !loadFailed && (
        <div
          role="alert"
          className="no-print studio-card p-3.5 border-amber-500/40 bg-amber-500/10 text-xs text-amber-700 dark:text-amber-300 flex flex-wrap items-center justify-between gap-3"
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            {syncErrorBanner}
          </span>
          <button
            type="button"
            onClick={() => setSyncErrorBanner(null)}
            aria-label="Dismiss sync notice"
            className="p-1 rounded-lg hover:bg-bg-card transition-colors duration-150"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Unified Studio Header */}
      <StudioPageHeader
        routePath="/dashboard/resume"
        className="no-print"
        icon={<FileUser className="w-5 h-5" />}
        iconAccent="from-sky-400 to-blue-500"
        title="ATS Resume Studio"
        subtitle="Cloud-synced across devices · 3 selectable-text vector PDF templates, AI impact polishing & 1-click SEU autofill."
        statusPill={syncStatusPill}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={polishingKey !== null || readOnly}
              onClick={handleHeaderAiPolish}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-sky-500/35 bg-sky-500/10 text-xs font-semibold text-sky-700 dark:text-sky-300 hover:bg-sky-500/20 transition-colors duration-150 disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {polishingKey === "summary" ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Wand2 className="w-3.5 h-3.5" />
              )}
              AI Polish
            </button>

            <button
              type="button"
              onClick={handleManualSave}
              disabled={syncState === "saving" || Boolean(loadFailed) || readOnly}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border/80 bg-bg-card text-xs font-semibold text-text-secondary hover:text-text-primary hover:border-border-hover transition-colors duration-150 disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <CloudUpload className="w-3.5 h-3.5" /> Save
            </button>

            <button
              type="button"
              disabled={exporting}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-semibold hover:opacity-95 transition-opacity duration-150 disabled:opacity-50 shadow-xs"
            >
              {exporting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              Export PDF
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border/80 bg-bg-card text-xs font-semibold text-text-primary hover:border-border-hover transition-colors duration-150"
            >
              <Printer className="w-3.5 h-3.5" /> Print
            </button>
          </div>
        }
      />

      {/* Quick Utilities Toolbar */}
      <StudioToolbar className="no-print justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={autofilling || readOnly || Boolean(loadFailed)}
            onClick={handleAutofillProfile}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-accent/35 bg-accent/10 text-xs font-semibold text-accent hover:bg-accent/20 transition-colors duration-150 disabled:opacity-45 disabled:cursor-not-allowed"
          >
            {autofilling ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <UserCheck className="w-3.5 h-3.5" />
            )}
            Autofill SEU Profile &amp; CGPA
          </button>

          <button
            type="button"
            disabled={readOnly || Boolean(loadFailed)}
            onClick={() => {
              if (readOnly || loadFailed) return;
              hasEditedRef.current = true;
              editRevisionRef.current += 1;
              setSyncState("dirty");
              setData(SAMPLE_SEU_RESUME);
              toast.success("Loaded sample SEU CSE resume!");
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border/80 bg-bg-card text-xs font-semibold text-text-secondary hover:text-text-primary hover:border-border-hover transition-colors duration-150 disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <Sparkles className="w-3.5 h-3.5 text-accent" /> Load Sample
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportJson}
            title="Download JSON backup"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-border/80 bg-bg-card text-xs font-medium text-text-secondary hover:text-text-primary hover:border-border-hover transition-colors duration-150"
          >
            <FileJson className="w-3.5 h-3.5" /> Backup JSON
          </button>

          <button
            type="button"
            disabled={readOnly || Boolean(loadFailed)}
            onClick={() => jsonInputRef.current?.click()}
            title="Restore JSON backup"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-border/80 bg-bg-card text-xs font-medium text-text-secondary hover:text-text-primary hover:border-border-hover transition-colors duration-150 disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <Upload className="w-3.5 h-3.5" /> Restore
          </button>
          <input
            ref={jsonInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportJsonFile}
            className="hidden"
          />

          <button
            type="button"
            disabled={readOnly || Boolean(loadFailed)}
            onClick={() => setConfirmResetOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-border/80 bg-bg-card text-xs font-medium text-text-muted hover:text-danger hover:border-danger/40 transition-colors duration-150 disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset
          </button>
        </div>
      </StudioToolbar>

      {/* Legacy localStorage migration banner */}
      {legacyDraft && (
        <div className="no-print studio-card p-3.5 border-accent/40 bg-accent/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <CloudUpload className="w-4 h-4 text-accent mt-0.5 flex-shrink-0" />
            <div>
              <p className="text-xs font-bold text-text-primary">
                Found a saved resume draft on this browser
                {legacyDraft.name ? ` (“${legacyDraft.name}”)` : ""}
              </p>
              <p className="text-[11px] text-text-secondary">
                Import it into your signed-in cloud Resume Studio so it stays backed up across all
                your devices.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 self-end sm:self-auto">
            <button
              type="button"
              disabled={readOnly || Boolean(loadFailed)}
              onClick={handleImportLegacy}
              className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-semibold hover:opacity-95 transition-opacity duration-150 disabled:opacity-45 disabled:cursor-not-allowed"
            >
              Import to Cloud
            </button>
            <button
              type="button"
              onClick={handleDismissLegacy}
              aria-label="Dismiss browser draft"
              className="p-1.5 rounded-lg text-text-muted hover:text-text-primary transition-colors duration-150"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Template Switcher + ATS Readiness Bar */}
      <div className="no-print grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-5 studio-card p-4 space-y-2.5 min-w-0">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-text-primary">
              <LayoutTemplate className="w-3.5 h-3.5 text-sky-500 dark:text-sky-400" /> ATS PDF Template
            </span>
            <span className="text-[11px] text-text-muted font-mono tabular-nums">
              {ats.wordCount} words · {ats.pageEstimate}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {RESUME_TEMPLATES.map((tpl) => {
              const active = template === tpl.key;
              return (
                <button
                  key={tpl.key}
                  type="button"
                  disabled={readOnly}
                  onClick={() => updateTemplate(tpl.key)}
                  className={`text-left p-2.5 rounded-xl border transition-colors duration-150 disabled:cursor-not-allowed ${
                    active
                      ? "bg-accent/12 border-accent text-text-primary shadow-xs"
                      : "bg-bg-input border-border/80 text-text-secondary hover:border-border-hover"
                  }`}
                >
                  <p className={`text-xs font-bold ${active ? "text-accent" : "text-text-primary"}`}>
                    {tpl.name}
                  </p>
                  <p className="text-[10px] text-text-muted mt-0.5 leading-tight">{tpl.tagline}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="xl:col-span-7 studio-card p-4 flex flex-col justify-between gap-2.5 min-w-0">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="text-2xl font-extrabold font-mono tabular-nums text-accent">
                {ats.score}%
              </div>
              <div>
                <p className="text-xs font-bold text-text-primary">ATS Readiness Score</p>
                <p className="text-[11px] text-text-muted">
                  Includes action-verb &amp; quantified-impact checks for real recruiter parsers.
                </p>
              </div>
            </div>
            <div className="hidden sm:block w-32 h-2 rounded-full bg-bg-input overflow-hidden border border-border/80">
              <div
                className="h-full bg-gradient-to-r from-sky-400 via-accent to-success transition-[width] duration-200"
                style={{ width: `${ats.score}%` }}
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {ats.checks.map((c) => (
              <span
                key={c.label}
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${
                  c.ok
                    ? "bg-success/10 border-success/30 text-success"
                    : "bg-bg-input border-border/80 text-text-muted"
                }`}
              >
                {c.ok ? (
                  <CheckCircle2 className="w-3 h-3" />
                ) : (
                  <AlertCircle className="w-3 h-3" />
                )}
                {c.label}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Main Split Editor + A4 Live Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 print:block gap-5 items-start">
        {/* Editor Panel */}
        <div
          className={`no-print xl:col-span-5 min-w-0 studio-card overflow-hidden ${
            mobilePane === "preview" ? "hidden xl:block" : ""
          }`}
        >
          <div className="px-3.5 py-3 border-b border-border/80 bg-bg-sidebar/40">
            <div className="flex flex-wrap gap-1 p-1 rounded-xl bg-bg-input border border-border/80">
              {TABS.map((t) => {
                const count = getTabCount(t);
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setActiveTab(t)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors duration-150 ${
                      activeTab === t
                        ? "bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 shadow-xs"
                        : "text-text-secondary hover:text-text-primary"
                    }`}
                  >
                    <span>{t}</span>
                    {count !== null && (
                      <span
                        className={`font-mono tabular-nums text-[10px] px-1.5 py-0.25 rounded-full ${
                          activeTab === t
                            ? "bg-slate-950/15 text-slate-950"
                            : "bg-bg-card text-text-muted"
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-4 sm:p-5 space-y-4">
          {activeTab === "Personal" && (
            <div className="space-y-3">
              {[
                { k: "name", label: "Full Name", ph: "e.g. A Muhammad Arman", maxLen: 120 },
                {
                  k: "title",
                  label: "Headline / Target Role",
                  ph: "e.g. B.Sc. in CSE Student · Full-Stack Developer",
                  maxLen: 160,
                },
                { k: "email", label: "Email", ph: "you@seu.edu.bd", maxLen: 120 },
                { k: "phone", label: "Phone", ph: "+880 1XXX-XXXXXX", maxLen: 40 },
                { k: "location", label: "Location", ph: "Dhaka, Bangladesh", maxLen: 120 },
              ].map((f) => (
                <label key={f.k} className="block">
                  <span className="text-[11px] font-semibold text-text-secondary">{f.label}</span>
                  <input
                    type="text"
                    readOnly={readOnly}
                    maxLength={f.maxLen}
                    value={data[f.k as keyof ResumeData] as string}
                    onChange={(e) =>
                      updateData((p) => ({ ...p, [f.k]: e.target.value }))
                    }
                    placeholder={f.ph}
                    className="studio-input mt-1 w-full px-3 py-2 text-base sm:text-xs"
                  />
                </label>
              ))}

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-text-secondary">
                    Professional Summary
                  </span>
                  <button
                    type="button"
                    disabled={polishingKey !== null || readOnly}
                    onClick={() =>
                      handleAiPolish(
                        "summary",
                        "summary",
                        data.summary,
                        `${data.title} | Skills: ${data.technicalSkills.slice(0, 100)}`,
                        (polished) => updateData((p) => ({ ...p, summary: polished }))
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500/12 border border-sky-500/30 text-[11px] font-semibold text-sky-700 dark:text-sky-300 hover:bg-sky-500/20 transition-colors duration-150 disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    {polishingKey === "summary" ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Wand2 className="w-3 h-3" />
                    )}
                    AI Polish
                  </button>
                </div>
                <textarea
                  rows={3}
                  readOnly={readOnly}
                  maxLength={1500}
                  value={data.summary}
                  onChange={(e) => updateData((p) => ({ ...p, summary: e.target.value }))}
                  placeholder="Motivated CSE undergraduate at Southeast University focused on..."
                  className="studio-input w-full px-3 py-2 text-base sm:text-xs leading-relaxed"
                />
              </div>

              {/* Links */}
              <div className="pt-3 border-t border-border/80 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-text-primary">
                    Links (GitHub / LinkedIn / Codeforces)
                  </span>
                  <button
                    type="button"
                    disabled={data.links.length >= 10 || readOnly}
                    onClick={() =>
                      updateData((p) =>
                        p.links.length >= 10
                          ? p
                          : {
                              ...p,
                              links: [...p.links, { id: `l-${Date.now()}`, platform: "GitHub", url: "" }],
                            }
                      )
                    }
                    className="inline-flex items-center gap-1 text-xs text-accent font-semibold hover:opacity-85 transition-opacity duration-150 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Link{" "}
                    <span className="font-mono tabular-nums">({data.links.length}/10)</span>
                  </button>
                </div>
                {data.links.map((lk, idx) => (
                  <div
                    key={lk.id}
                    className="flex flex-wrap items-center gap-1.5 p-2 rounded-xl bg-bg-sidebar/50 border border-border/80"
                  >
                    <input
                      type="text"
                      readOnly={readOnly}
                      maxLength={40}
                      value={lk.platform}
                      onChange={(e) =>
                        updateData((p) => ({
                          ...p,
                          links: p.links.map((x) =>
                            x.id === lk.id ? { ...x, platform: e.target.value } : x
                          ),
                        }))
                      }
                      placeholder="GitHub"
                      className="studio-input w-28 sm:w-24 min-w-0 px-2.5 py-1.5 text-base sm:text-xs"
                    />
                    <input
                      type="text"
                      readOnly={readOnly}
                      maxLength={240}
                      value={lk.url}
                      onChange={(e) =>
                        updateData((p) => ({
                          ...p,
                          links: p.links.map((x) =>
                            x.id === lk.id ? { ...x, url: e.target.value } : x
                          ),
                        }))
                      }
                      placeholder="github.com/username"
                      className="studio-input flex-1 min-w-[160px] w-full sm:w-auto px-2.5 py-1.5 text-base sm:text-xs"
                    />
                    <div className="flex items-center gap-0.5 flex-shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0 || readOnly}
                        aria-label="Move link up"
                        onClick={() =>
                          updateData((p) => ({ ...p, links: moveArrayItem(p.links, idx, -1) }))
                        }
                        className="p-2 sm:p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-card transition-colors duration-150 disabled:opacity-30"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === data.links.length - 1 || readOnly}
                        aria-label="Move link down"
                        onClick={() =>
                          updateData((p) => ({ ...p, links: moveArrayItem(p.links, idx, 1) }))
                        }
                        className="p-2 sm:p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-card transition-colors duration-150 disabled:opacity-30"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={readOnly}
                        aria-label={`Remove ${lk.platform || "link"}`}
                        onClick={() =>
                          updateData((p) => ({
                            ...p,
                            links: p.links.filter((x) => x.id !== lk.id),
                          }))
                        }
                        className="p-2 sm:p-1.5 rounded-lg text-text-muted hover:text-danger hover:bg-danger/10 transition-colors duration-150 disabled:opacity-30"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === "Skills" && (
            <div className="space-y-3.5">
              <label className="block">
                <span className="text-[11px] font-semibold text-text-secondary">
                  Technical Skills (comma-separated)
                </span>
                <textarea
                  rows={3}
                  readOnly={readOnly}
                  maxLength={1000}
                  value={data.technicalSkills}
                  onChange={(e) => updateData((p) => ({ ...p, technicalSkills: e.target.value }))}
                  placeholder="TypeScript, React, Next.js, Node.js, PostgreSQL, Prisma, C++, Java"
                  className="studio-input mt-1 w-full px-3 py-2 text-base sm:text-xs leading-relaxed"
                />
              </label>
              <label className="block">
                <span className="text-[11px] font-semibold text-text-secondary">Soft Skills</span>
                <input
                  type="text"
                  readOnly={readOnly}
                  maxLength={500}
                  value={data.softSkills}
                  onChange={(e) => updateData((p) => ({ ...p, softSkills: e.target.value }))}
                  placeholder="Problem Solving, Teamwork, Technical Writing"
                  className="studio-input mt-1 w-full px-3 py-2 text-base sm:text-xs"
                />
              </label>
              <label className="block">
                <span className="text-[11px] font-semibold text-text-secondary">Languages</span>
                <input
                  type="text"
                  readOnly={readOnly}
                  maxLength={300}
                  value={data.languages}
                  onChange={(e) => updateData((p) => ({ ...p, languages: e.target.value }))}
                  placeholder="Bangla (Native), English (Professional)"
                  className="studio-input mt-1 w-full px-3 py-2 text-base sm:text-xs"
                />
              </label>
            </div>
          )}

          {activeTab === "Education" && (
            <div className="space-y-3">
              <button
                type="button"
                disabled={data.education.length >= 10 || readOnly}
                onClick={() =>
                  updateData((p) =>
                    p.education.length >= 10
                      ? p
                      : {
                          ...p,
                          education: [
                            ...p.education,
                            {
                              id: `ed-${Date.now()}`,
                              institute: "Southeast University, Dhaka",
                              degree: "B.Sc. in Computer Science & Engineering",
                              year: "2023 – Present",
                            },
                          ],
                        }
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-semibold hover:opacity-95 transition-opacity duration-150 disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Plus className="w-3.5 h-3.5" /> Add Education{" "}
                <span className="font-mono tabular-nums">({data.education.length}/10)</span>
              </button>
              {data.education.map((ed, idx) => (
                <div
                  key={ed.id}
                  className="p-3.5 rounded-xl bg-bg-sidebar/50 border border-border/80 space-y-2.5"
                >
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      readOnly={readOnly}
                      maxLength={160}
                      value={ed.institute}
                      onChange={(e) =>
                        updateData((p) => ({
                          ...p,
                          education: p.education.map((x) =>
                            x.id === ed.id ? { ...x, institute: e.target.value } : x
                          ),
                        }))
                      }
                      placeholder="University / College"
                      className="studio-input flex-1 min-w-0 px-2.5 py-1.5 text-base sm:text-xs"
                    />
                    <button
                      type="button"
                      disabled={idx === 0 || readOnly}
                      aria-label="Move education up"
                      onClick={() =>
                        updateData((p) => ({
                          ...p,
                          education: moveArrayItem(p.education, idx, -1),
                        }))
                      }
                      className="p-2 sm:p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-card transition-colors duration-150 disabled:opacity-30 flex-shrink-0"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === data.education.length - 1 || readOnly}
                      aria-label="Move education down"
                      onClick={() =>
                        updateData((p) => ({
                          ...p,
                          education: moveArrayItem(p.education, idx, 1),
                        }))
                      }
                      className="p-2 sm:p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-card transition-colors duration-150 disabled:opacity-30 flex-shrink-0"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={readOnly}
                      aria-label={`Remove ${ed.institute || "education"}`}
                      onClick={() =>
                        updateData((p) => ({
                          ...p,
                          education: p.education.filter((x) => x.id !== ed.id),
                        }))
                      }
                      className="p-2 sm:p-1.5 rounded-lg text-text-muted hover:text-danger hover:bg-danger/10 transition-colors duration-150 disabled:opacity-30 flex-shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      readOnly={readOnly}
                      maxLength={200}
                      value={ed.degree}
                      onChange={(e) =>
                        updateData((p) => ({
                          ...p,
                          education: p.education.map((x) =>
                            x.id === ed.id ? { ...x, degree: e.target.value } : x
                          ),
                        }))
                      }
                      placeholder="Degree & CGPA"
                      className="studio-input sm:col-span-2 w-full min-w-0 px-2.5 py-1.5 text-base sm:text-xs"
                    />
                    <input
                      type="text"
                      readOnly={readOnly}
                      maxLength={40}
                      value={ed.year}
                      onChange={(e) =>
                        updateData((p) => ({
                          ...p,
                          education: p.education.map((x) =>
                            x.id === ed.id ? { ...x, year: e.target.value } : x
                          ),
                        }))
                      }
                      placeholder="2023–2027"
                      className="studio-input w-full min-w-0 px-2.5 py-1.5 text-base sm:text-xs"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeTab === "Projects" && (
            <div className="space-y-3">
              <button
                type="button"
                disabled={data.projects.length >= 15 || readOnly}
                onClick={() =>
                  updateData((p) =>
                    p.projects.length >= 15
                      ? p
                      : {
                          ...p,
                          projects: [
                            ...p.projects,
                            { id: `pr-${Date.now()}`, name: "", tools: "", description: "", link: "" },
                          ],
                        }
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-semibold hover:opacity-95 transition-opacity duration-150 disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Plus className="w-3.5 h-3.5" /> Add Project{" "}
                <span className="font-mono tabular-nums">({data.projects.length}/15)</span>
              </button>
              {data.projects.map((pr, idx) => (
                <div
                  key={pr.id}
                  className="p-3.5 rounded-xl bg-bg-sidebar/50 border border-border/80 space-y-2.5"
                >
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      readOnly={readOnly}
                      maxLength={140}
                      value={pr.name}
                      onChange={(e) =>
                        updateData((p) => ({
                          ...p,
                          projects: p.projects.map((x) =>
                            x.id === pr.id ? { ...x, name: e.target.value } : x
                          ),
                        }))
                      }
                      placeholder="Project Name"
                      className="studio-input flex-1 min-w-0 px-2.5 py-1.5 text-base sm:text-xs"
                    />
                    <button
                      type="button"
                      disabled={idx === 0 || readOnly}
                      aria-label="Move project up"
                      onClick={() =>
                        updateData((p) => ({
                          ...p,
                          projects: moveArrayItem(p.projects, idx, -1),
                        }))
                      }
                      className="p-2 sm:p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-card transition-colors duration-150 disabled:opacity-30 flex-shrink-0"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === data.projects.length - 1 || readOnly}
                      aria-label="Move project down"
                      onClick={() =>
                        updateData((p) => ({
                          ...p,
                          projects: moveArrayItem(p.projects, idx, 1),
                        }))
                      }
                      className="p-2 sm:p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-card transition-colors duration-150 disabled:opacity-30 flex-shrink-0"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={readOnly}
                      aria-label={`Remove ${pr.name || "project"}`}
                      onClick={() =>
                        updateData((p) => ({
                          ...p,
                          projects: p.projects.filter((x) => x.id !== pr.id),
                        }))
                      }
                      className="p-2 sm:p-1.5 rounded-lg text-text-muted hover:text-danger hover:bg-danger/10 transition-colors duration-150 disabled:opacity-30 flex-shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      readOnly={readOnly}
                      maxLength={200}
                      value={pr.tools}
                      onChange={(e) =>
                        updateData((p) => ({
                          ...p,
                          projects: p.projects.map((x) =>
                            x.id === pr.id ? { ...x, tools: e.target.value } : x
                          ),
                        }))
                      }
                      placeholder="Tech stack (Next.js, Prisma)"
                      className="studio-input w-full min-w-0 px-2.5 py-1.5 text-base sm:text-xs"
                    />
                    <input
                      type="text"
                      readOnly={readOnly}
                      maxLength={240}
                      value={pr.link}
                      onChange={(e) =>
                        updateData((p) => ({
                          ...p,
                          projects: p.projects.map((x) =>
                            x.id === pr.id ? { ...x, link: e.target.value } : x
                          ),
                        }))
                      }
                      placeholder="GitHub / Live URL (optional)"
                      className="studio-input w-full min-w-0 px-2.5 py-1.5 text-base sm:text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-text-secondary">
                        Impact &amp; Architecture
                      </span>
                      <button
                        type="button"
                        disabled={polishingKey !== null || readOnly}
                        onClick={() =>
                          handleAiPolish(
                            `pr-${pr.id}`,
                            "project",
                            pr.description,
                            `${pr.name} (${pr.tools})`,
                            (polished) =>
                              updateData((p) => ({
                                ...p,
                                projects: p.projects.map((x) =>
                                  x.id === pr.id ? { ...x, description: polished } : x
                                ),
                              }))
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500/12 border border-sky-500/30 text-[11px] font-semibold text-sky-700 dark:text-sky-300 hover:bg-sky-500/20 transition-colors duration-150 disabled:opacity-45 disabled:cursor-not-allowed"
                      >
                        {polishingKey === `pr-${pr.id}` ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Wand2 className="w-3 h-3" />
                        )}
                        AI Polish
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      readOnly={readOnly}
                      maxLength={1500}
                      value={pr.description}
                      onChange={(e) =>
                        updateData((p) => ({
                          ...p,
                          projects: p.projects.map((x) =>
                            x.id === pr.id ? { ...x, description: e.target.value } : x
                          ),
                        }))
                      }
                      placeholder="Key impact & features built..."
                      className="studio-input w-full px-2.5 py-1.5 text-base sm:text-xs leading-relaxed"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeTab === "Experience" && (
            <div className="space-y-3">
              <button
                type="button"
                disabled={data.experience.length >= 15 || readOnly}
                onClick={() =>
                  updateData((p) =>
                    p.experience.length >= 15
                      ? p
                      : {
                          ...p,
                          experience: [
                            ...p.experience,
                            { id: `ex-${Date.now()}`, org: "", role: "", duration: "", details: "" },
                          ],
                        }
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-semibold hover:opacity-95 transition-opacity duration-150 disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Plus className="w-3.5 h-3.5" /> Add Experience{" "}
                <span className="font-mono tabular-nums">({data.experience.length}/15)</span>
              </button>
              {data.experience.map((ex, idx) => (
                <div
                  key={ex.id}
                  className="p-3.5 rounded-xl bg-bg-sidebar/50 border border-border/80 space-y-2.5"
                >
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      readOnly={readOnly}
                      maxLength={140}
                      value={ex.role}
                      onChange={(e) =>
                        updateData((p) => ({
                          ...p,
                          experience: p.experience.map((x) =>
                            x.id === ex.id ? { ...x, role: e.target.value } : x
                          ),
                        }))
                      }
                      placeholder="Role / Title"
                      className="studio-input flex-1 min-w-0 px-2.5 py-1.5 text-base sm:text-xs"
                    />
                    <button
                      type="button"
                      disabled={idx === 0 || readOnly}
                      aria-label="Move experience up"
                      onClick={() =>
                        updateData((p) => ({
                          ...p,
                          experience: moveArrayItem(p.experience, idx, -1),
                        }))
                      }
                      className="p-2 sm:p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-card transition-colors duration-150 disabled:opacity-30 flex-shrink-0"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === data.experience.length - 1 || readOnly}
                      aria-label="Move experience down"
                      onClick={() =>
                        updateData((p) => ({
                          ...p,
                          experience: moveArrayItem(p.experience, idx, 1),
                        }))
                      }
                      className="p-2 sm:p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-card transition-colors duration-150 disabled:opacity-30 flex-shrink-0"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={readOnly}
                      aria-label={`Remove ${ex.role || "experience"}`}
                      onClick={() =>
                        updateData((p) => ({
                          ...p,
                          experience: p.experience.filter((x) => x.id !== ex.id),
                        }))
                      }
                      className="p-2 sm:p-1.5 rounded-lg text-text-muted hover:text-danger hover:bg-danger/10 transition-colors duration-150 disabled:opacity-30 flex-shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      readOnly={readOnly}
                      maxLength={140}
                      value={ex.org}
                      onChange={(e) =>
                        updateData((p) => ({
                          ...p,
                          experience: p.experience.map((x) =>
                            x.id === ex.id ? { ...x, org: e.target.value } : x
                          ),
                        }))
                      }
                      placeholder="Organization / Club"
                      className="studio-input w-full min-w-0 px-2.5 py-1.5 text-base sm:text-xs"
                    />
                    <input
                      type="text"
                      readOnly={readOnly}
                      maxLength={60}
                      value={ex.duration}
                      onChange={(e) =>
                        updateData((p) => ({
                          ...p,
                          experience: p.experience.map((x) =>
                            x.id === ex.id ? { ...x, duration: e.target.value } : x
                          ),
                        }))
                      }
                      placeholder="Jan 2025 – Present"
                      className="studio-input w-full min-w-0 px-2.5 py-1.5 text-base sm:text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-text-secondary">
                        Responsibilities &amp; Results
                      </span>
                      <button
                        type="button"
                        disabled={polishingKey !== null || readOnly}
                        onClick={() =>
                          handleAiPolish(
                            `ex-${ex.id}`,
                            "experience",
                            ex.details,
                            `${ex.role} at ${ex.org}`,
                            (polished) =>
                              updateData((p) => ({
                                ...p,
                                experience: p.experience.map((x) =>
                                  x.id === ex.id ? { ...x, details: polished } : x
                                ),
                              }))
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500/12 border border-sky-500/30 text-[11px] font-semibold text-sky-700 dark:text-sky-300 hover:bg-sky-500/20 transition-colors duration-150 disabled:opacity-45 disabled:cursor-not-allowed"
                      >
                        {polishingKey === `ex-${ex.id}` ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Wand2 className="w-3 h-3" />
                        )}
                        AI Polish
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      readOnly={readOnly}
                      maxLength={1500}
                      value={ex.details}
                      onChange={(e) =>
                        updateData((p) => ({
                          ...p,
                          experience: p.experience.map((x) =>
                            x.id === ex.id ? { ...x, details: e.target.value } : x
                          ),
                        }))
                      }
                      placeholder="Key responsibilities and outcomes..."
                      className="studio-input w-full px-2.5 py-1.5 text-base sm:text-xs leading-relaxed"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeTab === "Extras" && (
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-text-primary">Achievements</span>
                  <button
                    type="button"
                    disabled={data.achievements.length >= 20 || readOnly}
                    onClick={() =>
                      updateData((p) =>
                        p.achievements.length >= 20
                          ? p
                          : { ...p, achievements: [...p.achievements, ""] }
                      )
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:opacity-85 transition-opacity duration-150 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add{" "}
                    <span className="font-mono tabular-nums">({data.achievements.length}/20)</span>
                  </button>
                </div>
                {data.achievements.map((a, i) => (
                  <div
                    key={i}
                    className="flex items-center gap-1.5 p-2 rounded-xl bg-bg-sidebar/50 border border-border/80"
                  >
                    <input
                      type="text"
                      readOnly={readOnly}
                      maxLength={300}
                      value={a}
                      onChange={(e) =>
                        updateData((p) => ({
                          ...p,
                          achievements: p.achievements.map((v, idx) =>
                            idx === i ? e.target.value : v
                          ),
                        }))
                      }
                      placeholder="e.g. ICPC Dhaka Regionalist 2025"
                      className="studio-input flex-1 min-w-0 px-2.5 py-1.5 text-base sm:text-xs"
                    />
                    <button
                      type="button"
                      disabled={i === 0 || readOnly}
                      aria-label="Move achievement up"
                      onClick={() =>
                        updateData((p) => ({
                          ...p,
                          achievements: moveArrayItem(p.achievements, i, -1),
                        }))
                      }
                      className="p-2 sm:p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-card transition-colors duration-150 disabled:opacity-30 flex-shrink-0"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={i === data.achievements.length - 1 || readOnly}
                      aria-label="Move achievement down"
                      onClick={() =>
                        updateData((p) => ({
                          ...p,
                          achievements: moveArrayItem(p.achievements, i, 1),
                        }))
                      }
                      className="p-2 sm:p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-card transition-colors duration-150 disabled:opacity-30 flex-shrink-0"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={readOnly}
                      aria-label={`Remove achievement ${i + 1}`}
                      onClick={() =>
                        updateData((p) => ({
                          ...p,
                          achievements: p.achievements.filter((_, idx) => idx !== i),
                        }))
                      }
                      className="p-2 sm:p-1.5 rounded-lg text-text-muted hover:text-danger hover:bg-danger/10 transition-colors duration-150 disabled:opacity-30 flex-shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="space-y-2 pt-3 border-t border-border/80">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-text-primary">Certifications</span>
                  <button
                    type="button"
                    disabled={data.certifications.length >= 20 || readOnly}
                    onClick={() =>
                      updateData((p) =>
                        p.certifications.length >= 20
                          ? p
                          : { ...p, certifications: [...p.certifications, ""] }
                      )
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:opacity-85 transition-opacity duration-150 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add{" "}
                    <span className="font-mono tabular-nums">({data.certifications.length}/20)</span>
                  </button>
                </div>
                {data.certifications.map((c, i) => (
                  <div
                    key={i}
                    className="flex items-center gap-1.5 p-2 rounded-xl bg-bg-sidebar/50 border border-border/80"
                  >
                    <input
                      type="text"
                      readOnly={readOnly}
                      maxLength={300}
                      value={c}
                      onChange={(e) =>
                        updateData((p) => ({
                          ...p,
                          certifications: p.certifications.map((v, idx) =>
                            idx === i ? e.target.value : v
                          ),
                        }))
                      }
                      placeholder="e.g. AWS Cloud Practitioner"
                      className="studio-input flex-1 min-w-0 px-2.5 py-1.5 text-base sm:text-xs"
                    />
                    <button
                      type="button"
                      disabled={i === 0 || readOnly}
                      aria-label="Move certification up"
                      onClick={() =>
                        updateData((p) => ({
                          ...p,
                          certifications: moveArrayItem(p.certifications, i, -1),
                        }))
                      }
                      className="p-2 sm:p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-card transition-colors duration-150 disabled:opacity-30 flex-shrink-0"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={i === data.certifications.length - 1 || readOnly}
                      aria-label="Move certification down"
                      onClick={() =>
                        updateData((p) => ({
                          ...p,
                          certifications: moveArrayItem(p.certifications, i, 1),
                        }))
                      }
                      className="p-2 sm:p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-card transition-colors duration-150 disabled:opacity-30 flex-shrink-0"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={readOnly}
                      aria-label={`Remove certification ${i + 1}`}
                      onClick={() =>
                        updateData((p) => ({
                          ...p,
                          certifications: p.certifications.filter((_, idx) => idx !== i),
                        }))
                      }
                      className="p-2 sm:p-1.5 rounded-lg text-text-muted hover:text-danger hover:bg-danger/10 transition-colors duration-150 disabled:opacity-30 flex-shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
          </div>
        </div>

        {/* Live A4 ATS Sheet Preview */}
        <div
          className={`xl:col-span-7 min-w-0 print:block ${
            mobilePane === "edit" ? "hidden xl:block" : "block"
          }`}
        >
          <div className="studio-card overflow-hidden print:overflow-visible print:border-0 print:bg-transparent print:shadow-none print:rounded-none">
            <div className="no-print px-4 py-2.5 border-b border-border/80 bg-bg-sidebar/50 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2 h-2 rounded-full bg-emerald-400 flex-shrink-0" />
                <span className="text-xs font-bold text-text-primary truncate">
                  Live A4 Preview
                </span>
                <span className="studio-pill text-[10px]">{activeTemplateMeta.name}</span>
                {isGhost && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-accent/12 border border-accent/25 text-accent text-[10px] font-semibold">
                    Sample Placeholder
                  </span>
                )}
              </div>
              <span className="text-[11px] text-text-muted font-mono tabular-nums flex-shrink-0">
                {ats.wordCount}w · {ats.pageEstimate}
              </span>
            </div>

            <div className="p-3 sm:p-5 bg-bg-sidebar/40 flex justify-center print:p-0 print:bg-transparent print:block">
          <div
            className={`a4-print-sheet a4-multi-page w-full max-w-[720px] min-h-[420px] sm:min-h-[760px] xl:min-h-[960px] break-words bg-white text-black rounded-xl shadow-2xl border border-slate-200 ${sheetClass}`}
          >
            {/* Header */}
            <div className={`${headerBorderClass} ${isGhost ? "opacity-40 italic" : ""}`}>
              <h2 className={`text-xl sm:text-2xl font-bold tracking-tight ${nameColorClass}`}>
                {data.name || (isGhost ? "Your Full Name" : "Untitled Resume")}
              </h2>
              {(data.title || isGhost) && (
                <p className="text-sm font-medium text-neutral-700">
                  {data.title || "B.Sc. in CSE Student · Southeast University"}
                </p>
              )}
              {contactItems.length > 0 && (
                <div className="flex flex-wrap gap-x-2 gap-y-1 text-[11px] text-neutral-700 mt-1.5">
                  {contactItems.map((item, idx) => (
                    <span key={`${item}-${idx}`} className="break-all">
                      {idx > 0 ? "• " : ""}
                      {item}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Summary */}
            {(data.summary || isGhost) && (
              <section className={isGhost ? "opacity-40 italic" : ""}>
                <h3 className={sectionHeadingClass}>Summary</h3>
                <p>
                  {data.summary ||
                    "Computer Science & Engineering undergraduate at Southeast University passionate about full-stack web development, problem solving, and clean architecture."}
                </p>
              </section>
            )}

            {/* Skills */}
            {(data.technicalSkills || data.softSkills || data.languages || isGhost) && (
              <section className={isGhost ? "opacity-40 italic" : ""}>
                <h3 className={sectionHeadingClass}>Skills</h3>
                <div className="space-y-1">
                  {(data.technicalSkills || isGhost) && (
                    <p>
                      <strong>Technical:</strong>{" "}
                      {data.technicalSkills || "TypeScript, React, Next.js, Node.js, PostgreSQL, C++"}
                    </p>
                  )}
                  {data.softSkills && (
                    <p>
                      <strong>Soft Skills:</strong> {data.softSkills}
                    </p>
                  )}
                  {(data.languages || isGhost) && (
                    <p>
                      <strong>Languages:</strong>{" "}
                      {data.languages || "Bangla (Native), English (Professional)"}
                    </p>
                  )}
                </div>
              </section>
            )}

            {/* Education */}
            {(data.education.length > 0 || isGhost) && (
              <section className={isGhost ? "opacity-40 italic" : ""}>
                <h3 className={sectionHeadingClass}>Education</h3>
                {(isGhost
                  ? [
                      {
                        id: "ghost-ed",
                        institute: "Southeast University, Dhaka",
                        degree: "B.Sc. in Computer Science & Engineering",
                        year: "2023 – Present",
                      },
                    ]
                  : data.education
                ).map((ed) => (
                  <div
                    key={ed.id}
                    className="flex flex-wrap justify-between items-baseline gap-x-3 gap-y-0.5 mb-1.5 print:break-inside-avoid"
                  >
                    <div>
                      <p className="font-bold">{ed.institute}</p>
                      <p className="text-neutral-700">{ed.degree}</p>
                    </div>
                    <span className="text-[11px] font-medium text-neutral-600">{ed.year}</span>
                  </div>
                ))}
              </section>
            )}

            {/* Projects */}
            {data.projects.length > 0 && (
              <section>
                <h3 className={sectionHeadingClass}>Projects</h3>
                <div className="space-y-2">
                  {data.projects.map((pr) => (
                    <div key={pr.id} className="print:break-inside-avoid">
                      <div className="flex flex-wrap justify-between items-baseline gap-x-3 gap-y-0.5">
                        <p className="font-bold">{pr.name || "Untitled Project"}</p>
                        {pr.tools && (
                          <span className="text-[11px] text-neutral-600">{pr.tools}</span>
                        )}
                      </div>
                      {pr.link && (
                        <p className="text-[11px] text-neutral-600 break-all">{pr.link}</p>
                      )}
                      {pr.description && <p className="text-neutral-800">{pr.description}</p>}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Experience */}
            {data.experience.length > 0 && (
              <section>
                <h3 className={sectionHeadingClass}>Experience</h3>
                <div className="space-y-2">
                  {data.experience.map((ex) => (
                    <div key={ex.id} className="print:break-inside-avoid">
                      <div className="flex flex-wrap justify-between items-baseline gap-x-3 gap-y-0.5">
                        <p className="font-bold">
                          {ex.role} {ex.org ? `— ${ex.org}` : ""}
                        </p>
                        <span className="text-[11px] text-neutral-600">{ex.duration}</span>
                      </div>
                      {ex.details && <p className="text-neutral-800">{ex.details}</p>}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Achievements */}
            {data.achievements.some((a) => a.trim()) && (
              <section>
                <h3 className={sectionHeadingClass}>Achievements</h3>
                <ul className="list-disc pl-4 space-y-0.5">
                  {data.achievements
                    .filter((a) => a.trim())
                    .map((a, i) => (
                      <li key={i}>{a}</li>
                    ))}
                </ul>
              </section>
            )}

            {/* Certifications */}
            {data.certifications.some((c) => c.trim()) && (
              <section>
                <h3 className={sectionHeadingClass}>Certifications</h3>
                <ul className="list-disc pl-4 space-y-0.5">
                  {data.certifications
                    .filter((c) => c.trim())
                    .map((c, i) => (
                      <li key={i}>{c}</li>
                    ))}
                </ul>
              </section>
            )}
          </div>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile / tablet sticky Edit / Preview switcher (above dashboard mobile nav & clear of AI FAB) */}
      <div className="no-print xl:hidden fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] lg:bottom-5 left-4 lg:left-1/2 lg:-translate-x-1/2 z-30 inline-flex rounded-2xl border border-border/80 bg-bg-card/95 backdrop-blur-md p-1 shadow-xl">
        <button
          type="button"
          onClick={() => setMobilePane("edit")}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors duration-150 ${
            mobilePane === "edit"
              ? "bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950"
              : "text-text-secondary hover:text-text-primary"
          }`}
        >
          <PencilLine className="w-3.5 h-3.5" /> Edit
        </button>
        <button
          type="button"
          onClick={() => setMobilePane("preview")}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors duration-150 ${
            mobilePane === "preview"
              ? "bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950"
              : "text-text-secondary hover:text-text-primary"
          }`}
        >
          <Eye className="w-3.5 h-3.5" /> Preview A4
        </button>
      </div>

      {/* Reset Confirmation Modal */}
      {confirmResetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Reset Cloud Resume"
          className="no-print fixed inset-0 z-50 flex items-center justify-center modal-safe bg-black/65 backdrop-blur-sm"
          onClick={() => !resetting && setConfirmResetOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="modal-surface w-full max-w-sm max-h-[90dvh] overflow-y-auto p-5 space-y-4"
          >
            <h3 className="text-base font-bold text-text-primary">Reset Cloud Resume?</h3>
            <p className="text-xs text-text-secondary leading-relaxed">
              This will clear all resume fields saved in your SEU Companion cloud account. Tip: you
              can export a JSON Backup first.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={resetting}
                onClick={() => setConfirmResetOpen(false)}
                className="px-4 py-2 rounded-xl border border-border/80 bg-bg-card text-xs font-semibold text-text-secondary hover:text-text-primary hover:border-border-hover transition-colors duration-150"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={resetting || readOnly || Boolean(loadFailed)}
                onClick={handleConfirmReset}
                className="px-4 py-2 rounded-xl bg-danger text-white text-xs font-bold hover:opacity-90 transition-opacity duration-150 disabled:opacity-50"
              >
                {resetting ? "Clearing..." : "Yes, Clear All"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
