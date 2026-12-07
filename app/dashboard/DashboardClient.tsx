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
} from "lucide-react";
import Link from "next/link";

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
}

export default function DashboardClient({ stats }: { stats: DashboardStats }) {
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
            Welcome back! 👋
          </h1>
          <p className="text-text-secondary text-sm mt-1">
            Here&apos;s what&apos;s happening with your academic life today.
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
            sub: stats?.nextClass ? `Room ${stats.nextClass.room} • ${stats.nextClass.time}` : "No classes today",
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
              className="glass-card p-3.5 sm:p-5 group hover:border-primary/30 hover:shadow-lg hover:shadow-primary/5 transition-all duration-300 cursor-pointer h-full"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] sm:text-xs text-text-muted uppercase tracking-wider font-medium truncate">
                    {stat.label}
                  </p>
                  <p className="text-xl sm:text-2xl font-bold mt-1 sm:mt-1.5 truncate">
                    {stat.value}
                  </p>
                  <p className="text-[11px] sm:text-xs text-text-secondary mt-1 line-clamp-2">
                    {stat.sub}
                  </p>
                </div>
                <div
                  className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center flex-shrink-0 transition-transform group-hover:scale-110"
                  style={{ backgroundColor: `${stat.color}15` }}
                >
                  <stat.icon className="w-4 h-4 sm:w-5 sm:h-5" style={{ color: stat.color }} />
                </div>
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

      {/* Recent Activity Placeholder */}
      <div>
        <h2 className="text-lg font-semibold mb-4">Recent Activity</h2>
        <div className="glass-card p-6 text-center">
          <p className="text-text-secondary text-sm">
            Start using the app to see your recent activity here!
          </p>
          <p className="text-text-muted text-xs mt-1">
            Your class schedule, forum posts, and AI chats will appear here.
          </p>
        </div>
      </div>
    </div>
  );
}
