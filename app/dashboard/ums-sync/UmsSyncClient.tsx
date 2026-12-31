"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  RefreshCw,
  ShieldCheck,
  Puzzle,
  Upload,
  CheckCircle2,
  Copy,
  Check,
  ExternalLink,
  Trash2,
  Clock,
  Calculator,
  CalendarCheck,
  Wallet,
  User,
  Download,
  Loader2,
  AlertCircle,
  Lock,
  Sparkles,
  FileText,
  XCircle,
} from "lucide-react";
import {
  StudioPageHeader,
  StudioSection,
  StudioStatCard,
} from "@/components/studio/StudioUI";
import { usePageOverride } from "@/components/studio/StudioContext";
import { parseSEUData } from "@/lib/routine-parser";
import type {
  UmsSyncLogDTO,
  UmsTuitionSnapshotDTO,
} from "@/lib/ums-sync-types";
import {
  clearSyncedTuitionSnapshotAction,
  createUmsSyncTokenAction,
  getUmsSyncDashboardState,
  revokeUmsSyncTokensAction,
} from "./actions";

interface UmsSummaryData {
  studentId: string | null;
  name: string | null;
  department: string | null;
  batch: string | null;
  counts: { classes: number; semesters: number; courses: number; exams: number };
  tuitionSnapshot: UmsTuitionSnapshotDTO | null;
  recentLogs: UmsSyncLogDTO[];
  activeTokenExpiresAt: string | null;
}

interface StagedRoutineRow {
  courseCode: string;
  courseName: string;
  teacher?: string | null;
  facultyInitials?: string | null;
  room?: string | null;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
}

interface StagedSemester {
  name: string;
  courses: Array<{ courseName: string; credits: number; grade: string }>;
}

interface StagedExamRow {
  courseCode: string;
  courseTitle: string;
  examType: "Midterm" | "Final" | "Lab Exam" | "Quiz";
  date: string;
  startTime: string;
  endTime: string;
  room: string;
  seatNumber: string;
  faculty: string;
}

const DAY_TO_INDEX: Record<string, number> = {
  SUN: 0,
  MON: 1,
  TUE: 2,
  WED: 3,
  THU: 4,
  FRI: 5,
  SAT: 6,
};

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.readAsDataURL(file);
  });
}

function formatCountdown(expiresAtIso: string | null, nowMs: number): string {
  if (!expiresAtIso) return "";
  const remaining = Math.max(0, Math.floor((Date.parse(expiresAtIso) - nowMs) / 1000));
  if (remaining <= 0) return "Expired";
  const mins = Math.floor(remaining / 60);
  const secs = remaining % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function formatSourceLabel(source: string): string {
  switch (source) {
    case "extension":
      return "Browser Extension";
    case "mobile_webview":
      return "Mobile App";
    case "web_import":
      return "Web Import Hub";
    default:
      return source;
  }
}

export default function UmsSyncClient({
  initialSummary,
  featureEnabled,
  isAdmin,
}: {
  initialSummary: UmsSummaryData;
  featureEnabled: boolean;
  isAdmin: boolean;
}) {
  const pageOverride = usePageOverride("/dashboard/ums-sync");
  const isLocked = (!featureEnabled && !isAdmin) || pageOverride.isReadOnlyForUser;

  const [summary, setSummary] = useState<UmsSummaryData>(initialSummary);
  const [activeTab, setActiveTab] = useState<"extension" | "web">("extension");

  // Extension pairing state
  const [extDetectedVersion, setExtDetectedVersion] = useState<string | null>(null);
  const [extPairedAck, setExtPairedAck] = useState(false);
  const [syncToken, setSyncToken] = useState<string | null>(null);
  const [tokenExpiresAt, setTokenExpiresAt] = useState<string | null>(
    initialSummary.activeTokenExpiresAt
  );
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [copiedToken, setCopiedToken] = useState(false);
  const [generatingToken, setGeneratingToken] = useState(false);
  const [revokingToken, setRevokingToken] = useState(false);
  const [deletingTuition, setDeletingTuition] = useState(false);
  const [refreshingStatus, setRefreshingStatus] = useState(false);

  // Web Import Hub state
  const [routinePaste, setRoutinePaste] = useState("");
  const [stagedRoutine, setStagedRoutine] = useState<StagedRoutineRow[]>([]);
  const [stagedCgpa, setStagedCgpa] = useState<StagedSemester[]>([]);
  const [stagedExams, setStagedExams] = useState<StagedExamRow[]>([]);
  const [extractingKind, setExtractingKind] = useState<"routine" | "cgpa" | "exams" | null>(null);

  const [profileName, setProfileName] = useState("");
  const [profileDept, setProfileDept] = useState("");
  const [profileBatch, setProfileBatch] = useState("");

  const [tuitionSem, setTuitionSem] = useState("");
  const [tuitionPayable, setTuitionPayable] = useState("");
  const [tuitionPaid, setTuitionPaid] = useState("");
  const [tuitionDue, setTuitionDue] = useState("");
  const [tuitionWaiver, setTuitionWaiver] = useState("");

  const [syncMode, setSyncMode] = useState<"replace" | "merge">("replace");
  const [submittingWebSync, setSubmittingWebSync] = useState(false);
  const syncInFlightRef = useRef(false);

  const refreshSummary = useCallback(async (silent = false) => {
    if (!silent) setRefreshingStatus(true);
    const res = await getUmsSyncDashboardState();
    if (res.ok && res.data) {
      setSummary(res.data);
      setTokenExpiresAt(res.data.activeTokenExpiresAt);
    } else if (!silent && res.error) {
      toast.error(res.error);
    }
    if (!silent) setRefreshingStatus(false);
  }, []);

  // Extension detection & handshake bridge
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.source !== window || event.origin !== window.location.origin) return;
      const msg = event.data as Record<string, unknown> | null;
      if (!msg || typeof msg !== "object") return;
      if (msg.type === "SEU_UMS_EXT_PONG" && typeof msg.version === "string") {
        setExtDetectedVersion(msg.version);
      } else if (msg.type === "SEU_UMS_EXT_PAIRED") {
        setExtPairedAck(true);
        toast.success("Extension paired! Open ums.seu.edu.bd and click Capture Page.");
      } else if (msg.type === "SEU_UMS_EXT_SYNCED") {
        toast.success("UMS data synced! Refreshing your dashboard counts...");
        setSyncToken(null);
        setExtPairedAck(false);
        void refreshSummary(true);
      }
    };

    window.addEventListener("message", handleMessage);
    window.postMessage({ type: "SEU_UMS_EXT_PING" }, window.location.origin);
    const retry = window.setTimeout(() => {
      window.postMessage({ type: "SEU_UMS_EXT_PING" }, window.location.origin);
    }, 800);

    return () => {
      window.removeEventListener("message", handleMessage);
      window.clearTimeout(retry);
    };
  }, [refreshSummary]);

  // Live countdown tick for active sync token
  useEffect(() => {
    if (!tokenExpiresAt) return;
    const id = window.setInterval(() => {
      const t = Date.now();
      setNowMs(t);
      if (Date.parse(tokenExpiresAt) <= t) {
        setSyncToken(null);
        setTokenExpiresAt(null);
        setExtPairedAck(false);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [tokenExpiresAt]);

  const handleGenerateToken = async () => {
    if (generatingToken || isLocked) return;
    setGeneratingToken(true);
    setExtPairedAck(false);
    const res = await createUmsSyncTokenAction("extension");
    if (res.ok && res.token && res.expiresAt) {
      setSyncToken(res.token);
      setTokenExpiresAt(res.expiresAt);
      setNowMs(Date.now());
      // Auto-pair with installed extension bridge on same origin
      window.postMessage(
        {
          type: "SEU_UMS_EXT_PAIR",
          token: res.token,
          expiresAt: res.expiresAt,
          apiBase: window.location.origin,
          studentId: summary.studentId,
        },
        window.location.origin
      );
      toast.success(
        extDetectedVersion
          ? "10-minute sync code generated & sent to your extension!"
          : "10-minute sync code ready — paste it into the extension popup."
      );
    } else {
      toast.error(res.error || "Could not generate sync code.");
    }
    setGeneratingToken(false);
  };

  const handleRevokeTokens = async () => {
    if (revokingToken) return;
    setRevokingToken(true);
    const res = await revokeUmsSyncTokensAction();
    if (res.ok) {
      setSyncToken(null);
      setTokenExpiresAt(null);
      setExtPairedAck(false);
      window.postMessage({ type: "SEU_UMS_EXT_CLEAR" }, window.location.origin);
      toast.success("Active sync codes revoked.");
    } else {
      toast.error(res.error || "Failed to revoke sync code.");
    }
    setRevokingToken(false);
  };

  const handleCopyToken = async () => {
    if (!syncToken) return;
    try {
      await navigator.clipboard.writeText(syncToken);
      setCopiedToken(true);
      toast.success("Sync code copied to clipboard.");
      window.setTimeout(() => setCopiedToken(false), 2000);
    } catch {
      toast.error("Could not copy automatically. Select and copy the code manually.");
    }
  };

  const handleDeleteTuition = async () => {
    if (deletingTuition) return;
    if (!window.confirm("Delete your synced UMS tuition ledger snapshot from SEU Companion?")) {
      return;
    }
    setDeletingTuition(true);
    const res = await clearSyncedTuitionSnapshotAction();
    if (res.ok) {
      setSummary((prev) => ({ ...prev, tuitionSnapshot: null }));
      toast.success("Tuition snapshot deleted permanently.");
    } else {
      toast.error(res.error || "Could not delete tuition snapshot.");
    }
    setDeletingTuition(false);
  };

  // Web Import Hub — deterministic UMS routine text parser
  const handleParseRoutineText = () => {
    if (!routinePaste.trim()) {
      toast.error("Paste your UMS routine or advising table text first.");
      return;
    }
    const parsedCourses = parseSEUData(routinePaste);
    const rows: StagedRoutineRow[] = [];
    for (const course of parsedCourses) {
      for (const sec of course.sections) {
        for (const slot of sec.slots) {
          const dayIdx = DAY_TO_INDEX[slot.day.toUpperCase()];
          if (dayIdx === undefined) continue;
          if (!slot.startTime || !slot.endTime || slot.endTime <= slot.startTime) continue;
          rows.push({
            courseCode: course.courseCode,
            courseName: sec.title || course.title || course.courseCode,
            teacher: sec.facultyName && sec.facultyName !== "To Be Announced" ? sec.facultyName : null,
            facultyInitials:
              sec.facultyInitials && sec.facultyInitials !== "TBA" ? sec.facultyInitials : null,
            room: slot.room || null,
            dayOfWeek: dayIdx,
            startTime: slot.startTime,
            endTime: slot.endTime,
          });
        }
      }
    }
    if (rows.length === 0) {
      toast.error(
        "No class slots detected in the pasted text. Try copying the full UMS table or uploading a screenshot."
      );
      return;
    }
    setStagedRoutine(rows);
    toast.success(`Parsed ${rows.length} class slot${rows.length === 1 ? "" : "s"} from text.`);
  };

  const handleAiUploadExtract = async (
    kind: "routine" | "cgpa" | "exams",
    file: File | undefined
  ) => {
    if (!file || extractingKind) return;
    if (file.size > 4_000_000) {
      toast.error("File must be under 4 MB.");
      return;
    }

    setExtractingKind(kind);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const endpoint =
        kind === "routine"
          ? "/api/ai/extract-routine"
          : kind === "cgpa"
            ? "/api/ai/extract-cgpa"
            : "/api/ai/extract-exam";

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileBase64: dataUrl, imageBase64: dataUrl }),
      });
      const json = (await res.json()) as Record<string, unknown>;
      if (!res.ok) {
        toast.error(String(json.error || "Extraction failed."));
        return;
      }

      if (kind === "routine") {
        const classes = Array.isArray(json.classes) ? json.classes : [];
        const mapped: StagedRoutineRow[] = [];
        for (const item of classes) {
          if (!item || typeof item !== "object") continue;
          const r = item as Record<string, unknown>;
          const dayOfWeek = typeof r.dayOfWeek === "number" ? r.dayOfWeek : -1;
          const startTime = typeof r.startTime === "string" ? r.startTime : "";
          const endTime = typeof r.endTime === "string" ? r.endTime : "";
          if (dayOfWeek < 0 || dayOfWeek > 6 || !startTime || !endTime || endTime <= startTime) {
            continue;
          }
          mapped.push({
            courseCode: String(r.courseCode || r.courseName || "COURSE").slice(0, 20),
            courseName: String(r.courseName || r.courseCode || "Course").slice(0, 120),
            teacher: typeof r.teacher === "string" ? r.teacher : null,
            room: typeof r.room === "string" ? r.room : null,
            dayOfWeek,
            startTime,
            endTime,
          });
        }
        if (mapped.length === 0) {
          toast.error("No class routine rows detected in that screenshot.");
          return;
        }
        setStagedRoutine(mapped);
        toast.success(`Extracted ${mapped.length} class slots via AI OCR.`);
      } else if (kind === "cgpa") {
        const semesters = Array.isArray(json.semesters) ? json.semesters : [];
        const mapped: StagedSemester[] = [];
        for (const sem of semesters) {
          if (!sem || typeof sem !== "object") continue;
          const s = sem as Record<string, unknown>;
          const rawCourses = Array.isArray(s.courses) ? s.courses : [];
          const courses = rawCourses
            .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === "object"))
            .map((c) => ({
              courseName: String(c.courseName || c.code || "Course").slice(0, 100),
              credits: Number(c.credits ?? 3),
              grade: String(c.grade || "A").toUpperCase(),
            }))
            .filter((c) => Number.isFinite(c.credits) && c.credits >= 0 && c.credits <= 12);
          if (courses.length > 0) {
            mapped.push({
              name: String(s.name || s.semesterName || `Semester ${mapped.length + 1}`).slice(0, 60),
              courses,
            });
          }
        }
        if (mapped.length === 0) {
          toast.error("No grade sheet semesters detected in that file.");
          return;
        }
        setStagedCgpa(mapped);
        const totalC = mapped.reduce((acc, s) => acc + s.courses.length, 0);
        toast.success(`Extracted ${mapped.length} semesters (${totalC} courses) via AI OCR.`);
      } else {
        const exams = Array.isArray(json.exams) ? json.exams : [];
        const mapped: StagedExamRow[] = [];
        for (const ex of exams) {
          if (!ex || typeof ex !== "object") continue;
          const e = ex as Record<string, unknown>;
          const date = typeof e.date === "string" ? e.date : "";
          const startTime = typeof e.startTime === "string" ? e.startTime : "";
          const endTime = typeof e.endTime === "string" ? e.endTime : "";
          if (!date || !startTime || !endTime || endTime <= startTime) continue;
          const rawType = String(e.examType || "Final");
          const examType =
            rawType === "Midterm" || rawType === "Final" || rawType === "Lab Exam" || rawType === "Quiz"
              ? rawType
              : "Final";
          mapped.push({
            courseCode: String(e.courseCode || "EXAM").slice(0, 40),
            courseTitle: String(e.courseTitle || "").slice(0, 140),
            examType,
            date,
            startTime,
            endTime,
            room: String(e.room || "TBA").slice(0, 60),
            seatNumber: String(e.seatNumber || "").slice(0, 40),
            faculty: String(e.faculty || "TBA").slice(0, 100),
          });
        }
        if (mapped.length === 0) {
          toast.error("No exam rows detected in that file.");
          return;
        }
        setStagedExams(mapped);
        toast.success(`Extracted ${mapped.length} exam schedule rows via AI OCR.`);
      }
    } catch {
      toast.error("Extraction failed. Please try a clearer image or PDF.");
    } finally {
      setExtractingKind(null);
    }
  };

  const hasWebStagedProfile = Boolean(
    profileName.trim() || profileDept.trim() || profileBatch.trim()
  );
  const hasWebStagedTuition = Boolean(
    tuitionPayable.trim() || tuitionPaid.trim() || tuitionDue.trim()
  );

  const webStagedSummaryCount = useMemo(() => {
    let n = 0;
    if (hasWebStagedProfile) n++;
    if (stagedRoutine.length > 0) n++;
    if (stagedCgpa.length > 0) n++;
    if (stagedExams.length > 0) n++;
    if (hasWebStagedTuition) n++;
    return n;
  }, [
    hasWebStagedProfile,
    stagedRoutine.length,
    stagedCgpa.length,
    stagedExams.length,
    hasWebStagedTuition,
  ]);

  const handleSubmitWebImport = async () => {
    if (syncInFlightRef.current || submittingWebSync || isLocked) return;
    if (webStagedSummaryCount === 0) {
      toast.error("Stage at least one section (Routine, CGPA, Exams, Profile, or Tuition) first.");
      return;
    }

    const payload: Record<string, unknown> = {
      source: "web_import",
      mode: { routine: syncMode, cgpa: syncMode, exams: syncMode },
    };

    if (hasWebStagedProfile) {
      payload.profile = {
        ...(summary.studentId ? { studentId: summary.studentId } : {}),
        ...(profileName.trim() ? { name: profileName.trim() } : {}),
        ...(profileDept.trim() ? { department: profileDept.trim() } : {}),
        ...(profileBatch.trim() ? { batch: profileBatch.trim() } : {}),
      };
    }
    if (stagedRoutine.length > 0) payload.routine = stagedRoutine;
    if (stagedCgpa.length > 0) payload.cgpa = stagedCgpa;
    if (stagedExams.length > 0) payload.exams = stagedExams;
    if (hasWebStagedTuition) {
      const payable = Number(tuitionPayable || 0);
      const paid = Number(tuitionPaid || 0);
      const due = tuitionDue.trim() ? Number(tuitionDue) : Math.max(0, payable - paid);
      const waiver = tuitionWaiver.trim() ? Number(tuitionWaiver) : null;
      if (!Number.isFinite(payable) || !Number.isFinite(paid) || !Number.isFinite(due)) {
        toast.error("Enter valid numbers for Payable, Paid, and Due BDT.");
        return;
      }
      payload.tuition = {
        semesterLabel: tuitionSem.trim() || null,
        totalPayableBdt: Math.max(0, payable),
        totalPaidBdt: Math.max(0, paid),
        totalDueBdt: due,
        waiverPercent: waiver !== null && Number.isFinite(waiver) ? waiver : null,
      };
    }

    syncInFlightRef.current = true;
    setSubmittingWebSync(true);
    try {
      const res = await fetch("/api/ums/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string; syncedSections?: string[] };
      if (!res.ok || !json.ok) {
        toast.error(json.error || "Sync failed.");
        return;
      }
      toast.success(
        `Synced ${(json.syncedSections || []).join(", ")} into your SEU Companion cloud account!`
      );
      setStagedRoutine([]);
      setStagedCgpa([]);
      setStagedExams([]);
      setRoutinePaste("");
      setProfileName("");
      setProfileDept("");
      setProfileBatch("");
      setTuitionSem("");
      setTuitionPayable("");
      setTuitionPaid("");
      setTuitionDue("");
      setTuitionWaiver("");
      await refreshSummary(true);
    } catch {
      toast.error("Network error while saving UMS sync.");
    } finally {
      syncInFlightRef.current = false;
      setSubmittingWebSync(false);
    }
  };

  const countdownLabel = formatCountdown(tokenExpiresAt, nowMs);

  return (
    <div className="space-y-6 pb-8">
      <StudioPageHeader
        icon={<RefreshCw className="w-5 h-5" />}
        title={pageOverride.resolveTitle("UMS 1-Click Sync")}
        subtitle={pageOverride.resolveSubtitle(
          "Pull your SEU Profile, Class Routine, CGPA Transcript, Exam Schedule, and Tuition Ledger directly from ums.seu.edu.bd — with zero password exposure."
        )}
        badge={
          <span className="studio-pill text-emerald-600 dark:text-emerald-400">
            <ShieldCheck className="w-3.5 h-3.5" />
            Zero-Password Verified Sync
          </span>
        }
        actions={
          <button
            type="button"
            onClick={() => void refreshSummary(false)}
            disabled={refreshingStatus}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-bg-input border border-border hover:border-border-hover text-xs font-semibold text-text-primary transition-colors duration-150 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshingStatus ? "animate-spin" : ""}`} />
            Refresh Status
          </button>
        }
      />

      {isLocked && (
        <div
          role="status"
          className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-200 text-xs sm:text-sm flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>
            UMS 1-Click Sync is currently paused or read-only by Campus Admin. Your already-synced
            data remains safely viewable across your dashboard.
          </span>
        </div>
      )}

      {/* Top 5-Section Sync Health Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <Link href="/dashboard/profile" className="block min-w-0">
          <StudioStatCard
            className="studio-card-interactive h-full"
            icon={<User className="w-4 h-4" />}
            iconClassName="bg-sky-500/12 text-sky-600 dark:text-sky-400"
            label="Profile ID"
            value={summary.studentId || "Unset"}
            hint={summary.department ? summary.department.split(" — ")[0] : "Tap to view profile"}
          />
        </Link>
        <Link href="/dashboard/routine" className="block min-w-0">
          <StudioStatCard
            className="studio-card-interactive h-full"
            icon={<Clock className="w-4 h-4" />}
            iconClassName="bg-indigo-500/12 text-indigo-600 dark:text-indigo-400"
            label="Class Routine"
            value={summary.counts.classes}
            hint={summary.counts.classes === 1 ? "Weekly slot" : "Weekly slots"}
          />
        </Link>
        <Link href="/dashboard/cgpa" className="block min-w-0">
          <StudioStatCard
            className="studio-card-interactive h-full"
            icon={<Calculator className="w-4 h-4" />}
            iconClassName="bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
            label="Transcript"
            value={`${summary.counts.semesters} Sem`}
            hint={`${summary.counts.courses} courses saved`}
          />
        </Link>
        <Link href="/dashboard/exams" className="block min-w-0">
          <StudioStatCard
            className="studio-card-interactive h-full"
            icon={<CalendarCheck className="w-4 h-4" />}
            iconClassName="bg-rose-500/12 text-rose-600 dark:text-rose-400"
            label="Exam Schedule"
            value={summary.counts.exams}
            hint={summary.counts.exams === 1 ? "Scheduled exam" : "Scheduled exams"}
          />
        </Link>
        <div className="col-span-2 lg:col-span-1 min-w-0">
          <StudioStatCard
            className="h-full"
            icon={<Wallet className="w-4 h-4" />}
            iconClassName="bg-amber-500/12 text-amber-600 dark:text-amber-400"
            label="Tuition Ledger"
            value={
              summary.tuitionSnapshot
                ? summary.tuitionSnapshot.totalDueBdt > 0
                  ? `৳${Math.round(summary.tuitionSnapshot.totalDueBdt).toLocaleString()}`
                  : "Cleared"
                : "Not synced"
            }
            hint={
              summary.tuitionSnapshot
                ? summary.tuitionSnapshot.semesterLabel || "Balance due"
                : "Sync via UMS"
            }
          />
        </div>
      </div>

      {/* Synced Tuition Ledger Card (if available) */}
      {summary.tuitionSnapshot && (
        <StudioSection
          title="Synced UMS Tuition Ledger"
          subtitle={`Private to your account (${summary.studentId || "SEU Student"}) · Readable by your personal Paid AI Assistant`}
          badge={
            summary.tuitionSnapshot.semesterLabel ? (
              <span className="studio-pill">{summary.tuitionSnapshot.semesterLabel}</span>
            ) : undefined
          }
          actions={
            <button
              type="button"
              onClick={() => void handleDeleteTuition()}
              disabled={deletingTuition}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-danger/30 bg-danger/10 text-danger text-xs font-semibold hover:bg-danger/15 transition-colors duration-150 disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {deletingTuition ? "Deleting..." : "Delete Snapshot"}
            </button>
          }
        >
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl bg-bg-input/60 border border-border/80">
              <p className="text-[11px] text-text-muted">Total Payable</p>
              <p className="text-base font-bold font-mono tabular-nums text-text-primary mt-0.5">
                ৳{Math.round(summary.tuitionSnapshot.totalPayableBdt).toLocaleString()}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-bg-input/60 border border-border/80">
              <p className="text-[11px] text-text-muted">Total Paid</p>
              <p className="text-base font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
                ৳{Math.round(summary.tuitionSnapshot.totalPaidBdt).toLocaleString()}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-bg-input/60 border border-border/80">
              <p className="text-[11px] text-text-muted">Current Due</p>
              <p
                className={`text-base font-bold font-mono tabular-nums mt-0.5 ${
                  summary.tuitionSnapshot.totalDueBdt > 0
                    ? "text-amber-600 dark:text-amber-400"
                    : "text-emerald-600 dark:text-emerald-400"
                }`}
              >
                ৳{Math.round(summary.tuitionSnapshot.totalDueBdt).toLocaleString()}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-bg-input/60 border border-border/80">
              <p className="text-[11px] text-text-muted">Waiver / Last Sync</p>
              <p className="text-sm font-bold text-text-primary mt-0.5">
                {typeof summary.tuitionSnapshot.waiverPercent === "number"
                  ? `${summary.tuitionSnapshot.waiverPercent}% Waiver`
                  : "Standard"}
              </p>
              <p className="text-[10px] text-text-muted mt-0.5">
                {new Date(summary.tuitionSnapshot.syncedAt).toLocaleDateString()}
              </p>
            </div>
          </div>

          {summary.tuitionSnapshot.installments.length > 0 && (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-border/80 text-text-muted">
                    <th className="py-2 pr-3 font-semibold">Installment</th>
                    <th className="py-2 pr-3 font-semibold">Due Date</th>
                    <th className="py-2 pr-3 font-semibold text-right">Amount</th>
                    <th className="py-2 font-semibold text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {summary.tuitionSnapshot.installments.map((inst, idx) => (
                    <tr key={`${inst.label}-${idx}`}>
                      <td className="py-2 pr-3 font-medium text-text-primary">{inst.label}</td>
                      <td className="py-2 pr-3 text-text-secondary font-mono">
                        {inst.dueDate || "—"}
                      </td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums text-text-primary">
                        ৳{Math.round(inst.amountBdt).toLocaleString()}
                      </td>
                      <td className="py-2 text-right">
                        <span className="studio-pill text-[10px]">{inst.status}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </StudioSection>
      )}

      {/* Mode Switcher */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab("extension")}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold border transition-colors duration-150 ${
            activeTab === "extension"
              ? "bg-accent/15 border-accent/40 text-accent"
              : "bg-bg-card border-border text-text-secondary hover:text-text-primary"
          }`}
        >
          <Puzzle className="w-4 h-4" />
          1-Click Browser Extension (Recommended)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("web")}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold border transition-colors duration-150 ${
            activeTab === "web"
              ? "bg-accent/15 border-accent/40 text-accent"
              : "bg-bg-card border-border text-text-secondary hover:text-text-primary"
          }`}
        >
          <Upload className="w-4 h-4" />
          Zero-Install Web Import (iOS / Mobile)
        </button>
      </div>

      {/* TAB 1: Official Manifest V3 Companion Browser Extension */}
      {activeTab === "extension" ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 space-y-5">
            <StudioSection
              title="Pair Your Browser Extension"
              subtitle="Generates a 10-minute single-use code bound strictly to your verified SEU Student ID."
              badge={
                extDetectedVersion ? (
                  <span className="studio-pill text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Extension v{extDetectedVersion} Detected
                  </span>
                ) : (
                  <span className="studio-pill">Extension Not Detected Yet</span>
                )
              }
            >
              <div className="space-y-4">
                <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-800 dark:text-emerald-200 flex items-start gap-2.5 leading-relaxed">
                  <Lock className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <span>
                    <strong>Zero-Password Security:</strong> You sign in directly on{" "}
                    <code className="font-mono font-semibold">ums.seu.edu.bd</code> in your own
                    browser. SEU Companion never sees your UMS password or cookies, refuses to read
                    login pages, and verifies your UMS ID matches{" "}
                    <code className="font-mono font-semibold">
                      {summary.studentId || "id"}@seu.edu.bd
                    </code>{" "}
                    before saving.
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={generatingToken || isLocked}
                    onClick={() => void handleGenerateToken()}
                    className="studio-cta inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm disabled:opacity-50"
                  >
                    {generatingToken ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <RefreshCw className="w-4 h-4" />
                    )}
                    {extDetectedVersion
                      ? "Connect Extension (1-Click)"
                      : "Generate 10-Minute Sync Code"}
                  </button>

                  <a
                    href="https://ums.seu.edu.bd/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-bg-input border border-border hover:border-border-hover text-xs sm:text-sm font-semibold text-text-primary transition-colors duration-150"
                  >
                    Open SEU UMS
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>

                  {tokenExpiresAt && countdownLabel !== "Expired" && (
                    <button
                      type="button"
                      disabled={revokingToken}
                      onClick={() => void handleRevokeTokens()}
                      className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-danger/30 bg-danger/10 text-danger text-xs font-semibold hover:bg-danger/15 transition-colors duration-150"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Revoke Code
                    </button>
                  )}
                </div>

                {syncToken && (
                  <div className="p-4 rounded-xl bg-bg-sidebar/80 border border-border space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-text-primary flex items-center gap-1.5">
                        {extPairedAck ? (
                          <>
                            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                            Auto-paired with your browser extension
                          </>
                        ) : (
                          "One-Time Sync Code (copy into Extension Popup)"
                        )}
                      </span>
                      {countdownLabel && (
                        <span className="studio-pill font-mono tabular-nums text-[11px]">
                          Expires in {countdownLabel}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <code className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-bg-input border border-border font-mono text-xs text-text-primary truncate select-all">
                        {syncToken}
                      </code>
                      <button
                        type="button"
                        onClick={() => void handleCopyToken()}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-primary flex-shrink-0 transition-colors duration-150"
                      >
                        {copiedToken ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            Copy
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {!syncToken && tokenExpiresAt && countdownLabel && countdownLabel !== "Expired" && (
                  <p className="text-xs text-text-muted">
                    An active sync code exists (expires in{" "}
                    <span className="font-mono font-semibold text-text-primary">
                      {countdownLabel}
                    </span>
                    ). Click <strong>Generate</strong> to replace it or <strong>Revoke</strong> to
                    cancel it.
                  </p>
                )}
              </div>
            </StudioSection>
          </div>

          <div className="lg:col-span-5 space-y-5">
            <StudioSection
              title="Install the Open-Source Extension (30s)"
              subtitle="Works on Chrome, Edge, Brave (PC) and Kiwi / Mises Browser (Android)."
            >
              <div className="space-y-3.5 text-xs text-text-secondary leading-relaxed">
                <a
                  href="/downloads/seu-ums-sync-extension.zip"
                  download="seu-ums-sync-extension.zip"
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-bg-input border border-border hover:border-accent/50 text-text-primary font-semibold transition-colors duration-150"
                >
                  <Download className="w-4 h-4 text-accent" />
                  Download SEU UMS Sync Extension (.zip)
                </a>

                <ol className="space-y-2 list-decimal pl-4">
                  <li>
                    Unzip <code className="font-mono text-text-primary">seu-ums-sync-extension.zip</code>{" "}
                    into a folder on your PC (or load the `.zip` directly in Kiwi/Mises on Android).
                  </li>
                  <li>
                    Open <code className="font-mono text-text-primary">chrome://extensions</code>{" "}
                    (or <code className="font-mono text-text-primary">edge://extensions</code>),
                    enable <strong>Developer mode</strong>, and click <strong>Load unpacked</strong>.
                  </li>
                  <li>
                    Return here and click <strong>Connect Extension</strong>, then sign into{" "}
                    <code className="font-mono text-text-primary">ums.seu.edu.bd</code>, visit your
                    Profile / Routine / Grade Sheet / Exams / Ledger pages, click{" "}
                    <strong>Capture Page</strong>, preview, and click <strong>Sync Selected</strong>.
                  </li>
                </ol>
              </div>
            </StudioSection>
          </div>
        </div>
      ) : (
        /* TAB 2: Zero-Install Web Import Hub */
        <div className="space-y-5">
          <StudioSection
            title="Zero-Install Multi-Section Web Import"
            subtitle="Works on iOS Safari and any mobile browser without extensions — stage any sections below and save atomically in 1 click."
            badge={
              <span className="studio-pill">
                <Sparkles className="w-3.5 h-3.5 text-accent" />
                {webStagedSummaryCount} / 5 Sections Ready
              </span>
            }
          >
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* 1. Class Routine */}
              <div className="p-4 rounded-xl bg-bg-sidebar/50 border border-border space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
                    <Clock className="w-4 h-4 text-indigo-500" />
                    Class Routine
                  </h3>
                  {stagedRoutine.length > 0 && (
                    <span className="studio-pill text-emerald-600 dark:text-emerald-400">
                      {stagedRoutine.length} slots staged
                    </span>
                  )}
                </div>
                <textarea
                  value={routinePaste}
                  onChange={(e) => setRoutinePaste(e.target.value)}
                  rows={3}
                  placeholder="Paste your UMS routine / advising table text here (e.g. CSE383.3 [NR] Name MON # 10:00 ~ 11:20 @ SEU611)..."
                  className="studio-input w-full px-3 py-2 text-xs font-mono"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleParseRoutineText}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-primary transition-colors duration-150"
                  >
                    <FileText className="w-3.5 h-3.5 text-accent" />
                    Parse Pasted Text
                  </button>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-primary cursor-pointer transition-colors duration-150">
                    {extractingKind === "routine" ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5 text-accent" />
                    )}
                    Scan Screenshot (AI)
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      disabled={Boolean(extractingKind)}
                      onChange={(e) => {
                        void handleAiUploadExtract("routine", e.target.files?.[0]);
                        e.target.value = "";
                      }}
                    />
                  </label>
                  {stagedRoutine.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setStagedRoutine([])}
                      className="text-xs text-text-muted hover:text-danger transition-colors duration-150"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              {/* 2. CGPA & Exam OCR */}
              <div className="p-4 rounded-xl bg-bg-sidebar/50 border border-border space-y-3">
                <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
                  <Calculator className="w-4 h-4 text-emerald-500" />
                  CGPA Transcript &amp; Exam Admit Card (AI OCR)
                </h3>
                <p className="text-xs text-text-secondary leading-relaxed">
                  Upload a UMS Grade Sheet PDF/screenshot or Exam Routine PDF/screenshot. Files are
                  EXIF-stripped and never stored on disk.
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-primary cursor-pointer transition-colors duration-150">
                    {extractingKind === "cgpa" ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5 text-emerald-500" />
                    )}
                    Import Grade Sheet (PDF/Img)
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      className="sr-only"
                      disabled={Boolean(extractingKind)}
                      onChange={(e) => {
                        void handleAiUploadExtract("cgpa", e.target.files?.[0]);
                        e.target.value = "";
                      }}
                    />
                  </label>
                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-primary cursor-pointer transition-colors duration-150">
                    {extractingKind === "exams" ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5 text-rose-500" />
                    )}
                    Import Exam Routine (PDF/Img)
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      className="sr-only"
                      disabled={Boolean(extractingKind)}
                      onChange={(e) => {
                        void handleAiUploadExtract("exams", e.target.files?.[0]);
                        e.target.value = "";
                      }}
                    />
                  </label>
                </div>
                <div className="flex flex-wrap gap-2">
                  {stagedCgpa.length > 0 && (
                    <span className="studio-pill text-emerald-600 dark:text-emerald-400">
                      Transcript: {stagedCgpa.length} sem ·{" "}
                      {stagedCgpa.reduce((a, s) => a + s.courses.length, 0)} courses
                    </span>
                  )}
                  {stagedExams.length > 0 && (
                    <span className="studio-pill text-rose-600 dark:text-rose-400">
                      Exams: {stagedExams.length} rows staged
                    </span>
                  )}
                </div>
              </div>

              {/* 3. Profile Update */}
              <div className="p-4 rounded-xl bg-bg-sidebar/50 border border-border space-y-3">
                <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
                  <User className="w-4 h-4 text-sky-500" />
                  Profile Metadata (Optional)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    placeholder={summary.name || "Full Name"}
                    className="studio-input px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    value={profileDept}
                    onChange={(e) => setProfileDept(e.target.value)}
                    placeholder="Dept (e.g. CSE)"
                    className="studio-input px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    value={profileBatch}
                    onChange={(e) => setProfileBatch(e.target.value)}
                    placeholder={summary.batch || "Batch (e.g. 60)"}
                    className="studio-input px-3 py-2 text-xs"
                  />
                </div>
              </div>

              {/* 4. Tuition Ledger Snapshot */}
              <div className="p-4 rounded-xl bg-bg-sidebar/50 border border-border space-y-3">
                <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-amber-500" />
                  Tuition Ledger Snapshot (Optional)
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    value={tuitionSem}
                    onChange={(e) => setTuitionSem(e.target.value)}
                    placeholder="Semester (Spring 2026)"
                    className="studio-input px-3 py-2 text-xs col-span-2 sm:col-span-3"
                  />
                  <input
                    type="number"
                    min="0"
                    value={tuitionPayable}
                    onChange={(e) => setTuitionPayable(e.target.value)}
                    placeholder="Payable (BDT)"
                    className="studio-input px-3 py-2 text-xs"
                  />
                  <input
                    type="number"
                    min="0"
                    value={tuitionPaid}
                    onChange={(e) => setTuitionPaid(e.target.value)}
                    placeholder="Paid (BDT)"
                    className="studio-input px-3 py-2 text-xs"
                  />
                  <input
                    type="number"
                    value={tuitionDue}
                    onChange={(e) => setTuitionDue(e.target.value)}
                    placeholder="Due (auto if blank)"
                    className="studio-input px-3 py-2 text-xs"
                  />
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={tuitionWaiver}
                    onChange={(e) => setTuitionWaiver(e.target.value)}
                    placeholder="Waiver %"
                    className="studio-input px-3 py-2 text-xs"
                  />
                </div>
              </div>
            </div>

            {/* Confirm & Save Bar */}
            <div className="mt-5 pt-4 border-t border-border/80 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-text-secondary">
                <span>Import mode:</span>
                <button
                  type="button"
                  onClick={() => setSyncMode("replace")}
                  className={`px-2.5 py-1 rounded-lg border text-xs font-semibold transition-colors duration-150 ${
                    syncMode === "replace"
                      ? "bg-accent/15 border-accent/40 text-accent"
                      : "bg-bg-input border-border text-text-muted"
                  }`}
                >
                  Replace Section
                </button>
                <button
                  type="button"
                  onClick={() => setSyncMode("merge")}
                  className={`px-2.5 py-1 rounded-lg border text-xs font-semibold transition-colors duration-150 ${
                    syncMode === "merge"
                      ? "bg-accent/15 border-accent/40 text-accent"
                      : "bg-bg-input border-border text-text-muted"
                  }`}
                >
                  Merge Into Existing
                </button>
              </div>

              <button
                type="button"
                disabled={submittingWebSync || webStagedSummaryCount === 0 || isLocked}
                onClick={() => void handleSubmitWebImport()}
                className="studio-cta inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm disabled:opacity-50"
              >
                {submittingWebSync ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                Sync {webStagedSummaryCount} Staged Section{webStagedSummaryCount === 1 ? "" : "s"}{" "}
                to Cloud
              </button>
            </div>
          </StudioSection>
        </div>
      )}

      {/* Recent Sync History */}
      <StudioSection
        title="Recent UMS Sync History"
        subtitle="Last 10 sync events recorded for your account"
      >
        {summary.recentLogs.length === 0 ? (
          <p className="text-xs text-text-muted">
            No UMS sync runs yet. Connect the browser extension or stage data in the Web Import tab
            above to populate your dashboard in seconds.
          </p>
        ) : (
          <div className="divide-y divide-border/60">
            {summary.recentLogs.map((log) => (
              <div
                key={log.id}
                className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="studio-pill font-semibold">{formatSourceLabel(log.source)}</span>
                  <span className="text-text-primary font-medium">
                    {log.sections.map((s) => s.toUpperCase()).join(" · ")}
                  </span>
                  <span className="text-text-muted font-mono text-[11px]">
                    {[
                      log.counts.classes ? `${log.counts.classes} classes` : null,
                      log.counts.semesters
                        ? `${log.counts.semesters} sem (${log.counts.courses ?? 0} courses)`
                        : null,
                      log.counts.exams ? `${log.counts.exams} exams` : null,
                      log.counts.tuitionUpdated ? "tuition updated" : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </div>
                <span className="text-[11px] text-text-muted font-mono">
                  {new Date(log.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </StudioSection>
    </div>
  );
}
