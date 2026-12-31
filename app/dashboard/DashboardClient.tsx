"use client";

import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Clock,
  Bot,
  MessageSquare,
  Star,
  ArrowRight,
  TrendingUp,
  Bell,
  Calendar,
  Bus,
  FileText,
  CalendarCheck,
  FileUser,
  ExternalLink,
  CheckCircle2,
  FolderArchive,
  MessageSquareHeart,
  ShoppingBag,
  Home,
  Code2,
  Building2,
  SlidersHorizontal,
  Plus,
  X,
  Check,
  Radio,
  AlertTriangle,
  MapPin,
  RefreshCw,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import type { OfficialSeuNotice } from "@/lib/seu-live-sync";
import { PrayerTimesCard } from "@/components/PrayerTimesCard";
import { useUiConfig, usePageOverride, useSiteFeatures } from "@/components/studio/StudioContext";
import {
  StudioPageHeader,
  StudioStatCard,
  StudioSection,
} from "@/components/studio/StudioUI";
import { acquireBodyScrollLock } from "@/lib/scroll-lock";
import { getDhakaIsoDate } from "@/lib/timezone";
import { createAssignment } from "./assignments/actions";

const QUICK_ACTIONS_STORAGE_KEY = "seu_dashboard_quick_actions_v1";

const ALL_QUICK_ACTIONS = [
  {
    id: "ums-sync",
    href: "/dashboard/ums-sync",
    icon: RefreshCw,
    label: "UMS 1-Click Sync",
    desc: "Sync routine, CGPA & ledger",
    color: "#10b981",
  },
  {
    id: "question-bank",
    href: "/dashboard/question-bank",
    icon: FolderArchive,
    label: "Question Bank",
    desc: "Past mid & final papers",
    color: "#10b981",
  },
  {
    id: "chat",
    href: "/dashboard/chat",
    icon: MessageSquareHeart,
    label: "UniChat",
    desc: "Live SEU student rooms",
    color: "#ec4899",
  },
  {
    id: "mart",
    href: "/dashboard/mart",
    icon: ShoppingBag,
    label: "Campus Mart",
    desc: "Buy, sell & student shops",
    color: "#f97316",
  },
  {
    id: "to-let",
    href: "/dashboard/to-let",
    icon: Home,
    label: "Campus To-Let",
    desc: "Seats, rooms & roommates",
    color: "#10b981",
  },
  {
    id: "ai",
    href: "/dashboard/ai",
    icon: Bot,
    label: "AI Assistant",
    desc: "Get instant study help",
    color: "#8b5cf6",
  },
  {
    id: "exams",
    href: "/dashboard/exams",
    icon: CalendarCheck,
    label: "Exam Routine (AI OCR)",
    desc: "Scan routine & clashes",
    color: "#f59e0b",
  },
  {
    id: "faculty",
    href: "/dashboard/faculty",
    icon: Star,
    label: "Faculty Reviews",
    desc: "Rate your teachers",
    color: "#eab308",
  },
  {
    id: "advising",
    href: "/dashboard/advising",
    icon: FileText,
    label: "Pre-Advising Helper",
    desc: "Plan clash-free courses",
    color: "#06b6d4",
  },
  {
    id: "bus",
    href: "/dashboard/bus",
    icon: Bus,
    label: "Bus Tracker",
    desc: "Live SEU transport",
    color: "#3b82f6",
  },
  {
    id: "routine",
    href: "/dashboard/routine",
    icon: Clock,
    label: "Class Routine",
    desc: "Weekly schedule & rooms",
    color: "#6366f1",
  },
  {
    id: "resume",
    href: "/dashboard/resume",
    icon: FileUser,
    label: "Resume Builder",
    desc: "Cloud ATS vector PDF",
    color: "#0ea5e9",
  },
  {
    id: "codeshare",
    href: "/tools/codeshare",
    icon: Code2,
    label: "CodeShare",
    desc: "Instant lab code links",
    color: "#14b8a6",
  },
  {
    id: "campus-guide",
    href: "/tools/seu-hub?tab=campus",
    icon: Building2,
    label: "SEU Hub & Guide",
    desc: "Rooms, offices, clubs & FAQ",
    color: "#a855f7",
  },
] as const;

const QUICK_ACTION_FEATURE_KEYS: Partial<
  Record<string, keyof ReturnType<typeof useSiteFeatures>>
> = {
  "ums-sync": "umsSync",
  "question-bank": "questionBank",
  chat: "uniChat",
  mart: "campusMart",
  "to-let": "toLet",
  ai: "aiChat",
  bus: "busLiveTracking",
  codeshare: "codeShare",
};

const DEFAULT_PINNED_IDS: string[] = [
  "question-bank",
  "chat",
  "mart",
  "ai",
  "exams",
  "faculty",
  "advising",
  "bus",
];

interface TodayClassSlot {
  id: string;
  courseCode: string | null;
  courseName: string;
  room: string;
  teacher: string;
  startTime: string;
  endTime: string;
}

interface DashboardStats {
  todayIso?: string;
  nextClass?: { course: string; room: string; time: string } | null;
  todayClasses?: TodayClassSlot[];
  cgpa?: { value: string; credits: number } | null;
  pendingTasks?: number;
  forumPosts?: number;
  upcomingExams?: Array<{
    id: string;
    courseCode: string;
    examType: string;
    date: string;
    startTime: string;
    room: string;
  }>;
  upcomingAssignments?: Array<{
    id: string;
    title: string;
    courseCode: string | null;
    dueDate: string | null;
    status: string;
  }>;
  tuitionSnapshot?: {
    semesterLabel: string | null;
    totalPayableBdt: number;
    totalPaidBdt: number;
    totalDueBdt: number;
    waiverPercent: number | null;
    syncedAt: string;
  } | null;
}

function formatRoom(room: string): string {
  const cleaned = (room || "TBA").trim();
  return /^room\s+/i.test(cleaned) ? cleaned : `Room ${cleaned}`;
}

function humanizeTaskStatus(status: string): string {
  switch (status) {
    case "TODO":
      return "To Do";
    case "IN_PROGRESS":
      return "In Progress";
    case "COMPLETED":
    case "DONE":
      return "Done";
    default:
      return status.replace(/_/g, " ");
  }
}

function formatDhakaNoticeDate(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime()) || dt.getTime() <= 86_400_000) return "Recent";
  return dt.toLocaleDateString("en-US", {
    timeZone: "Asia/Dhaka",
    month: "short",
    day: "numeric",
  });
}

function parseTimeToMinutes(timeStr: string): number | null {
  const trimmed = (timeStr || "").trim().toUpperCase();
  const match = trimmed.match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/);
  if (!match) return null;
  let hours = Number.parseInt(match[1], 10);
  const mins = Number.parseInt(match[2], 10);
  const period = match[3];
  if (Number.isNaN(hours) || Number.isNaN(mins) || mins > 59) return null;
  if (period) {
    if (hours < 1 || hours > 12) return null;
    if (period === "PM" && hours !== 12) hours += 12;
    if (period === "AM" && hours === 12) hours = 0;
  } else if (hours > 23) {
    return null;
  }
  return hours * 60 + mins;
}

function getDhakaSecondsOfDay(date: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Dhaka",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const h = Number.parseInt(parts.find((p) => p.type === "hour")?.value || "0", 10) % 24;
  const m = Number.parseInt(parts.find((p) => p.type === "minute")?.value || "0", 10);
  const s = Number.parseInt(parts.find((p) => p.type === "second")?.value || "0", 10);
  return h * 3600 + m * 60 + s;
}

function getDhakaGreeting(date: Date): string {
  const hourStr = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Dhaka",
    hour: "2-digit",
    hourCycle: "h23",
  }).format(date);
  const hour = Number.parseInt(hourStr, 10) % 24;
  if (hour >= 5 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 17) return "Good afternoon";
  if (hour >= 17 && hour < 22) return "Good evening";
  return "Late night study";
}

function formatDhakaShortDate(date: Date): string {
  return date.toLocaleDateString("en-US", {
    timeZone: "Asia/Dhaka",
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export default function DashboardClient({
  stats,
  statsError = null,
  officialNotices = [],
  noticesLive = false,
  initialNowIso,
}: {
  stats: DashboardStats;
  statsError?: string | null;
  officialNotices?: OfficialSeuNotice[];
  noticesLive?: boolean;
  initialNowIso?: string;
}) {
  const router = useRouter();
  const ui = useUiConfig();
  const features = useSiteFeatures();
  const page = usePageOverride("/dashboard");
  const assignmentsPage = usePageOverride("/dashboard/assignments");
  const quickTaskDisabled = page.isReadOnlyForUser || assignmentsPage.isReadOnlyForUser;
  const showForumKpi =
    page.isAdmin ||
    (features.forum !== false && !ui.pageOverrides["/dashboard/forum"]?.isHiddenInNav);

  const [nowDate, setNowDate] = useState<Date | null>(() =>
    initialNowIso ? new Date(initialNowIso) : null
  );
  const [customPinnedIds, setCustomPinnedIds] = useState<string[] | null>(null);
  const [showCustomizeModal, setShowCustomizeModal] = useState(false);

  // Quick Add Task Modal state
  const [showQuickTask, setShowQuickTask] = useState(false);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskCourse, setTaskCourse] = useState("");
  const [taskDueDate, setTaskDueDate] = useState(() => stats?.todayIso || getDhakaIsoDate());
  const [isAddingTask, setIsAddingTask] = useState(false);

  const openQuickTaskModal = () => {
    if (quickTaskDisabled) return;
    setTaskDueDate(getDhakaIsoDate());
    setShowQuickTask(true);
  };

  useEffect(() => {
    if (!showCustomizeModal && !showQuickTask) return;
    const releaseLock = acquireBodyScrollLock();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (showQuickTask && !isAddingTask) setShowQuickTask(false);
        else if (showCustomizeModal) setShowCustomizeModal(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      releaseLock();
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [showCustomizeModal, showQuickTask, isAddingTask]);

  useEffect(() => {
    const initTimer = window.setTimeout(() => {
      setNowDate(new Date());
      try {
        const raw = localStorage.getItem(QUICK_ACTIONS_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            const validIds = new Set<string>(ALL_QUICK_ACTIONS.map((a) => a.id));
            const filtered = parsed.filter(
              (id): id is string => typeof id === "string" && validIds.has(id)
            );
            if (filtered.length >= 2) {
              setCustomPinnedIds(filtered);
            }
          }
        }
      } catch {
        // Ignore storage read errors
      }
    }, 0);

    const interval = window.setInterval(() => {
      setNowDate(new Date());
    }, 10_000);

    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(interval);
    };
  }, []);

  const validActionIds = useMemo(
    () => new Set<string>(ALL_QUICK_ACTIONS.map((a) => a.id)),
    []
  );

  const isActionAllowed = useCallback(
    (id: string, href: string) => {
      if (page.isAdmin) return true;
      const featureKey = QUICK_ACTION_FEATURE_KEYS[id];
      if (featureKey && features[featureKey] === false) return false;
      const basePath = href.split("?")[0];
      return !ui.pageOverrides[basePath]?.isHiddenInNav;
    },
    [page.isAdmin, features, ui.pageOverrides]
  );

  const allowedQuickActions = useMemo(
    () => ALL_QUICK_ACTIONS.filter((a) => isActionAllowed(a.id, a.href)),
    [isActionAllowed]
  );

  const adminDefaultPinnedIds = useMemo(() => {
    const configured = ui.dashboardHome.defaultQuickActionIds.filter((id) =>
      validActionIds.has(id)
    );
    return configured.length > 0 ? configured : DEFAULT_PINNED_IDS;
  }, [ui.dashboardHome.defaultQuickActionIds, validActionIds]);

  const effectivePinnedIds = useMemo(
    () => customPinnedIds ?? adminDefaultPinnedIds,
    [customPinnedIds, adminDefaultPinnedIds]
  );

  const visibleQuickActions = useMemo(() => {
    const map = new Map<string, (typeof ALL_QUICK_ACTIONS)[number]>(
      allowedQuickActions.map((a) => [a.id, a])
    );
    return effectivePinnedIds
      .map((id) => map.get(id))
      .filter((a): a is (typeof ALL_QUICK_ACTIONS)[number] => Boolean(a));
  }, [allowedQuickActions, effectivePinnedIds]);

  const togglePinnedAction = (id: string) => {
    const current = customPinnedIds ?? adminDefaultPinnedIds;
    const exists = current.includes(id);
    const allowedIdSet = new Set<string>(allowedQuickActions.map((a) => a.id));
    const visibleCount = current.filter((item) => allowedIdSet.has(item)).length;
    if (exists && visibleCount <= 2) {
      toast.info("Keep at least 2 quick actions pinned.");
      return;
    }
    const next = exists ? current.filter((item) => item !== id) : [...current, id];
    setCustomPinnedIds(next);
    try {
      localStorage.setItem(QUICK_ACTIONS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const resetPinnedActions = () => {
    setCustomPinnedIds(null);
    try {
      localStorage.removeItem(QUICK_ACTIONS_STORAGE_KEY);
    } catch {
      // ignore
    }
    toast.success("Quick Actions reset to default.");
  };

  const todayClasses = stats?.todayClasses;
  const todayIso = stats?.todayIso;

  // Compute live class progress + 15-min attendance grace window
  const liveClassState = useMemo(() => {
    const slots = todayClasses || [];
    if (!nowDate || slots.length === 0) return null;
    if (todayIso && getDhakaIsoDate(nowDate) !== todayIso) return null;

    const nowSec = getDhakaSecondsOfDay(nowDate);
    const parsedSlots = slots
      .map((slot) => {
        const startMin = parseTimeToMinutes(slot.startTime);
        const endMin = parseTimeToMinutes(slot.endTime);
        if (startMin === null || endMin === null || endMin <= startMin) return null;
        return { slot, startSec: startMin * 60, endSec: endMin * 60 };
      })
      .filter(
        (x): x is { slot: TodayClassSlot; startSec: number; endSec: number } => Boolean(x)
      )
      .sort((a, b) => a.startSec - b.startSec);

    const active = parsedSlots.find((s) => nowSec >= s.startSec && nowSec < s.endSec);
    if (active) {
      const totalSec = active.endSec - active.startSec;
      const elapsedSec = nowSec - active.startSec;
      const remainingSec = Math.max(0, active.endSec - nowSec);
      const progressPct = Math.min(100, Math.max(0, Math.round((elapsedSec / totalSec) * 100)));
      const remainingMins = Math.ceil(remainingSec / 60);
      const graceRemainingSec = Math.max(0, Math.min(15 * 60 - elapsedSec, remainingSec));
      const graceMin = Math.floor(graceRemainingSec / 60);
      const graceSec = graceRemainingSec % 60;
      const nextAfterActive =
        parsedSlots.find((s) => s.slot.id !== active.slot.id && s.startSec > nowSec)?.slot ?? null;
      return {
        mode: "ongoing" as const,
        slot: active.slot,
        nextSlot: nextAfterActive,
        progressPct,
        remainingMins,
        inAttendanceWindow: graceRemainingSec > 0,
        graceLabel: `${graceMin.toString().padStart(2, "0")}:${graceSec
          .toString()
          .padStart(2, "0")}`,
      };
    }

    const upcoming = parsedSlots.find((s) => s.startSec > nowSec);
    if (upcoming) {
      const minsUntil = Math.ceil((upcoming.startSec - nowSec) / 60);
      const hrs = Math.floor(minsUntil / 60);
      const mins = minsUntil % 60;
      const countdownLabel = hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
      return {
        mode: "upcoming" as const,
        slot: upcoming.slot,
        nextSlot: upcoming.slot,
        countdownLabel,
      };
    }

    return null;
  }, [todayClasses, todayIso, nowDate]);

  // Tick every 1s during the 15-min attendance grace countdown so MM:SS counts down smoothly
  const inGraceWindow = Boolean(
    liveClassState?.mode === "ongoing" && liveClassState.inAttendanceWindow
  );
  useEffect(() => {
    if (!inGraceWindow) return;
    const fastTick = window.setInterval(() => setNowDate(new Date()), 1_000);
    return () => window.clearInterval(fastTick);
  }, [inGraceWindow]);

  // Refresh server stats only when the client crosses Dhaka midnight (prevents refresh loop if clock is skewed)
  const prevClientIsoRef = useRef<string | null>(null);
  useEffect(() => {
    if (!nowDate) return;
    const clientIso = getDhakaIsoDate(nowDate);
    if (prevClientIsoRef.current === null) {
      prevClientIsoRef.current = clientIso;
      return;
    }
    if (clientIso !== prevClientIsoRef.current) {
      prevClientIsoRef.current = clientIso;
      router.refresh();
    }
  }, [nowDate, router]);

  const effectiveNextClass = useMemo(() => {
    if (!nowDate) return stats?.nextClass ?? null;
    const nextSlot = liveClassState?.nextSlot ?? null;
    if (!nextSlot) return null;
    return {
      course: nextSlot.courseName || nextSlot.courseCode || "Class",
      room: nextSlot.room || "TBA",
      time: nextSlot.startTime,
    };
  }, [nowDate, liveClassState, stats?.nextClass]);

  const nowSecForSchedule = useMemo(() => {
    if (!nowDate) return null;
    if (todayIso && getDhakaIsoDate(nowDate) !== todayIso) return null;
    return getDhakaSecondsOfDay(nowDate);
  }, [nowDate, todayIso]);

  const handleQuickAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim() || isAddingTask || quickTaskDisabled) return;
    setIsAddingTask(true);
    try {
      const res = await createAssignment({
        title: taskTitle.trim(),
        course: taskCourse.trim(),
        dueDateStr: taskDueDate,
      });
      if (res.success) {
        toast.success("Task added to your deadlines!");
        setTaskTitle("");
        setTaskCourse("");
        setShowQuickTask(false);
        window.dispatchEvent(new Event("seu:assignments-updated"));
        router.refresh();
      } else {
        toast.error(res.error || "Could not add task.");
      }
    } catch {
      toast.error("Network error while creating task.");
    } finally {
      setIsAddingTask(false);
    }
  };

  const welcomeSubtitle =
    ui.dashboardHome.welcomeSubtitle.trim() ||
    "Your classes, deadlines, CGPA, prayer times, and live SEU notices in one place.";

  const headerDateRef = nowDate ?? (initialNowIso ? new Date(initialNowIso) : null);

  return (
    <div className="max-w-6xl mx-auto space-y-5 sm:space-y-6">
      {/* Studio Page Header */}
      <StudioPageHeader
        routePath="/dashboard"
        icon={<LayoutDashboard className="w-5 h-5" />}
        iconAccent="from-amber-400 to-amber-500"
        title="Academic Overview"
        subtitle={welcomeSubtitle}
        statusPill={
          <span className="studio-pill font-mono tabular-nums" suppressHydrationWarning>
            <Calendar className="w-3 h-3 text-accent" />
            {headerDateRef ? (
              <span suppressHydrationWarning>
                {getDhakaGreeting(headerDateRef)} · {formatDhakaShortDate(headerDateRef)}
              </span>
            ) : (
              "SEU Campus Time"
            )}
          </span>
        }
        actions={
          <button
            type="button"
            onClick={openQuickTaskModal}
            disabled={quickTaskDisabled}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-semibold shadow-sm hover:brightness-105 transition-[filter,opacity] duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Plus className="w-3.5 h-3.5" />
            Quick Add Task
          </button>
        }
      />

      {statsError && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs sm:text-sm flex items-center justify-between gap-3"
        >
          <span className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            {statsError || "Some live dashboard stats are temporarily unavailable."}
          </span>
          <button
            type="button"
            onClick={() => router.refresh()}
            className="px-3 py-1 rounded-lg bg-bg-card border border-border text-xs font-semibold text-text-primary hover:border-border-hover transition-colors flex-shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Live Class Progress & 15-Min Attendance Grace Window Banner */}
      {liveClassState && (
        <div
          className={`studio-surface p-4 sm:p-5 border ${
            liveClassState.mode === "ongoing"
              ? "border-emerald-500/35 bg-emerald-500/5"
              : "border-accent/30 bg-accent/5"
          }`}
        >
          {liveClassState.mode === "ongoing" ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold flex-shrink-0">
                    <Radio className="w-3.5 h-3.5 animate-pulse" />
                    CLASS LIVE
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm sm:text-base font-bold text-text-primary truncate">
                      {liveClassState.slot.courseCode
                        ? `${liveClassState.slot.courseCode}${
                            liveClassState.slot.courseName
                              ? ` — ${liveClassState.slot.courseName}`
                              : ""
                          }`
                        : liveClassState.slot.courseName || "Scheduled Class"}
                    </p>
                    <p className="text-xs text-text-secondary truncate font-mono tabular-nums">
                      {formatRoom(liveClassState.slot.room)} · {liveClassState.slot.startTime}–
                      {liveClassState.slot.endTime}
                      {liveClassState.slot.teacher && liveClassState.slot.teacher !== "TBA"
                        ? ` · ${liveClassState.slot.teacher}`
                        : ""}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {liveClassState.inAttendanceWindow && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-700 dark:text-amber-300 text-xs font-bold font-mono tabular-nums">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Attendance window: {liveClassState.graceLabel} left
                    </span>
                  )}
                  <span className="studio-pill font-mono tabular-nums text-text-primary">
                    {liveClassState.remainingMins}m left
                  </span>
                </div>
              </div>

              <div className="w-full h-2 rounded-full bg-bg-input border border-border/60 overflow-hidden">
                <div
                  className="h-full w-full origin-left rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-transform duration-500 ease-[var(--ease-out)]"
                  style={{
                    transform: `scaleX(${Math.max(0, Math.min(1, liveClassState.progressPct / 100))})`,
                  }}
                />
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-accent/15 text-accent flex items-center justify-center flex-shrink-0">
                  <Clock className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-accent font-mono tabular-nums">
                    Up Next Today · Starts in {liveClassState.countdownLabel}
                  </p>
                  <p className="text-sm font-bold text-text-primary truncate">
                    {liveClassState.slot.courseCode
                      ? `${liveClassState.slot.courseCode}${
                          liveClassState.slot.courseName
                            ? ` — ${liveClassState.slot.courseName}`
                            : ""
                        }`
                      : liveClassState.slot.courseName || "Scheduled Class"}
                  </p>
                  <p className="text-xs text-text-muted truncate font-mono tabular-nums">
                    {formatRoom(liveClassState.slot.room)} · {liveClassState.slot.startTime}–
                    {liveClassState.slot.endTime}
                  </p>
                </div>
              </div>
              <Link
                href="/dashboard/routine"
                className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline flex-shrink-0"
              >
                Full Routine
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          )}
        </div>
      )}

      {/* KPI Metric Cards */}
      <div
        className={`grid grid-cols-2 ${
          showForumKpi ? "lg:grid-cols-4" : "lg:grid-cols-3"
        } gap-3 sm:gap-4`}
      >
        <Link href="/dashboard/routine" className="block min-w-0 group">
          <StudioStatCard
            className="studio-card-interactive h-full"
            icon={<Clock className="w-5 h-5" />}
            iconClassName="bg-blue-500/12 text-blue-600 dark:text-blue-400"
            label="Next Class"
            value={effectiveNextClass?.course || "None"}
            hint={
              effectiveNextClass
                ? `${formatRoom(effectiveNextClass.room)} · ${effectiveNextClass.time}`
                : "No classes left today"
            }
          />
        </Link>

        <Link href="/dashboard/cgpa" className="block min-w-0 group">
          <StudioStatCard
            className="studio-card-interactive h-full"
            icon={<TrendingUp className="w-5 h-5" />}
            iconClassName="bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
            label="Current CGPA"
            value={stats?.cgpa?.value || "0.00"}
            hint={stats?.cgpa ? `${stats.cgpa.credits} credits earned` : "No records yet"}
          />
        </Link>

        <Link href="/dashboard/assignments" className="block min-w-0 group">
          <StudioStatCard
            className="studio-card-interactive h-full"
            icon={<Bell className="w-5 h-5" />}
            iconClassName="bg-amber-500/12 text-amber-600 dark:text-amber-400"
            label="Pending Tasks"
            value={stats?.pendingTasks ?? 0}
            hint="Assignments left"
          />
        </Link>

        {showForumKpi && (
          <Link href="/dashboard/forum" className="block min-w-0 group">
            <StudioStatCard
              className="studio-card-interactive h-full"
              icon={<MessageSquare className="w-5 h-5" />}
              iconClassName="bg-violet-500/12 text-violet-600 dark:text-violet-400"
              label="Forum Posts"
              value={stats?.forumPosts ?? 0}
              hint="Discussions started"
            />
          </Link>
        )}
      </div>

      {/* Optional Synced UMS Tuition Ledger Strip */}
      {stats?.tuitionSnapshot && features.umsSync !== false && (
        <Link
          href="/dashboard/ums-sync"
          className="studio-card studio-card-interactive p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center flex-shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-text-primary truncate">
                UMS Tuition Ledger{stats.tuitionSnapshot.semesterLabel ? ` · ${stats.tuitionSnapshot.semesterLabel}` : ""}
              </p>
              <p className="text-[11px] text-text-muted font-mono tabular-nums">
                Payable ৳{Math.round(stats.tuitionSnapshot.totalPayableBdt).toLocaleString()} · Paid ৳{Math.round(stats.tuitionSnapshot.totalPaidBdt).toLocaleString()}
                {typeof stats.tuitionSnapshot.waiverPercent === "number" ? ` · ${stats.tuitionSnapshot.waiverPercent}% waiver` : ""}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2.5 flex-shrink-0">
            <span
              className={`px-2.5 py-1 rounded-full text-xs font-mono font-bold tabular-nums border ${
                stats.tuitionSnapshot.totalDueBdt > 0
                  ? "bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/30"
                  : "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
              }`}
            >
              {stats.tuitionSnapshot.totalDueBdt > 0
                ? `Due ৳${Math.round(stats.tuitionSnapshot.totalDueBdt).toLocaleString()}`
                : "Cleared"}
            </span>
            <ArrowRight className="w-4 h-4 text-text-muted" />
          </div>
        </Link>
      )}

      {/* Today's Classes Schedule */}
      {todayClasses && todayClasses.length > 0 && (
        <StudioSection
          title="Today's Classes"
          subtitle="Campus timetable synced in Dhaka time"
          badge={
            <span className="studio-pill font-mono tabular-nums">
              {todayClasses.length} {todayClasses.length === 1 ? "slot" : "slots"}
            </span>
          }
          actions={
            <Link
              href="/dashboard/routine"
              className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline whitespace-nowrap"
            >
              Full Routine
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          }
          bodyClassName="divide-y divide-border/70"
        >
          {todayClasses.map((slot) => {
            const startMin = parseTimeToMinutes(slot.startTime);
            const endMin = parseTimeToMinutes(slot.endTime);
            let slotState: "live" | "next" | "done" | "scheduled" = "scheduled";
            if (nowSecForSchedule !== null && startMin !== null && endMin !== null) {
              if (nowSecForSchedule >= startMin * 60 && nowSecForSchedule < endMin * 60) {
                slotState = "live";
              } else if (nowSecForSchedule >= endMin * 60) {
                slotState = "done";
              } else if (liveClassState?.nextSlot?.id === slot.id) {
                slotState = "next";
              }
            }

            return (
              <Link
                key={slot.id}
                href="/dashboard/routine"
                className={`px-4 py-3 sm:px-5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 transition-colors duration-150 hover:bg-bg-card-hover/60 ${
                  slotState === "done" ? "opacity-65" : ""
                }`}
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="px-2.5 py-1.5 rounded-xl bg-bg-input border border-border/80 font-mono tabular-nums text-[11px] font-semibold text-text-primary whitespace-nowrap flex-shrink-0">
                    {slot.startTime} – {slot.endTime}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-semibold text-text-primary truncate">
                      {slot.courseCode ? (
                        <>
                          <span className="font-mono text-accent">{slot.courseCode}</span>
                          {slot.courseName ? ` · ${slot.courseName}` : ""}
                        </>
                      ) : (
                        slot.courseName || "Scheduled Class"
                      )}
                    </p>
                    <p className="text-[11px] text-text-muted truncate flex items-center gap-1.5 mt-0.5">
                      <MapPin className="w-3 h-3 flex-shrink-0" />
                      <span>{formatRoom(slot.room)}</span>
                      {slot.teacher && slot.teacher !== "TBA" && (
                        <>
                          <span>·</span>
                          <span className="truncate">{slot.teacher}</span>
                        </>
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-shrink-0">
                  {slotState === "live" && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold">
                      <Radio className="w-3 h-3 animate-pulse" />
                      Live
                    </span>
                  )}
                  {slotState === "next" && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[11px] font-semibold">
                      Up Next
                    </span>
                  )}
                  {slotState === "done" && (
                    <span className="studio-pill">Done</span>
                  )}
                </div>
              </Link>
            );
          })}
        </StudioSection>
      )}

      {/* Quick Actions (controlled by Admin ui.dashboardHome.showQuickActions) */}
      {ui.dashboardHome.showQuickActions && allowedQuickActions.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-sm sm:text-base font-bold tracking-tight text-text-primary">
                Quick Actions
              </h2>
              <span className="studio-pill font-mono tabular-nums">
                {visibleQuickActions.length}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowCustomizeModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-bg-card border border-border text-xs font-semibold text-text-secondary hover:text-text-primary hover:border-border-hover transition-colors duration-150"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-accent" />
              Customize
            </button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-3.5">
            {visibleQuickActions.map((action) => (
              <Link
                key={action.id}
                href={action.href}
                className="studio-card p-3.5 sm:p-4 group flex flex-col justify-between h-full min-w-0"
              >
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 transition-transform duration-150 group-hover:scale-105"
                    style={{ backgroundColor: `${action.color}18` }}
                  >
                    <action.icon className="w-5 h-5" style={{ color: action.color }} />
                  </div>
                  <ArrowRight className="w-4 h-4 text-text-muted group-hover:text-text-primary group-hover:translate-x-0.5 transition-[color,transform] duration-150 flex-shrink-0" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-semibold text-xs sm:text-sm text-text-primary leading-snug truncate">
                    {action.label}
                  </h3>
                  <p className="text-[11px] sm:text-xs text-text-muted mt-0.5 line-clamp-1">
                    {action.desc}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Dhaka / SEU Campus Prayer Times (controlled by Admin ui.dashboardHome.showPrayerTimes) */}
      {ui.dashboardHome.showPrayerTimes && <PrayerTimesCard compact />}

      {/* Upcoming Exams & Pending Assignments */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <StudioSection
          title="Upcoming Exams"
          subtitle="Next scheduled midterms & finals"
          badge={
            <span className="studio-pill font-mono tabular-nums">
              {stats?.upcomingExams?.length ?? 0}
            </span>
          }
          actions={
            <Link
              href="/dashboard/exams"
              className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline whitespace-nowrap"
            >
              Open Studio
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          }
          bodyClassName="p-4 sm:p-5"
        >
          {stats?.upcomingExams && stats.upcomingExams.length > 0 ? (
            <div className="space-y-2.5">
              {stats.upcomingExams.map((ex) => (
                <Link
                  key={ex.id}
                  href="/dashboard/exams"
                  className="flex items-center justify-between gap-3 p-3 rounded-xl bg-bg-input/60 border border-border/80 hover:border-border-hover transition-colors duration-150"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <p className="text-xs font-bold font-mono text-text-primary truncate">
                        {ex.courseCode}
                      </p>
                      <span className="studio-pill text-[10px] py-0">{ex.examType}</span>
                    </div>
                    <p className="text-[11px] text-text-muted truncate mt-1 font-mono tabular-nums">
                      {formatRoom(ex.room)} · {ex.startTime}
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-accent/12 border border-accent/25 text-[11px] font-mono tabular-nums font-semibold text-accent flex-shrink-0">
                    {ex.date}
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <div className="py-4 px-2 text-center space-y-1.5">
              <p className="text-xs font-medium text-text-secondary">No upcoming exams scheduled</p>
              <p className="text-xs text-text-muted leading-relaxed">
                Upload exam routine screenshots in{" "}
                <Link href="/dashboard/exams" className="text-accent font-semibold hover:underline">
                  Exam Routine Studio
                </Link>
                .
              </p>
            </div>
          )}
        </StudioSection>

        <StudioSection
          title="Pending Deadlines"
          subtitle="Upcoming labs, quizzes & coursework"
          badge={
            <span className="studio-pill font-mono tabular-nums">
              {stats?.upcomingAssignments?.length ?? 0}
            </span>
          }
          actions={
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={openQuickTaskModal}
                disabled={quickTaskDisabled}
                className="inline-flex items-center gap-1 text-xs font-semibold text-text-secondary hover:text-accent transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
              <Link
                href="/dashboard/assignments"
                className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline whitespace-nowrap"
              >
                View All
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          }
          bodyClassName="p-4 sm:p-5"
        >
          {stats?.upcomingAssignments && stats.upcomingAssignments.length > 0 ? (
            <div className="space-y-2.5">
              {stats.upcomingAssignments.map((a) => (
                <Link
                  key={a.id}
                  href="/dashboard/assignments"
                  className="flex items-center justify-between gap-3 p-3 rounded-xl bg-bg-input/60 border border-border/80 hover:border-border-hover transition-colors duration-150"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-text-primary truncate">{a.title}</p>
                    <p className="text-[11px] text-text-muted truncate mt-0.5">
                      <span className="font-mono">{a.courseCode || "General"}</span> ·{" "}
                      {humanizeTaskStatus(a.status)}
                    </p>
                  </div>
                  <span className="studio-pill font-mono tabular-nums flex-shrink-0">
                    {a.dueDate || "No due date"}
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <div className="py-4 px-2 text-center space-y-1.5">
              <p className="text-xs font-medium text-text-secondary">You&apos;re all caught up</p>
              <p className="text-xs text-text-muted leading-relaxed">
                Add tasks or lab deadlines in{" "}
                <Link
                  href="/dashboard/assignments"
                  className="text-accent font-semibold hover:underline"
                >
                  Assignments
                </Link>
                .
              </p>
            </div>
          )}
        </StudioSection>
      </div>

      {/* Live Official SEU Notices (controlled by Admin ui.dashboardHome.showOfficialNotices) */}
      {ui.dashboardHome.showOfficialNotices && officialNotices.length > 0 && (
        <StudioSection
          title="Latest Official SEU Notices"
          subtitle="Direct announcements from Southeast University"
          badge={
            noticesLive ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                <CheckCircle2 className="w-3 h-3" />
                Live seu.edu.bd
              </span>
            ) : undefined
          }
          actions={
            <Link
              href="/dashboard/events"
              className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline whitespace-nowrap"
            >
              All Notices
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          }
          bodyClassName="p-4 sm:p-5"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {officialNotices.map((notice) => (
              <a
                key={notice.id}
                href={notice.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-start justify-between gap-3 p-3.5 rounded-xl bg-bg-input/60 border border-border/80 hover:border-border-hover transition-colors duration-150 group min-w-0"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                        notice.category === "Notice"
                          ? "bg-amber-500/12 border-amber-500/25 text-amber-700 dark:text-amber-300"
                          : "bg-blue-500/12 border-blue-500/25 text-blue-700 dark:text-blue-300"
                      }`}
                    >
                      {notice.category}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-text-muted">
                      {formatDhakaNoticeDate(notice.publishedAt)}
                    </span>
                  </div>
                  <p className="text-xs sm:text-[13px] font-semibold text-text-primary group-hover:text-accent transition-colors duration-150 line-clamp-2 leading-snug">
                    {notice.title}
                  </p>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-text-muted group-hover:text-accent flex-shrink-0 mt-0.5 transition-colors duration-150" />
              </a>
            ))}
          </div>
        </StudioSection>
      )}

      {/* Customize Quick Actions Modal */}
      {showCustomizeModal && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 modal-safe"
          onClick={() => setShowCustomizeModal(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Customize Quick Actions"
            onClick={(e) => e.stopPropagation()}
            className="modal-surface w-full max-w-lg max-h-[85dvh] flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-border/80 bg-bg-sidebar/50">
              <div>
                <h2 className="text-base font-bold text-text-primary">Customize Quick Actions</h2>
                <p className="text-xs text-text-muted mt-0.5">
                  Pin your favorite SEU shortcuts to your home dashboard.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCustomizeModal(false)}
                aria-label="Close customize modal"
                className="p-2 -mr-1 rounded-xl hover:bg-bg-card-hover text-text-muted hover:text-text-primary transition-colors duration-150"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {allowedQuickActions.map((action) => {
                const pinned = effectivePinnedIds.includes(action.id);
                const basePath = action.href.split("?")[0];
                const hiddenByAdmin = Boolean(ui.pageOverrides[basePath]?.isHiddenInNav);
                return (
                  <button
                    key={action.id}
                    type="button"
                    onClick={() => togglePinnedAction(action.id)}
                    className={`flex items-center gap-3 p-3 rounded-xl border text-left transition-colors duration-150 ${
                      pinned
                        ? "bg-accent/10 border-accent/40"
                        : "bg-bg-input/60 border-border hover:border-border-hover opacity-80 hover:opacity-100"
                    }`}
                  >
                    <div
                      className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
                      style={{ backgroundColor: `${action.color}18` }}
                    >
                      <action.icon className="w-4 h-4" style={{ color: action.color }} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-text-primary truncate">{action.label}</p>
                      <p className="text-[11px] text-text-muted truncate">
                        {hiddenByAdmin && page.isAdmin ? "Hidden in nav · Admin view" : action.desc}
                      </p>
                    </div>
                    <div
                      className={`w-5 h-5 rounded-md flex items-center justify-center flex-shrink-0 ${
                        pinned
                          ? "bg-amber-400 text-slate-950"
                          : "border border-border bg-bg-card"
                      }`}
                    >
                      {pinned && <Check className="w-3.5 h-3.5" />}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="px-5 py-3.5 border-t border-border/80 bg-bg-sidebar/40 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={resetPinnedActions}
                className="text-xs font-semibold text-text-muted hover:text-text-primary transition-colors duration-150"
              >
                Reset to Default
              </button>
              <button
                type="button"
                onClick={() => setShowCustomizeModal(false)}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-semibold hover:brightness-105 transition-[filter] duration-150 font-mono tabular-nums"
              >
                Done ({visibleQuickActions.length} pinned)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Add Task Modal */}
      {showQuickTask && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 modal-safe"
          onClick={() => !isAddingTask && setShowQuickTask(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Quick Add Task"
            onClick={(e) => e.stopPropagation()}
            className="modal-surface w-full max-w-md max-h-[90dvh] flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-border/80 bg-bg-sidebar/50">
              <div>
                <h2 className="text-base font-bold text-text-primary">Quick Add Task / Deadline</h2>
                <p className="text-xs text-text-muted mt-0.5">
                  Synced directly with your Assignments workspace.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowQuickTask(false)}
                aria-label="Close quick task modal"
                className="p-2 -mr-1 rounded-xl hover:bg-bg-card-hover text-text-muted hover:text-text-primary transition-colors duration-150"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleQuickAddTask}
              className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                  Task Title *
                </label>
                <input
                  type="text"
                  required
                  maxLength={150}
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="e.g. Submit CSE261 Lab Report 3"
                  className="studio-input w-full px-3.5 py-2.5 text-base sm:text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                    Course Code (Optional)
                  </label>
                  <input
                    type="text"
                    maxLength={30}
                    value={taskCourse}
                    onChange={(e) => setTaskCourse(e.target.value)}
                    placeholder="e.g. CSE261"
                    className="studio-input w-full px-3.5 py-2.5 text-base sm:text-sm font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                    Due Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={taskDueDate}
                    onChange={(e) => setTaskDueDate(e.target.value)}
                    className="studio-input w-full px-3.5 py-2.5 text-base sm:text-sm font-mono tabular-nums"
                  />
                </div>
              </div>

              <div className="flex gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setShowQuickTask(false)}
                  className="flex-1 px-4 py-2.5 rounded-xl bg-bg-card border border-border hover:border-border-hover text-sm font-medium text-text-secondary hover:text-text-primary transition-colors duration-150"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isAddingTask || !taskTitle.trim() || quickTaskDisabled}
                  className="flex-1 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 font-semibold text-sm hover:brightness-105 transition-[filter,opacity] duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isAddingTask ? "Saving..." : "Add Task"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
