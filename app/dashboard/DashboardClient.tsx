"use client";

import { motion } from "framer-motion";
import {
  Clock,
  
  Bot,
  MessageSquare,
  BookOpen,
  Star,
  ArrowRight,
  TrendingUp,
  Bell,
  Calendar,
  Bus,
  FileText,
  CalendarDays,
  CalendarCheck,
  FileUser,
  ExternalLink,
  CheckCircle2,
} from "lucide-react";
import Link from "next/link";
import type { OfficialSeuNotice } from "@/lib/seu-live-sync";

const quickActions = [
  {
    href: "/dashboard/ai",
    icon: Bot,
    label: "AI Assistant",
    desc: "Get study help",
    color: "#8b5cf6",
  },
  {
    href: "/dashboard/faculty",
    icon: Star,
    label: "Faculty Reviews",
    desc: "Rate your teachers",
    color: "#ec4899",
  },
  {
    href: "/dashboard/resources",
    icon: BookOpen,
    label: "Resources",
    desc: "Notes & past papers",
    color: "#06b6d4",
  },
  {
    href: "/dashboard/bus",
    icon: Bus,
    label: "Bus Tracker",
    desc: "Live SEU transport",
    color: "#eab308",
  },
  {
    href: "/dashboard/advising",
    icon: FileText,
    label: "Pre-Advising Helper",
    desc: "Plan your courses",
    color: "#f97316",
  },
  {
    href: "/dashboard/exams",
    icon: CalendarCheck,
    label: "Exam Routine (AI OCR)",
    desc: "Scan routine & clashes",
    color: "#f59e0b",
  },
  {
    href: "/dashboard/resume",
    icon: FileUser,
    label: "Resume Builder",
    desc: "Cloud ATS vector PDF",
    color: "#3b82f6",
  },
  {
    href: "/dashboard/events",
    icon: CalendarDays,
    label: "Campus Events",
    desc: "Upcoming activities",
    color: "#10b981",
  },
];

const fadeIn = {
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.05, duration: 0.4 },
  }),
};

interface DashboardStats {
  nextClass?: { course: string; room: string; time: string } | null;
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

export default function DashboardClient({
  stats,
  officialNotices = [],
  noticesLive = false,
}: {
  stats: DashboardStats;
  officialNotices?: OfficialSeuNotice[];
  noticesLive?: boolean;
}) {
  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Welcome Header */}
      <motion.div
        initial={false}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div>
          <h1 className="text-2xl font-bold">
            Academic Overview
          </h1>
          <p className="text-text-secondary text-sm mt-1">
            Your classes, deadlines, CGPA, and live SEU notices in one place.
          </p>
        </div>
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
      </motion.div>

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
            value: stats?.nextClass?.course || "None",
            sub: stats?.nextClass
              ? `${formatRoom(stats.nextClass.room)} • ${stats.nextClass.time}`
              : "No classes today",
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
                <p className="text-lg sm:text-2xl font-bold truncate">
                  {stat.value}
                </p>
                <p className="text-[11px] sm:text-xs text-text-secondary mt-0.5 line-clamp-2">
                  {stat.sub}
                </p>
              </div>
            </motion.div>
          </Link>
        ))}
        </motion.div>
      </div>

      {/* Quick Actions */}
      <div>
        <h2 className="text-lg font-semibold mb-3 sm:mb-4">Quick Actions</h2>
        <motion.div
          initial={false}
          animate="visible"
          className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"
        >
          {quickActions.map((action, i) => (
            <motion.div key={action.href} variants={fadeIn} custom={i + 4} className="min-w-0">
              <Link href={action.href} className="block glass-card p-3.5 sm:p-5 group h-full">
                <div className="flex items-start justify-between mb-2.5 sm:mb-3">
                  <div
                    className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center transition-transform group-hover:scale-110"
                    style={{ backgroundColor: `${action.color}15` }}
                  >
                    <action.icon
                      className="w-5 h-5"
                      style={{ color: action.color }}
                    />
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

      {/* Upcoming Exams & Pending Assignments */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="glass-card p-4 sm:p-5 space-y-3 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-text-primary flex items-center gap-2 min-w-0">
              <CalendarCheck className="w-4 h-4 text-accent flex-shrink-0" />
              <span className="truncate">Upcoming Exams</span>
            </h2>
            <Link href="/dashboard/exams" className="text-xs text-accent font-medium hover:underline flex-shrink-0 whitespace-nowrap">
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
            <Link
              href="/dashboard/assignments"
              className="text-xs text-accent font-medium hover:underline flex-shrink-0 whitespace-nowrap"
            >
              View All →
            </Link>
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
    </div>
  );
}
