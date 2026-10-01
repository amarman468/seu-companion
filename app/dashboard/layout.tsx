"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import {
  GraduationCap,
  LayoutDashboard,
  Clock,
  Calculator,
  Bot,
  MessageSquare,
  BookOpen,
  Calendar,
  Bus,
  ClipboardList,
  Star,
  User,
  LogOut,
  Menu,
  X,
  ChevronLeft,
  Bell,
  ShieldAlert,
  Navigation,
  CalendarClock,
} from "lucide-react";

const navItems = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/dashboard/routine", label: "Class Routine", icon: Clock },
  { href: "/dashboard/advising", label: "Advising Planner", icon: CalendarClock },
  { href: "/dashboard/cgpa", label: "CGPA Calculator", icon: Calculator },
  { href: "/dashboard/ai", label: "AI Assistant", icon: Bot },
  { href: "/dashboard/forum", label: "Forum", icon: MessageSquare },
  { href: "/dashboard/resources", label: "Resources", icon: BookOpen },
  { href: "/dashboard/events", label: "Events", icon: Calendar },
  { href: "/dashboard/bus", label: "Bus Tracker", icon: Bus },
  { href: "/dashboard/bus/driver", label: "Driver Portal", icon: Navigation },
  { href: "/dashboard/assignments", label: "Assignments", icon: ClipboardList },
  { href: "/dashboard/faculty", label: "Faculty Reviews", icon: Star },
  { href: "/dashboard/admin", label: "Admin Panel", icon: ShieldAlert },
];

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { data: session } = useSession();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const userRole = (session?.user as { role?: string })?.role;

  return (
    <div className="min-h-screen flex">
      {/* Mobile Overlay */}
      <AnimatePresence>
        {sidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          />
        )}
      </AnimatePresence>

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 h-screen z-50 flex flex-col bg-bg-sidebar border-r border-border transition-all duration-300 ${
          collapsed ? "w-[72px]" : "w-64"
        } ${sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}
      >
        {/* Logo */}
        <div className="h-16 flex items-center justify-between px-4 border-b border-border">
          {!collapsed && (
            <Link href="/dashboard" className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary-light to-accent flex items-center justify-center flex-shrink-0">
                <GraduationCap className="w-4.5 h-4.5 text-white" />
              </div>
              <span className="text-sm font-bold text-text-primary whitespace-nowrap">
                SEU <span className="gradient-text">Companion</span>
              </span>
            </Link>
          )}
          {collapsed && (
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary-light to-accent flex items-center justify-center mx-auto">
              <GraduationCap className="w-4.5 h-4.5 text-white" />
            </div>
          )}
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden text-text-muted hover:text-text-primary"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Nav Items */}
        <nav className="flex-1 overflow-y-auto py-4 px-2 space-y-1">
          {navItems
            .filter((item) => {
              // Only show Admin Panel to users with ADMIN role
              if (item.href === "/dashboard/admin") {
                return userRole === "ADMIN";
              }
              return true;
            })
            .map((item) => {
            const isActive =
              item.href === "/dashboard" || item.href === "/dashboard/bus"
                ? pathname === item.href
                : pathname === item.href || pathname.startsWith(item.href + "/");
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setSidebarOpen(false)}
                title={collapsed ? item.label : undefined}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 group ${
                  isActive
                    ? "bg-primary/15 text-accent border border-primary/20"
                    : "text-text-secondary hover:bg-bg-card-hover hover:text-text-primary"
                }`}
              >
                <item.icon
                  className={`w-5 h-5 flex-shrink-0 ${
                    isActive
                      ? "text-accent"
                      : "text-text-muted group-hover:text-text-secondary"
                  }`}
                />
                {!collapsed && <span className="whitespace-nowrap">{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        {/* Bottom section */}
        <div className="border-t border-border p-2 space-y-1">
          <Link
            href="/dashboard/profile"
            className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-text-secondary hover:bg-bg-card-hover hover:text-text-primary transition-all"
          >
            <User className="w-5 h-5 text-text-muted flex-shrink-0" />
            {!collapsed && <span>Profile</span>}
          </Link>
          <button
            onClick={() => signOut({ callbackUrl: "/login" })}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-text-secondary hover:bg-danger/10 hover:text-danger transition-all"
          >
            <LogOut className="w-5 h-5 text-text-muted flex-shrink-0" />
            {!collapsed && <span>Sign Out</span>}
          </button>

          {/* Collapse toggle (desktop only) */}
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="hidden lg:flex w-full items-center justify-center gap-3 px-3 py-2 rounded-xl text-text-muted hover:text-text-secondary hover:bg-bg-card-hover transition-all"
          >
            <ChevronLeft
              className={`w-4 h-4 transition-transform duration-300 ${
                collapsed ? "rotate-180" : ""
              }`}
            />
            {!collapsed && (
              <span className="text-xs">Collapse</span>
            )}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-h-screen">
        {/* Top Bar */}
        <header className="h-16 flex items-center justify-between px-4 lg:px-6 border-b border-border bg-bg-dark/80 backdrop-blur-sm sticky top-0 z-30">
          <button
            onClick={() => setSidebarOpen(true)}
            className="lg:hidden text-text-muted hover:text-text-primary p-1"
          >
            <Menu className="w-6 h-6" />
          </button>

          <div className="flex-1" />

          <div className="flex items-center gap-3">
            {/* Notification Bell */}
            <Link href="/dashboard/assignments">
              <button className="relative p-2 rounded-xl text-text-muted hover:text-text-primary hover:bg-bg-card-hover transition-all">
                <Bell className="w-5 h-5" />
                <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-accent rounded-full" />
              </button>
            </Link>

            {/* User Avatar */}
            <Link href="/dashboard/profile">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary-light to-accent flex items-center justify-center text-white text-xs font-bold cursor-pointer hover:shadow-lg hover:shadow-accent/20 transition-all overflow-hidden">
                {session?.user?.image ? (
                  <Image src={session.user.image} alt="Avatar" width={32} height={32} className="w-full h-full object-cover" />
                ) : (
                  session?.user?.name?.charAt(0)?.toUpperCase() || "U"
                )}
              </div>
            </Link>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
}
