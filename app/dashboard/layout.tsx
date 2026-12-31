"use client";

import { useState, useEffect, useRef, useSyncExternalStore } from "react";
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
  Home,
  EyeOff,
  RefreshCw,
  type LucideIcon,
} from "lucide-react";
import { ThemeToggle } from "@/components/ThemeProvider";
import { useSiteFeatures, useUiConfig } from "@/components/studio/StudioContext";
import type { FeatureFlagKey } from "@/lib/site-config-types";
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

type NavGroupId = "WORKSPACE" | "ACADEMICS" | "COMMUNITY" | "CAMPUS & TOOLS" | "ADMIN";

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  group: NavGroupId;
  accent: string;
  adminOnly?: boolean;
  feature?: FeatureFlagKey;
}

const NAV_GROUP_ORDER: readonly NavGroupId[] = [
  "WORKSPACE",
  "ACADEMICS",
  "COMMUNITY",
  "CAMPUS & TOOLS",
  "ADMIN",
];

const NAV_GROUP_LABELS: Record<NavGroupId, string> = {
  WORKSPACE: "Workspace",
  ACADEMICS: "Academics",
  COMMUNITY: "Community",
  "CAMPUS & TOOLS": "Campus & Tools",
  ADMIN: "Admin",
};

const navItems: readonly NavItem[] = [
  {
    href: "/dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
    group: "WORKSPACE",
    accent: "from-amber-400 to-amber-500",
  },
  {
    href: "/dashboard/ums-sync",
    label: "UMS Sync",
    icon: RefreshCw,
    group: "WORKSPACE",
    accent: "from-emerald-400 to-teal-500",
    feature: "umsSync",
  },
  {
    href: "/dashboard/routine",
    label: "Class Routine",
    icon: Clock,
    group: "ACADEMICS",
    accent: "from-sky-400 to-blue-500",
  },
  {
    href: "/dashboard/advising",
    label: "Advising Planner",
    icon: CalendarClock,
    group: "ACADEMICS",
    accent: "from-indigo-400 to-violet-500",
  },
  {
    href: "/dashboard/exams",
    label: "Exam Routine",
    icon: CalendarCheck,
    group: "ACADEMICS",
    accent: "from-rose-400 to-pink-500",
  },
  {
    href: "/dashboard/question-bank",
    label: "Question Bank",
    icon: FolderArchive,
    group: "ACADEMICS",
    accent: "from-amber-400 to-orange-500",
    feature: "questionBank",
  },
  {
    href: "/dashboard/cgpa",
    label: "CGPA Calculator",
    icon: Calculator,
    group: "ACADEMICS",
    accent: "from-emerald-400 to-teal-500",
  },
  {
    href: "/dashboard/ai",
    label: "AI Study Studio",
    icon: Bot,
    group: "ACADEMICS",
    accent: "from-violet-400 to-purple-500",
    feature: "aiChat",
  },
  {
    href: "/dashboard/resume",
    label: "Resume Builder",
    icon: FileUser,
    group: "ACADEMICS",
    accent: "from-cyan-400 to-sky-500",
  },
  {
    href: "/dashboard/assignments",
    label: "Assignments",
    icon: ClipboardList,
    group: "ACADEMICS",
    accent: "from-amber-400 to-yellow-500",
  },
  {
    href: "/dashboard/resources",
    label: "Resources",
    icon: BookOpen,
    group: "ACADEMICS",
    accent: "from-teal-400 to-emerald-500",
    feature: "resources",
  },
  {
    href: "/dashboard/chat",
    label: "UniChat",
    icon: MessageSquareHeart,
    group: "COMMUNITY",
    accent: "from-amber-400 to-amber-500",
    feature: "uniChat",
  },
  {
    href: "/dashboard/mart",
    label: "Campus Mart",
    icon: ShoppingBag,
    group: "COMMUNITY",
    accent: "from-orange-400 to-amber-500",
    feature: "campusMart",
  },
  {
    href: "/dashboard/to-let",
    label: "Campus To-Let",
    icon: Home,
    group: "COMMUNITY",
    accent: "from-emerald-400 to-teal-500",
    feature: "toLet",
  },
  {
    href: "/dashboard/forum",
    label: "Forum",
    icon: MessageSquare,
    group: "COMMUNITY",
    accent: "from-blue-400 to-indigo-500",
    feature: "forum",
  },
  {
    href: "/dashboard/faculty",
    label: "Faculty Reviews",
    icon: Star,
    group: "COMMUNITY",
    accent: "from-amber-400 to-amber-500",
  },
  {
    href: "/dashboard/events",
    label: "Events",
    icon: Calendar,
    group: "COMMUNITY",
    accent: "from-pink-400 to-rose-500",
  },
  {
    href: "/dashboard/bus",
    label: "Bus Tracker",
    icon: Bus,
    group: "CAMPUS & TOOLS",
    accent: "from-emerald-400 to-teal-500",
    feature: "busLiveTracking",
  },
  {
    href: "/tools",
    label: "Student Toolkit",
    icon: Wrench,
    group: "CAMPUS & TOOLS",
    accent: "from-cyan-400 to-blue-500",
  },
  {
    href: "/dashboard/admin",
    label: "Admin Panel",
    icon: ShieldAlert,
    group: "ADMIN",
    accent: "from-rose-400 to-orange-500",
    adminOnly: true,
  },
  {
    href: "/dashboard/bus/driver",
    label: "Driver Portal",
    icon: Navigation,
    group: "ADMIN",
    accent: "from-amber-400 to-orange-500",
    adminOnly: true,
  },
];

const mobileQuickTabs: readonly {
  href: string;
  label: string;
  icon: LucideIcon;
  feature?: FeatureFlagKey;
}[] = [
  { href: "/dashboard", label: "Home", icon: LayoutDashboard },
  { href: "/dashboard/routine", label: "Routine", icon: Clock },
  { href: "/dashboard/question-bank", label: "Q-Bank", icon: FolderArchive, feature: "questionBank" },
  { href: "/dashboard/chat", label: "Chat", icon: MessageSquareHeart, feature: "uniChat" },
  { href: "/dashboard/ai", label: "AI", icon: Bot, feature: "aiChat" },
];

const subscribeMobileViewport = (onStoreChange: () => void) => {
  if (typeof window === "undefined") return () => {};
  const mq = window.matchMedia("(max-width: 1023px)");
  mq.addEventListener("change", onStoreChange);
  return () => mq.removeEventListener("change", onStoreChange);
};

const getMobileViewportSnapshot = () =>
  typeof window !== "undefined" ? window.matchMedia("(max-width: 1023px)").matches : false;

const getMobileViewportServerSnapshot = () => false;

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { data: session, status } = useSession();
  const ui = useUiConfig();
  const features = useSiteFeatures();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [pendingTasks, setPendingTasks] = useState(0);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const isMobileViewport = useSyncExternalStore(
    subscribeMobileViewport,
    getMobileViewportSnapshot,
    getMobileViewportServerSnapshot
  );
  const userRole = (session?.user as { role?: string } | undefined)?.role;
  const isAdmin = userRole === "ADMIN";
  const hasActivePass =
    status === "authenticated"
      ? Boolean((session?.user as { hasActiveMembership?: boolean } | undefined)?.hasActiveMembership)
      : false;
  const isDriverRole = userRole === "DRIVER";
  const isDriverPortal = isDriverPortalPath(pathname);
  const isFullBleedChat = pathname === "/dashboard/chat";

  // Reset avatar fallback flag whenever the user uploads a new avatar URL
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAvatarFailed(false);
  }, [session?.user?.image]);

  // Client-side safety net: redirect unauthenticated users to /login, keep DRIVER on Driver Portal,
  // unpaid STUDENT on /activate, and non-ADMIN away from Admin Panel & Driver Portal
  useEffect(() => {
    if (status === "unauthenticated") {
      const callback = pathname ? `?callbackUrl=${encodeURIComponent(pathname)}` : "";
      router.replace(`/login${callback}`);
      return;
    }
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
        <a
          href="#main-content"
          className="no-print sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[80] focus:px-4 focus:py-2 focus:rounded-xl focus:bg-amber-400 focus:text-slate-950 focus:text-xs focus:font-bold focus:shadow-lg"
        >
          Skip to main content
        </a>
        <header className="no-print pt-safe px-safe border-b border-border/80 bg-bg-dark/90 backdrop-blur-md sticky top-[var(--site-banner-h,0px)] z-30">
          <div className="h-14 [@media(max-height:480px)]:h-12 flex items-center justify-between gap-2.5 sm:gap-3 px-3 sm:px-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-400 to-amber-500 text-slate-950 flex items-center justify-center flex-shrink-0 shadow-xs">
                <Bus className="w-4 h-4" />
              </div>
              <span className="text-sm font-bold tracking-tight text-text-primary truncate">
                {ui.brand.siteNamePrefix} <span className="gradient-text">Driver Portal</span>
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
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-text-secondary hover:text-danger hover:bg-danger/10 px-3 py-1.5 rounded-xl border border-border/80 transition-colors duration-150"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          </div>
        </header>
        <main
          id="main-content"
          className="flex-1 min-w-0 pt-3.5 sm:pt-6 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] pl-[calc(0.875rem+env(safe-area-inset-left,0px))] pr-[calc(0.875rem+env(safe-area-inset-right,0px))] sm:pl-[calc(1.5rem+env(safe-area-inset-left,0px))] sm:pr-[calc(1.5rem+env(safe-area-inset-right,0px))]"
        >
          {isDriverPortal ? children : null}
        </main>
      </div>
    );
  }

  const isItemActive = (href: string) =>
    href === "/dashboard" || href === "/dashboard/bus"
      ? pathname === href
      : pathname === href || pathname.startsWith(href + "/");

  const visibleNavItems = navItems.filter((item) => {
    if (item.adminOnly && !isAdmin) return false;
    const isHiddenInNav = Boolean(ui.pageOverrides[item.href]?.isHiddenInNav);
    if (isHiddenInNav && !isAdmin) return false;
    if (item.feature && features[item.feature] === false && !isAdmin) return false;
    return true;
  });

  const groupedNavSections = NAV_GROUP_ORDER.map((group) => ({
    group,
    items: visibleNavItems.filter((item) => item.group === group),
  })).filter((section) => section.items.length > 0);

  const visibleMobileTabs = mobileQuickTabs.filter((tab) => {
    if (ui.pageOverrides[tab.href]?.isHiddenInNav && !isAdmin) return false;
    if (tab.feature && features[tab.feature] === false && !isAdmin) return false;
    return true;
  });

  const activeNavItem = navItems.find((item) => isItemActive(item.href));
  const isProfilePage = pathname === "/dashboard/profile";
  const profileLabel = ui.pageOverrides["/dashboard/profile"]?.customTitle?.trim() || "Profile";
  const ActiveWorkspaceIcon = isProfilePage
    ? User
    : activeNavItem?.icon ?? GraduationCap;
  const activeWorkspaceAccent = isProfilePage
    ? "from-amber-400 to-amber-500"
    : activeNavItem?.accent ?? "from-amber-400 to-amber-500";
  const activePageTitle = isProfilePage
    ? profileLabel
    : activeNavItem
      ? ui.pageOverrides[activeNavItem.href]?.customTitle?.trim() || activeNavItem.label
      : `${ui.brand.siteNamePrefix} ${ui.brand.siteNameAccent}`;
  const activeGroupLabel = isProfilePage
    ? "Account"
    : activeNavItem
      ? NAV_GROUP_LABELS[activeNavItem.group]
      : ui.brand.badgeText || "Workspace";

  const renderNavItem = (item: NavItem) => {
    const isActive = isItemActive(item.href);
    const resolvedLabel = ui.pageOverrides[item.href]?.customTitle?.trim() || item.label;
    const isHiddenInNav = Boolean(ui.pageOverrides[item.href]?.isHiddenInNav);
    const isFeaturePaused = Boolean(item.feature && features[item.feature] === false);
    const adminStatusHint = isFeaturePaused
      ? "Paused via feature flag (Admin bypass)"
      : isHiddenInNav
        ? "Hidden from students in nav"
        : undefined;
    const tooltipTitle = collapsed
      ? adminStatusHint && isAdmin
        ? `${resolvedLabel} (${adminStatusHint})`
        : resolvedLabel
      : isAdmin
        ? adminStatusHint
        : undefined;

    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={() => setSidebarOpen(false)}
        title={tooltipTitle}
        aria-current={isActive ? "page" : undefined}
        className={`relative flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-[13px] border transition-colors duration-150 group ${
          collapsed ? "lg:justify-center lg:px-0" : ""
        } ${
          isActive
            ? "bg-accent/12 border-accent/30 text-[var(--gradient-text-start)] dark:text-accent shadow-xs font-semibold"
            : "border-transparent font-medium text-text-secondary hover:bg-bg-card/80 hover:text-text-primary"
        }`}
      >
        {isActive && (
          <span
            aria-hidden="true"
            className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-4 rounded-r-full bg-accent"
          />
        )}
        <item.icon
          className={`w-[18px] h-[18px] flex-shrink-0 transition-colors duration-150 ${
            isActive
              ? "text-[var(--gradient-text-start)] dark:text-accent"
              : "text-text-muted group-hover:text-text-secondary"
          }`}
        />
        <span className={`truncate whitespace-nowrap ${collapsed ? "lg:hidden" : ""}`}>
          {resolvedLabel}
        </span>
        {isFeaturePaused && isAdmin ? (
          <span
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[10px] font-semibold flex-shrink-0 ml-auto ${
              collapsed ? "lg:hidden" : ""
            }`}
            aria-label="Paused for students"
          >
            <EyeOff className="w-3 h-3" />
            Paused
          </span>
        ) : (
          isHiddenInNav &&
          isAdmin && (
            <EyeOff
              className={`w-3.5 h-3.5 text-text-muted flex-shrink-0 ml-auto ${
                collapsed ? "lg:hidden" : ""
              }`}
              aria-label="Hidden in navigation for students"
            />
          )
        )}
      </Link>
    );
  };

  return (
    <div className="min-h-dvh flex max-w-full bg-bg-dark">
      <a
        href="#main-content"
        className="no-print sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[80] focus:px-4 focus:py-2 focus:rounded-xl focus:bg-amber-400 focus:text-slate-950 focus:text-xs focus:font-bold focus:shadow-lg"
      >
        Skip to main content
      </a>
      <AnimatePresence>
        {sidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setSidebarOpen(false)}
            className="no-print fixed inset-0 bg-black/60 backdrop-blur-[2px] z-[60] lg:hidden"
          />
        )}
      </AnimatePresence>

      <aside
        aria-hidden={isMobileViewport && !sidebarOpen ? true : undefined}
        className={`no-print fixed lg:sticky top-0 lg:top-[var(--site-banner-h,0px)] left-0 h-dvh lg:h-[calc(100dvh-var(--site-banner-h,0px))] z-[65] lg:z-30 flex flex-col bg-bg-sidebar border-r border-border/80 transition-[transform,visibility] duration-200 ease-[var(--ease-drawer)] lg:transition-none w-72 max-w-[85vw] pt-safe pb-safe pl-safe ${
          collapsed ? "lg:w-[72px]" : "lg:w-60 xl:w-64"
        } ${
          sidebarOpen
            ? "translate-x-0 visible"
            : "-translate-x-full invisible lg:translate-x-0 lg:visible"
        }`}
      >
        <div className="h-14 [@media(max-height:480px)]:h-12 flex items-center justify-between px-3.5 border-b border-border/80 flex-shrink-0">
          <Link
            href="/dashboard"
            onClick={() => setSidebarOpen(false)}
            className={`flex items-center gap-2.5 min-w-0 ${collapsed ? "lg:mx-auto" : ""}`}
          >
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-primary-light to-accent flex items-center justify-center flex-shrink-0 shadow-xs">
              <GraduationCap className="w-4.5 h-4.5 text-white" />
            </div>
            <div className={`min-w-0 ${collapsed ? "lg:hidden" : ""}`}>
              <span className="block text-sm font-bold tracking-tight text-text-primary leading-tight truncate whitespace-nowrap">
                {ui.brand.siteNamePrefix}{" "}
                <span className="gradient-text">{ui.brand.siteNameAccent}</span>
              </span>
              {ui.brand.badgeText && (
                <span className="block text-[10px] font-medium text-text-muted leading-none mt-0.5 truncate">
                  {ui.brand.badgeText}
                </span>
              )}
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
            className="lg:hidden p-2 -mr-1 rounded-xl text-text-muted hover:text-text-primary hover:bg-bg-card/80 transition-colors duration-150"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav
          aria-label="Dashboard navigation"
          className="flex-1 overflow-y-auto overscroll-contain py-2.5 px-2"
        >
          {ui.dashboardHome.groupedSidebar ? (
            <div className="space-y-3">
              {groupedNavSections.map((section, idx) => (
                <div key={section.group}>
                  {idx > 0 && collapsed && (
                    <div
                      aria-hidden="true"
                      className="hidden lg:block my-2 mx-2 border-t border-border/70"
                    />
                  )}
                  <div
                    className={`px-2.5 pb-1.5 pt-0.5 text-[10px] font-bold uppercase tracking-wider text-text-muted ${
                      collapsed ? "lg:hidden" : ""
                    }`}
                  >
                    {section.group}
                  </div>
                  <div className="space-y-0.5">{section.items.map(renderNavItem)}</div>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-0.5">{visibleNavItems.map(renderNavItem)}</div>
          )}
        </nav>

        <div className="border-t border-border/80 p-2 space-y-1 flex-shrink-0 bg-bg-sidebar/80">
          <Link
            href="/dashboard/profile"
            onClick={() => setSidebarOpen(false)}
            title={collapsed ? profileLabel : undefined}
            aria-current={isProfilePage ? "page" : undefined}
            className={`relative flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-[13px] border transition-colors duration-150 ${
              collapsed ? "lg:justify-center lg:px-0" : ""
            } ${
              isProfilePage
                ? "bg-accent/12 border-accent/30 text-[var(--gradient-text-start)] dark:text-accent shadow-xs font-semibold"
                : "border-transparent font-medium text-text-secondary hover:bg-bg-card/80 hover:text-text-primary"
            }`}
          >
            {isProfilePage && (
              <span
                aria-hidden="true"
                className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-4 rounded-r-full bg-accent"
              />
            )}
            <User
              className={`w-[18px] h-[18px] flex-shrink-0 ${
                isProfilePage ? "text-[var(--gradient-text-start)] dark:text-accent" : "text-text-muted"
              }`}
            />
            <span className={collapsed ? "lg:hidden" : ""}>{profileLabel}</span>
          </Link>
          <button
            type="button"
            onClick={async () => {
              setSidebarOpen(false);
              clearDriverSessionStorage();
              await signOut({ redirect: false });
              router.replace("/login");
              router.refresh();
            }}
            title={collapsed ? "Sign Out" : undefined}
            className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-[13px] font-medium border border-transparent text-text-secondary hover:bg-danger/10 hover:text-danger transition-colors duration-150 ${
              collapsed ? "lg:justify-center lg:px-0" : ""
            }`}
          >
            <LogOut className="w-[18px] h-[18px] text-text-muted flex-shrink-0" />
            <span className={collapsed ? "lg:hidden" : ""}>Sign Out</span>
          </button>

          <button
            type="button"
            onClick={() => setCollapsed(!collapsed)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="hidden lg:flex w-full items-center justify-center gap-2 px-2.5 py-1.5 rounded-xl text-text-muted hover:text-text-primary hover:bg-bg-card/80 transition-colors duration-150"
          >
            <ChevronLeft
              className={`w-4 h-4 transition-transform duration-200 ${
                collapsed ? "rotate-180" : ""
              }`}
            />
            {!collapsed && <span className="text-xs font-medium">Collapse</span>}
          </button>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col min-h-dvh print:block print:min-h-0">
        <header className="no-print pt-safe px-safe border-b border-border/80 bg-bg-dark/88 backdrop-blur-md sticky top-[var(--site-banner-h,0px)] z-30">
          <div className="h-14 [@media(max-height:480px)]:h-12 flex items-center justify-between gap-2 px-2.5 sm:px-4 lg:px-6">
            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden text-text-muted hover:text-text-primary p-2 -ml-1 rounded-xl hover:bg-bg-card/80 transition-colors duration-150 flex-shrink-0 min-w-10 min-h-10 inline-flex items-center justify-center"
              >
                <Menu className="w-5 h-5" />
              </button>

              {/* Mobile Active Title */}
              <span className="lg:hidden text-sm font-bold tracking-tight text-text-primary truncate">
                {activePageTitle}
              </span>

              {/* Desktop Active Workspace Indicator */}
              <div className="hidden lg:flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-8 h-8 rounded-xl bg-gradient-to-br ${activeWorkspaceAccent} text-slate-950 flex items-center justify-center flex-shrink-0 shadow-xs`}
                >
                  <ActiveWorkspaceIcon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold tracking-tight text-text-primary leading-tight truncate">
                    {activePageTitle}
                  </p>
                  <p className="text-[11px] text-text-muted leading-tight truncate">
                    {activeGroupLabel}
                    {ui.brand.badgeText ? ` · ${ui.brand.badgeText}` : ""}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
              {ui.theme.showQuickJump && (
                <button
                  type="button"
                  onClick={openCommandPalette}
                  aria-label="Quick search tools and pages"
                  className="inline-flex items-center justify-center gap-2 min-h-10 min-w-10 sm:min-w-0 p-2 sm:px-3 sm:py-1.5 rounded-xl border border-border/80 bg-bg-card/80 text-xs text-text-muted hover:text-text-primary hover:border-border-hover transition-colors duration-150"
                >
                  <Search className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                  <span className="hidden sm:inline font-medium">Quick Jump</span>
                  <kbd className="hidden md:inline-block px-1.5 py-0.5 text-[10px] rounded-md bg-bg-input border border-border/80 font-mono text-text-secondary">
                    Ctrl K
                  </kbd>
                </button>
              )}

              <ThemeToggle />

              <Link
                href="/dashboard/assignments"
                aria-label="Assignments and deadlines"
                title={
                  pendingTasks > 0
                    ? `${pendingTasks} pending assignment${pendingTasks === 1 ? "" : "s"}`
                    : "No pending assignments"
                }
                className="relative p-2 rounded-xl border border-transparent text-text-muted hover:text-text-primary hover:bg-bg-card/80 hover:border-border/80 transition-colors duration-150 min-w-10 min-h-10 inline-flex items-center justify-center"
              >
                <Bell className="w-[18px] h-[18px]" />
                {pendingTasks > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-accent text-white dark:text-slate-950 text-[10px] font-bold font-mono tabular-nums flex items-center justify-center shadow-xs">
                    {pendingTasks > 9 ? "9+" : pendingTasks}
                  </span>
                )}
              </Link>

              <Link
                href="/dashboard/profile"
                aria-label="User profile"
                className="inline-flex items-center justify-center min-w-10 min-h-10 rounded-full focus-visible:outline-accent"
              >
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary-light to-accent flex items-center justify-center text-white text-xs font-bold ring-1 ring-border/80 hover:ring-accent/60 transition-colors duration-150 overflow-hidden">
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
          id="main-content"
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
            className="no-print lg:hidden fixed bottom-0 inset-x-0 z-30 bg-bg-sidebar/95 backdrop-blur-md border-t border-border/80 pb-safe px-safe"
          >
            <div className="max-w-lg mx-auto flex items-stretch h-16 [@media(max-height:480px)]:h-12 px-1">
              {visibleMobileTabs.map((tab) => {
                const isActive =
                  tab.href === "/dashboard"
                    ? pathname === "/dashboard"
                    : pathname === tab.href || pathname.startsWith(tab.href + "/");
                const tabAriaLabel =
                  ui.pageOverrides[tab.href]?.customTitle?.trim() || tab.label;
                return (
                  <Link
                    key={tab.href}
                    href={tab.href}
                    aria-label={tabAriaLabel}
                    aria-current={isActive ? "page" : undefined}
                    className={`relative flex-1 min-w-0 flex flex-col items-center justify-center gap-1 rounded-xl transition-colors duration-150 ${
                      isActive
                        ? "text-[var(--gradient-text-start)] dark:text-accent font-semibold"
                        : "text-text-muted hover:text-text-secondary"
                    }`}
                  >
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute top-0 left-1/2 -translate-x-1/2 w-7 h-0.5 rounded-b-full bg-accent"
                      />
                    )}
                    <tab.icon className="w-5 h-5 flex-shrink-0" />
                    <span className="text-[10px] font-medium leading-none whitespace-nowrap truncate max-w-full [@media(max-height:480px)]:hidden">
                      {tab.label}
                    </span>
                  </Link>
                );
              })}
              <button
                type="button"
                aria-label="Open full navigation menu"
                onClick={() => setSidebarOpen(true)}
                className={`relative flex-1 min-w-0 flex flex-col items-center justify-center gap-1 rounded-xl transition-colors duration-150 ${
                  sidebarOpen
                    ? "text-[var(--gradient-text-start)] dark:text-accent font-semibold"
                    : "text-text-muted hover:text-text-secondary"
                }`}
              >
                {sidebarOpen && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 left-1/2 -translate-x-1/2 w-7 h-0.5 rounded-b-full bg-accent"
                  />
                )}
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
