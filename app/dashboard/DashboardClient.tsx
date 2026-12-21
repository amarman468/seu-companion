"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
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
  Code2,
  Building2,
  SlidersHorizontal,
  Plus,
  X,
  Check,
  Radio,
  AlertTriangle,
} from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import type { OfficialSeuNotice } from "@/lib/seu-live-sync";
import { PrayerTimesCard } from "@/components/PrayerTimesCard";
import { acquireBodyScrollLock } from "@/lib/scroll-lock";
import { getDhakaIsoDate } from "@/lib/timezone";
import { createAssignment } from "./assignments/actions";

const QUICK_ACTIONS_STORAGE_KEY = "seu_dashboard_quick_actions_v1";

const ALL_QUICK_ACTIONS = [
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

const fadeIn = {
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.04, duration: 0.35 },
  }),
};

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

export default function DashboardClient({
  stats,
  officialNotices = [],
  noticesLive = false,
  initialNowIso,
}: {
  stats: DashboardStats;
  officialNotices?: OfficialSeuNotice[];
  noticesLive?: boolean;
  initialNowIso?: string;
}) {
  const router = useRouter();
  const [nowDate, setNowDate] = useState<Date | null>(() =>
    initialNowIso ? new Date(initialNowIso) : null
  );
  const [pinnedIds, setPinnedIds] = useState<string[]>(DEFAULT_PINNED_IDS);
  const [showCustomizeModal, setShowCustomizeModal] = useState(false);

  // Quick Add Task Modal state
  const [showQuickTask, setShowQuickTask] = useState(false);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskCourse, setTaskCourse] = useState("");
  const [taskDueDate, setTaskDueDate] = useState(() => stats?.todayIso || getDhakaIsoDate());
  const [isAddingTask, setIsAddingTask] = useState(false);

  const openQuickTaskModal = () => {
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
              setPinnedIds(filtered);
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

  const visibleQuickActions = useMemo(() => {
    const map = new Map<string, (typeof ALL_QUICK_ACTIONS)[number]>(
      ALL_QUICK_ACTIONS.map((a) => [a.id, a])
    );
    return pinnedIds
      .map((id) => map.get(id))
      .filter((a): a is (typeof ALL_QUICK_ACTIONS)[number] => Boolean(a));
  }, [pinnedIds]);

  const togglePinnedAction = (id: string) => {
    setPinnedIds((prev) => {
      const exists = prev.includes(id);
      if (exists && prev.length <= 2) {
        toast.info("Keep at least 2 quick actions pinned.");
        return prev;
      }
      const next = exists ? prev.filter((item) => item !== id) : [...prev, id];
      try {
        localStorage.setItem(QUICK_ACTIONS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const resetPinnedActions = () => {
    setPinnedIds(DEFAULT_PINNED_IDS);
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
      const nextAfterActive = parsedSlots.find((s) => s.startSec >= active.endSec)?.slot ?? null;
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

  // Refresh server stats if the user keeps /dashboard open past Dhaka midnight
  useEffect(() => {
    if (!nowDate || !stats?.todayIso) return;
    if (getDhakaIsoDate(nowDate) !== stats.todayIso) {
      router.refresh();
    }
  }, [nowDate, stats?.todayIso, router]);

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

  const handleQuickAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim() || isAddingTask) return;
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

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Welcome Header */}
      <motion.div
        initial={false}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div>
          <h1 className="text-2xl font-bold">Academic Overview</h1>
          <p className="text-text-secondary text-sm mt-1">
            Your classes, deadlines, CGPA, prayer times, and live SEU notices in one place.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={openQuickTaskModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold hover:shadow-md hover:shadow-amber-500/20 transition-all"
          >
            <Plus className="w-3.5 h-3.5" />
            Quick Add Task
          </button>
          <div className="flex items-center gap-2 text-sm text-text-muted" suppressHydrationWarning>
            <Calendar className="w-4 h-4" />
            <span suppressHydrationWarning>
              {new Date().toLocaleDateString("en-US", {
                timeZone: "Asia/Dhaka",
                weekday: "long",
                month: "long",
                day: "numeric",
                year: "numeric",
              })}
            </span>
          </div>
        </div>
      </motion.div>

      {/* Live Class Progress & 15-Min Attendance Grace Window Banner */}
      {liveClassState && (
        <div
          className={`glass-card p-4 sm:p-5 border ${
            liveClassState.mode === "ongoing"
              ? "border-emerald-500/40 bg-emerald-500/5"
              : "border-primary/35 bg-primary/5"
          }`}
        >
          {liveClassState.mode === "ongoing" ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex-shrink-0">
                    <Radio className="w-3.5 h-3.5 animate-pulse" />
                    CLASS IN PROGRESS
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
                    <p className="text-xs text-text-secondary truncate">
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
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-700 dark:text-amber-300 text-xs font-bold font-mono tabular-nums">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Attendance window: {liveClassState.graceLabel} left
                    </span>
                  )}
                  <span className="px-2.5 py-1 rounded-full bg-bg-card border border-border text-xs font-mono font-semibold text-text-primary tabular-nums">
                    {liveClassState.remainingMins}m left
                  </span>
                </div>
              </div>

              <div className="w-full h-2 rounded-full bg-bg-dark/60 overflow-hidden">
                <div
                  className="h-full w-full origin-left rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-transform duration-500 ease-[var(--ease-out)]"
                  style={{ transform: `scaleX(${Math.max(0, Math.min(1, liveClassState.progressPct / 100))})` }}
                />
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-primary/15 text-primary dark:text-accent flex items-center justify-center flex-shrink-0">
                  <Clock className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-primary dark:text-accent">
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
                  <p className="text-xs text-text-muted truncate">
                    {formatRoom(liveClassState.slot.room)} · {liveClassState.slot.startTime}–
                    {liveClassState.slot.endTime}
                  </p>
                </div>
              </div>
              <Link
                href="/dashboard/routine"
                className="text-xs font-semibold text-accent hover:underline flex-shrink-0"
              >
                Full Routine →
              </Link>
            </div>
          )}
        </div>
      )}

      {/* Stats Cards */}
      <div>
        <p className="text-xs text-text-muted mb-3 uppercase tracking-wider">Overview</p>
        <motion.div
          initial={false}
          animate="visible"
          className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"
        >
          {[
            {
              label: "Next Class",
              value: effectiveNextClass?.course || "None",
              sub: effectiveNextClass
                ? `${formatRoom(effectiveNextClass.room)} • ${effectiveNextClass.time}`
                : "No classes left today",
              icon: Clock,
              color: "#3b82f6",
              href: "/dashboard/routine",
            },
            {
              label: "Current CGPA",
              value: stats?.cgpa?.value || "0.00",
              sub: stats?.cgpa ? `${stats.cgpa.credits} credits earned` : "No records yet",
              icon: TrendingUp,
              color: "#22c55e",
              href: "/dashboard/cgpa",
            },
            {
              label: "Pending Tasks",
              value: stats?.pendingTasks?.toString() || "0",
              sub: "Assignments left",
              icon: Bell,
              color: "#f59e0b",
              href: "/dashboard/assignments",
            },
            {
              label: "Forum Posts",
              value: stats?.forumPosts?.toString() || "0",
              sub: "Discussions started",
              icon: MessageSquare,
              color: "#8b5cf6",
              href: "/dashboard/forum",
            },
          ].map((stat, i) => (
            <Link href={stat.href} key={stat.label} className="block min-w-0">
              <motion.div
                variants={fadeIn}
                custom={i}
                className="glass-card p-3 sm:p-5 group hover:border-primary/30 hover:shadow-lg hover:shadow-primary/5 transition-all duration-300 cursor-pointer h-full flex flex-col justify-between"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <p className="text-[11px] sm:text-xs text-text-muted uppercase tracking-wider font-medium truncate">
                    {stat.label}
                  </p>
                  <div
                    className="w-7 h-7 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center flex-shrink-0 transition-transform group-hover:scale-110"
                    style={{ backgroundColor: `${stat.color}15` }}
                  >
                    <stat.icon className="w-3.5 h-3.5 sm:w-5 sm:h-5" style={{ color: stat.color }} />
                  </div>
                </div>
                <div className="min-w-0 mt-1.5 sm:mt-2">
                  <p className="text-lg sm:text-2xl font-bold truncate">{stat.value}</p>
                  <p className="text-[11px] sm:text-xs text-text-secondary mt-0.5 line-clamp-2">
                    {stat.sub}
                  </p>
                </div>
              </motion.div>
            </Link>
          ))}
        </motion.div>
      </div>

      {/* Quick Actions with Customize button */}
      <div>
        <div className="flex items-center justify-between gap-2 mb-3 sm:mb-4">
          <h2 className="text-lg font-semibold">Quick Actions</h2>
          <button
            type="button"
            onClick={() => setShowCustomizeModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-bg-card border border-border text-xs font-medium text-text-secondary hover:text-text-primary hover:border-accent/40 transition-all"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-accent" />
            Customize
          </button>
        </div>
        <motion.div
          initial={false}
          animate="visible"
          className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"
        >
          {visibleQuickActions.map((action, i) => (
            <motion.div key={action.href} variants={fadeIn} custom={i + 4} className="min-w-0">
              <Link href={action.href} className="block glass-card p-3.5 sm:p-5 group h-full">
                <div className="flex items-start justify-between mb-2.5 sm:mb-3">
                  <div
                    className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center transition-transform group-hover:scale-110"
                    style={{ backgroundColor: `${action.color}15` }}
                  >
                    <action.icon className="w-5 h-5" style={{ color: action.color }} />
                  </div>
                  <ArrowRight className="w-4 h-4 text-text-muted group-hover:text-text-secondary group-hover:translate-x-1 transition-all flex-shrink-0" />
                </div>
                <h3 className="font-semibold text-xs sm:text-sm leading-snug">{action.label}</h3>
                <p className="text-[11px] sm:text-xs text-text-muted mt-0.5 line-clamp-1">
                  {action.desc}
                </p>
              </Link>
            </motion.div>
          ))}
        </motion.div>
      </div>

      {/* Dhaka / SEU Campus Prayer Times */}
      <PrayerTimesCard compact />

      {/* Upcoming Exams & Pending Assignments */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="glass-card p-4 sm:p-5 space-y-3 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-text-primary flex items-center gap-2 min-w-0">
              <CalendarCheck className="w-4 h-4 text-accent flex-shrink-0" />
              <span className="truncate">Upcoming Exams</span>
            </h2>
            <Link
              href="/dashboard/exams"
              className="text-xs text-accent font-medium hover:underline flex-shrink-0 whitespace-nowrap"
            >
              Open Studio →
            </Link>
          </div>
          {stats?.upcomingExams && stats.upcomingExams.length > 0 ? (
            <div className="space-y-2">
              {stats.upcomingExams.map((ex) => (
                <Link
                  key={ex.id}
                  href="/dashboard/exams"
                  className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-bg-dark/50 border border-border hover:border-accent/40 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-text-primary truncate">
                      {ex.courseCode}{" "}
                      <span className="font-normal text-text-muted">({ex.examType})</span>
                    </p>
                    <p className="text-[11px] text-text-muted truncate">
                      {formatRoom(ex.room)} · {ex.startTime}
                    </p>
                  </div>
                  <span className="text-[11px] font-mono font-semibold text-accent flex-shrink-0">
                    {ex.date}
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <p className="text-xs text-text-muted py-3">
              No upcoming exams scheduled yet. Upload exam routine screenshots in{" "}
              <Link href="/dashboard/exams" className="text-accent underline">
                Exam Routine Studio
              </Link>
              .
            </p>
          )}
        </div>

        <div className="glass-card p-4 sm:p-5 space-y-3 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-text-primary flex items-center gap-2 min-w-0">
              <Bell className="w-4 h-4 text-accent flex-shrink-0" />
              <span className="truncate">Pending Deadlines</span>
            </h2>
            <div className="flex items-center gap-2.5 flex-shrink-0">
              <button
                type="button"
                onClick={openQuickTaskModal}
                className="inline-flex items-center gap-1 text-xs font-semibold text-text-secondary hover:text-accent transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
              <Link
                href="/dashboard/assignments"
                className="text-xs text-accent font-medium hover:underline whitespace-nowrap"
              >
                View All →
              </Link>
            </div>
          </div>
          {stats?.upcomingAssignments && stats.upcomingAssignments.length > 0 ? (
            <div className="space-y-2">
              {stats.upcomingAssignments.map((a) => (
                <Link
                  key={a.id}
                  href="/dashboard/assignments"
                  className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-bg-dark/50 border border-border hover:border-accent/40 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-text-primary truncate">{a.title}</p>
                    <p className="text-[11px] text-text-muted truncate">
                      {a.courseCode || "General"} · {humanizeTaskStatus(a.status)}
                    </p>
                  </div>
                  <span className="text-[11px] font-mono text-text-secondary flex-shrink-0">
                    {a.dueDate || "No due date"}
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <p className="text-xs text-text-muted py-3">
              You&apos;re all caught up! Add tasks or lab deadlines in{" "}
              <Link href="/dashboard/assignments" className="text-accent underline">
                Assignments
              </Link>
              .
            </p>
          )}
        </div>
      </div>

      {/* Live Official SEU Notices */}
      {officialNotices.length > 0 && (
        <div className="glass-card p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Bell className="w-4 h-4 text-accent flex-shrink-0" />
              <h2 className="text-sm font-semibold text-text-primary truncate">
                Latest Official SEU Notices
              </h2>
              {noticesLive && (
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 text-[10px] font-bold">
                  <CheckCircle2 className="w-3 h-3" /> Live seu.edu.bd
                </span>
              )}
            </div>
            <Link
              href="/dashboard/events"
              className="text-xs text-accent font-medium hover:underline flex-shrink-0 whitespace-nowrap"
            >
              All Notices →
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {officialNotices.map((notice) => (
              <a
                key={notice.id}
                href={notice.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-start justify-between gap-2.5 p-3 rounded-xl bg-bg-dark/50 border border-border hover:border-accent/40 transition-colors group min-w-0"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 mb-0.5">
                    <span
                      className={`text-[10px] font-bold uppercase ${
                        notice.category === "Notice"
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-blue-600 dark:text-blue-400"
                      }`}
                    >
                      {notice.category}
                    </span>
                    <span className="text-[10px] font-mono text-text-muted">
                      · {formatDhakaNoticeDate(notice.publishedAt)}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-text-primary group-hover:text-accent transition-colors line-clamp-2">
                    {notice.title}
                  </p>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-text-muted group-hover:text-accent flex-shrink-0 mt-0.5" />
              </a>
            ))}
          </div>
        </div>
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
            <div className="flex items-center justify-between px-5 pt-5 pb-3 border-b border-border/70">
              <div>
                <h2 className="text-base font-bold">Customize Quick Actions</h2>
                <p className="text-xs text-text-muted">
                  Pin your favorite SEU shortcuts to your home dashboard.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCustomizeModal(false)}
                aria-label="Close customize modal"
                className="p-2 -mr-1 rounded-lg hover:bg-bg-card-hover text-text-muted"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {ALL_QUICK_ACTIONS.map((action) => {
                const pinned = pinnedIds.includes(action.id);
                return (
                  <button
                    key={action.id}
                    type="button"
                    onClick={() => togglePinnedAction(action.id)}
                    className={`flex items-center gap-3 p-3 rounded-xl border text-left transition-all ${
                      pinned
                        ? "bg-primary/10 border-primary/40"
                        : "bg-bg-card border-border opacity-70 hover:opacity-100"
                    }`}
                  >
                    <div
                      className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
                      style={{ backgroundColor: `${action.color}18` }}
                    >
                      <action.icon className="w-4 h-4" style={{ color: action.color }} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-text-primary truncate">{action.label}</p>
                      <p className="text-[11px] text-text-muted truncate">{action.desc}</p>
                    </div>
                    <div
                      className={`w-5 h-5 rounded-md flex items-center justify-center flex-shrink-0 ${
                        pinned
                          ? "bg-primary text-white"
                          : "border border-border bg-bg-dark/40"
                      }`}
                    >
                      {pinned && <Check className="w-3.5 h-3.5" />}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="px-5 py-3.5 border-t border-border/70 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={resetPinnedActions}
                className="text-xs font-medium text-text-muted hover:text-text-primary"
              >
                Reset to Default
              </button>
              <button
                type="button"
                onClick={() => setShowCustomizeModal(false)}
                className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-semibold"
              >
                Done ({pinnedIds.length} pinned)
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
            <div className="flex items-center justify-between px-5 pt-5 pb-3 border-b border-border/70">
              <h2 className="text-base font-bold">Quick Add Task / Deadline</h2>
              <button
                type="button"
                onClick={() => setShowQuickTask(false)}
                aria-label="Close quick task modal"
                className="p-2 -mr-1 rounded-lg hover:bg-bg-card-hover text-text-muted"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleQuickAddTask} className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">
                  Task Title *
                </label>
                <input
                  type="text"
                  required
                  maxLength={150}
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="e.g. Submit CSE261 Lab Report 3"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary focus:outline-none focus:border-accent"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-text-secondary mb-1">
                    Course Code (Optional)
                  </label>
                  <input
                    type="text"
                    maxLength={30}
                    value={taskCourse}
                    onChange={(e) => setTaskCourse(e.target.value)}
                    placeholder="e.g. CSE261"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary focus:outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-text-secondary mb-1">
                    Due Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={taskDueDate}
                    onChange={(e) => setTaskDueDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary focus:outline-none focus:border-accent"
                  />
                </div>
              </div>

              <div className="flex gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setShowQuickTask(false)}
                  className="flex-1 px-4 py-2.5 rounded-xl border border-border text-sm text-text-secondary hover:bg-bg-card-hover"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isAddingTask || !taskTitle.trim()}
                  className="flex-1 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 font-semibold text-sm disabled:opacity-50"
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
