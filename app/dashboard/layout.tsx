"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import { ACTIVATE_PATH, DRIVER_PORTAL_PATH, isDriverPortalPath } from "@/lib/role-access";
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
  CalendarCheck,
  FileUser,
  Wrench,
  Search,
  FolderArchive,
  MessageSquareHeart,
  ShoppingBag,
} from "lucide-react";
import { ThemeToggle } from "@/components/ThemeProvider";
import { openCommandPalette } from "@/lib/command-palette-trigger";
import { acquireBodyScrollLock } from "@/lib/scroll-lock";
import { getPendingAssignmentCount } from "./actions";
import { getClasses } from "./routine/actions";
import {
  evaluateDueClassAlarms,
  registerServiceWorker,
  unlockAlarmAudio,
  type SchedulableClass,
} from "@/lib/alarm";

const navItems = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/dashboard/routine", label: "Class Routine", icon: Clock },
  { href: "/dashboard/advising", label: "Advising Planner", icon: CalendarClock },
  { href: "/dashboard/exams", label: "Exam Routine", icon: CalendarCheck },
  { href: "/dashboard/question-bank", label: "Question Bank", icon: FolderArchive },
  { href: "/dashboard/cgpa", label: "CGPA Calculator", icon: Calculator },
  { href: "/dashboard/ai", label: "AI Study Studio", icon: Bot },
  { href: "/dashboard/resume", label: "Resume Builder", icon: FileUser },
  { href: "/tools", label: "Student Toolkit", icon: Wrench },
  { href: "/dashboard/chat", label: "UniChat", icon: MessageSquareHeart },
  { href: "/dashboard/mart", label: "Campus Mart", icon: ShoppingBag },
  { href: "/dashboard/forum", label: "Forum", icon: MessageSquare },
  { href: "/dashboard/resources", label: "Resources", icon: BookOpen },
  { href: "/dashboard/events", label: "Events", icon: Calendar },
  { href: "/dashboard/bus", label: "Bus Tracker", icon: Bus },
  { href: "/dashboard/bus/driver", label: "Driver Portal", icon: Navigation },
  { href: "/dashboard/assignments", label: "Assignments", icon: ClipboardList },
  { href: "/dashboard/faculty", label: "Faculty Reviews", icon: Star },
  { href: "/dashboard/admin", label: "Admin Panel", icon: ShieldAlert },
];

const mobileQuickTabs = [
  { href: "/dashboard", label: "Home", icon: LayoutDashboard },
  { href: "/dashboard/routine", label: "Routine", icon: Clock },
  { href: "/dashboard/question-bank", label: "Q-Bank", icon: FolderArchive },
  { href: "/dashboard/chat", label: "Chat", icon: MessageSquareHeart },
  { href: "/dashboard/ai", label: "AI", icon: Bot },
];

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { data: session, status } = useSession();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [pendingTasks, setPendingTasks] = useState(0);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const userRole = (session?.user as { role?: string } | undefined)?.role;
  const hasActivePass =
    (session?.user as { hasActiveMembership?: boolean } | undefined)?.hasActiveMembership ?? true;
  const isDriverRole = userRole === "DRIVER";
  const isDriverPortal = isDriverPortalPath(pathname);
  const isFullBleedChat = pathname === "/dashboard/chat";

  // Reset avatar fallback flag whenever the user uploads a new avatar URL
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAvatarFailed(false);
  }, [session?.user?.image]);

  // Client-side safety net: keep DRIVER on Driver Portal, unpaid STUDENT on /activate,
  // and non-ADMIN away from Admin Panel & Driver Portal
  useEffect(() => {
    if (isDriverRole && !isDriverPortal) {
      router.replace(DRIVER_PORTAL_PATH);
      return;
    }
    if (status === "authenticated" && userRole === "STUDENT") {
      if (!hasActivePass) {
        router.replace(ACTIVATE_PATH);
        return;
      }
      if (isDriverPortal || pathname === "/dashboard/admin" || pathname.startsWith("/dashboard/admin/")) {
        router.replace("/dashboard");
      }
    }
  }, [isDriverRole, isDriverPortal, status, userRole, hasActivePass, pathname, router]);

  const classesRef = useRef<SchedulableClass[]>([]);

  const clearDriverSessionStorage = () => {
    try {
      localStorage.removeItem("seu_driver_session");
      localStorage.removeItem("seu_driver_token");
    } catch {
      // Ignore storage access errors
    }
  };

  // Unlock Web Audio on user interaction until AudioContext is running (iOS scroll swipes don't unlock)
  useEffect(() => {
    const handleUnlock = () => {
      if (unlockAlarmAudio()) {
        window.removeEventListener("pointerdown", handleUnlock);
        window.removeEventListener("keydown", handleUnlock);
      }
    };
    window.addEventListener("pointerdown", handleUnlock, { passive: true });
    window.addEventListener("keydown", handleUnlock, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", handleUnlock);
      window.removeEventListener("keydown", handleUnlock);
    };
  }, []);

  // Close mobile sidebar on Escape key
  useEffect(() => {
    if (!sidebarOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSidebarOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [sidebarOpen]);

  // Lock background page scroll cleanly via shared reference-counted lock
  useEffect(() => {
    if (!sidebarOpen) return;
    const releaseLock = acquireBodyScrollLock();
    return () => {
      releaseLock();
    };
  }, [sidebarOpen]);

  // Keep notification indicator accurate & run live class alarm checks across all dashboard pages
  useEffect(() => {
    if (
      isDriverPortal ||
      isDriverRole ||
      !session?.user?.id ||
      (userRole === "STUDENT" && !hasActivePass)
    ) {
      return;
    }
    let cancelled = false;

    registerServiceWorker();

    const refreshPendingTasks = () => {
      getPendingAssignmentCount()
        .then((res) => {
          if (!cancelled) {
            setPendingTasks(res.count ?? 0);
          }
        })
        .catch(() => {});
    };

    refreshPendingTasks();

    const refreshClasses = () => {
      getClasses()
        .then((res) => {
          if (cancelled) return;
          classesRef.current = res.data ?? [];
          if (classesRef.current.length > 0) {
            evaluateDueClassAlarms(classesRef.current);
          }
        })
        .catch(() => {});
    };

    refreshClasses();
    const alarmTimer = setInterval(() => {
      if (!cancelled && classesRef.current.length > 0) {
        evaluateDueClassAlarms(classesRef.current);
      }
    }, 30_000);

    window.addEventListener("seu:classes-updated", refreshClasses);
    window.addEventListener("seu:assignments-updated", refreshPendingTasks);

    return () => {
      cancelled = true;
      clearInterval(alarmTimer);
      window.removeEventListener("seu:classes-updated", refreshClasses);
      window.removeEventListener("seu:assignments-updated", refreshPendingTasks);
    };
  }, [session?.user?.id, isDriverPortal, isDriverRole, userRole, hasActivePass]);

  // Locked-down minimal shell for DRIVER accounts (and while hydrating on Driver Portal to avoid flashing student nav)
  if (isDriverRole || (isDriverPortal && status === "loading")) {
    return (
      <div className="min-h-dvh flex flex-col bg-bg-dark">
        <header className="no-print pt-safe px-safe border-b border-border bg-bg-dark/90 backdrop-blur-sm sticky top-0 z-30">
          <div className="h-14 [@media(max-height:480px)]:h-12 flex items-center justify-between gap-2.5 sm:gap-3 px-3 sm:px-4">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary-light to-amber-500 flex items-center justify-center flex-shrink-0">
                <Bus className="w-4 h-4 text-white" />
              </div>
              <span className="text-sm font-bold text-text-primary truncate">
                SEU <span className="gradient-text">Driver Portal</span>
              </span>
            </div>
            <div className="flex items-center gap-2.5 flex-shrink-0">
              {session?.user?.name && (
                <span className="hidden sm:inline text-xs text-text-secondary truncate max-w-[160px]">
                  {session.user.name}
                </span>
              )}
              <button
                type="button"
                onClick={async () => {
                  clearDriverSessionStorage();
                  await signOut({ redirect: false });
                  router.replace("/login");
                  router.refresh();
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-danger hover:bg-danger/10 px-3 py-1.5 rounded-lg border border-border transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          </div>
        </header>
        <main className="flex-1 min-w-0 pt-3.5 sm:pt-6 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] pl-[calc(0.875rem+env(safe-area-inset-left,0px))] pr-[calc(0.875rem+env(safe-area-inset-right,0px))] sm:pl-[calc(1.5rem+env(safe-area-inset-left,0px))] sm:pr-[calc(1.5rem+env(safe-area-inset-right,0px))]">
          {isDriverPortal ? children : null}
        </main>
      </div>
    );
  }

  const activeNavItem = navItems.find((item) =>
    item.href === "/dashboard" || item.href === "/dashboard/bus"
      ? pathname === item.href
      : pathname === item.href || pathname.startsWith(item.href + "/")
  );

  return (
    <div className="min-h-dvh flex max-w-full">
      <AnimatePresence>
        {sidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSidebarOpen(false)}
            className="no-print fixed inset-0 bg-black/60 backdrop-blur-[2px] z-40 lg:hidden"
          />
        )}
      </AnimatePresence>

      <aside
        className={`no-print fixed lg:sticky top-0 left-0 h-dvh z-50 flex flex-col bg-bg-sidebar border-r border-border transition-transform duration-300 ease-[var(--ease-drawer)] lg:transition-none w-72 max-w-[85vw] pt-safe pb-safe pl-safe ${
          collapsed ? "lg:w-[72px]" : "lg:w-56 xl:w-64"
        } ${sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}
      >
        <div className="h-14 sm:h-16 [@media(max-height:480px)]:h-12 flex items-center justify-between px-4 border-b border-border flex-shrink-0">
          <Link
            href="/dashboard"
            onClick={() => setSidebarOpen(false)}
            className={`flex items-center gap-2 ${collapsed ? "lg:mx-auto" : ""}`}
          >
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary-light to-accent flex items-center justify-center flex-shrink-0">
              <GraduationCap className="w-4.5 h-4.5 text-white" />
            </div>
            <span
              className={`text-sm font-bold text-text-primary whitespace-nowrap ${
                collapsed ? "lg:hidden" : ""
              }`}
            >
              SEU <span className="gradient-text">Companion</span>
            </span>
          </Link>
          <button
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
            className="lg:hidden p-2 -mr-1 rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-card-hover transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto overscroll-contain py-3 px-2 space-y-1">
          {navItems
            .filter((item) => {
              if (item.href === "/dashboard/admin") {
                return userRole === "ADMIN";
              }
              if (item.href === "/dashboard/bus/driver") {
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
                  <span className={`whitespace-nowrap ${collapsed ? "lg:hidden" : ""}`}>
                    {item.label}
                  </span>
                </Link>
              );
            })}
        </nav>

        <div className="border-t border-border p-2 space-y-1 flex-shrink-0">
          <Link
            href="/dashboard/profile"
            onClick={() => setSidebarOpen(false)}
            className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-all ${
              pathname === "/dashboard/profile"
                ? "bg-primary/15 text-accent border border-primary/20"
                : "text-text-secondary hover:bg-bg-card-hover hover:text-text-primary"
            }`}
          >
            <User className="w-5 h-5 text-text-muted flex-shrink-0" />
            <span className={collapsed ? "lg:hidden" : ""}>Profile</span>
          </Link>
          <button
            onClick={async () => {
              setSidebarOpen(false);
              clearDriverSessionStorage();
              await signOut({ redirect: false });
              router.replace("/login");
              router.refresh();
            }}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-text-secondary hover:bg-danger/10 hover:text-danger transition-all"
          >
            <LogOut className="w-5 h-5 text-text-muted flex-shrink-0" />
            <span className={collapsed ? "lg:hidden" : ""}>Sign Out</span>
          </button>

          <button
            type="button"
            onClick={() => setCollapsed(!collapsed)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="hidden lg:flex w-full items-center justify-center gap-3 px-3 py-2 rounded-xl text-text-muted hover:text-text-secondary hover:bg-bg-card-hover transition-all"
          >
            <ChevronLeft
              className={`w-4 h-4 transition-transform duration-300 ${
                collapsed ? "rotate-180" : ""
              }`}
            />
            {!collapsed && <span className="text-xs">Collapse</span>}
          </button>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col min-h-dvh print:block print:min-h-0">
        <header className="no-print pt-safe px-safe border-b border-border bg-bg-dark/85 backdrop-blur-md sticky top-0 z-30">
          <div className="h-14 sm:h-16 [@media(max-height:480px)]:h-12 flex items-center justify-between gap-1.5 sm:gap-2 px-2.5 sm:px-4 lg:px-6">
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
            <button
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden text-text-muted hover:text-text-primary p-2 -ml-1 rounded-xl hover:bg-bg-card-hover transition-colors flex-shrink-0 min-w-10 min-h-10 inline-flex items-center justify-center"
            >
              <Menu className="w-5 h-5" />
            </button>

            <span className="lg:hidden text-sm font-semibold text-text-primary truncate">
              {pathname === "/dashboard/profile"
                ? "Profile"
                : activeNavItem?.label || "SEU Companion"}
            </span>
          </div>

          <div className="flex items-center gap-1 sm:gap-2.5 flex-shrink-0">
            <button
              type="button"
              onClick={openCommandPalette}
              aria-label="Quick search tools and pages"
              className="inline-flex items-center justify-center gap-2 min-h-10 min-w-10 sm:min-w-0 p-2 sm:px-2.5 sm:py-1.5 rounded-xl border border-border bg-bg-card/70 text-xs text-text-muted hover:text-text-primary hover:border-border-hover transition-colors"
            >
              <Search className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              <span className="hidden sm:inline">Quick Jump</span>
              <kbd className="hidden md:inline-block px-1.5 py-0.5 text-[10px] rounded bg-bg-dark border border-border font-mono">
                Ctrl K
              </kbd>
            </button>

            <ThemeToggle />

            <Link
              href="/dashboard/assignments"
              aria-label="Assignments and deadlines"
              title={
                pendingTasks > 0
                  ? `${pendingTasks} pending assignment${pendingTasks === 1 ? "" : "s"}`
                  : "No pending assignments"
              }
              className="relative p-2 rounded-xl text-text-muted hover:text-text-primary hover:bg-bg-card-hover transition-all min-w-10 min-h-10 inline-flex items-center justify-center"
            >
              <Bell className="w-5 h-5" />
              {pendingTasks > 0 && (
                <span className="absolute top-2 right-2 w-2 h-2 bg-accent rounded-full" />
              )}
            </Link>

            <Link href="/dashboard/profile" aria-label="User profile" className="p-0.5">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary-light to-accent flex items-center justify-center text-white text-xs font-bold cursor-pointer hover:shadow-lg hover:shadow-accent/20 transition-all overflow-hidden">
                {session?.user?.image && !avatarFailed ? (
                  <Image
                    src={session.user.image}
                    alt="Avatar"
                    width={32}
                    height={32}
                    unoptimized
                    onError={() => setAvatarFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  session?.user?.name?.charAt(0)?.toUpperCase() || "U"
                )}
              </div>
            </Link>
          </div>
          </div>
        </header>

        <main
          className={
            isFullBleedChat
              ? "flex-1 min-w-0 min-h-0 p-0 pb-[calc(4rem+env(safe-area-inset-bottom,0px))] [@media(max-height:480px)]:pb-[calc(3rem+env(safe-area-inset-bottom,0px))] lg:pb-0 print:p-0"
              : `flex-1 min-w-0 pt-3.5 sm:pt-5 lg:pt-6 pl-[calc(0.875rem+env(safe-area-inset-left,0px))] pr-[calc(0.875rem+env(safe-area-inset-right,0px))] sm:pl-[calc(1.25rem+env(safe-area-inset-left,0px))] sm:pr-[calc(1.25rem+env(safe-area-inset-right,0px))] lg:pl-[calc(1.5rem+env(safe-area-inset-left,0px))] lg:pr-[calc(1.5rem+env(safe-area-inset-right,0px))] print:p-0 ${
                  isDriverPortal
                    ? "pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]"
                    : "pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] [@media(max-height:480px)]:pb-[calc(4rem+env(safe-area-inset-bottom,0px))] lg:pb-6"
                }`
          }
        >
          {children}
        </main>

        {/* Native-style mobile bottom quick tab bar */}
        {!isDriverPortal && (
          <nav
            aria-label="Mobile primary navigation"
            className="no-print lg:hidden fixed bottom-0 inset-x-0 z-30 bg-bg-sidebar/95 backdrop-blur-md border-t border-border pb-safe px-safe"
          >
            <div className="max-w-lg mx-auto grid grid-cols-6 h-16 [@media(max-height:480px)]:h-12 px-1">
              {mobileQuickTabs.map((tab) => {
                const isActive =
                  tab.href === "/dashboard"
                    ? pathname === "/dashboard"
                    : pathname === tab.href || pathname.startsWith(tab.href + "/");
                return (
                  <Link
                    key={tab.href}
                    href={tab.href}
                    className={`min-w-0 flex flex-col items-center justify-center gap-1 rounded-xl transition-colors ${
                      isActive ? "text-accent" : "text-text-muted hover:text-text-secondary"
                    }`}
                  >
                    <tab.icon className="w-5 h-5 flex-shrink-0" />
                    <span className="text-[10px] font-medium leading-none whitespace-nowrap truncate max-w-full [@media(max-height:480px)]:hidden">
                      {tab.label}
                    </span>
                  </Link>
                );
              })}
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className={`min-w-0 flex flex-col items-center justify-center gap-1 rounded-xl transition-colors ${
                  sidebarOpen ? "text-accent" : "text-text-muted hover:text-text-secondary"
                }`}
              >
                <Menu className="w-5 h-5 flex-shrink-0" />
                <span className="text-[10px] font-medium leading-none whitespace-nowrap [@media(max-height:480px)]:hidden">
                  More
                </span>
              </button>
            </div>
          </nav>
        )}
      </div>
    </div>
  );
}
