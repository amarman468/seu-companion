"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { isDriverPortalPath } from "@/lib/role-access";
import { COMMAND_PALETTE_OPEN_EVENT } from "@/lib/command-palette-trigger";
import { acquireBodyScrollLock } from "@/lib/scroll-lock";
import { useSiteFeatures, useUiConfig } from "@/components/studio/StudioContext";
import type { FeatureFlagKey } from "@/lib/site-config-types";
import {
  Search,
  Calculator,
  CalendarClock,
  Clock,
  Bot,
  MessageSquare,
  BookOpen,
  Calendar,
  Bus,
  ClipboardList,
  Star,
  Percent,
  Wallet,
  FileSpreadsheet,
  Target,
  Library,
  GraduationCap,
  CalendarCheck,
  Compass,
  Droplets,
  Trophy,
  FileUser,
  Sparkles,
  X,
  CornerDownLeft,
  LayoutDashboard,
  User,
  Info,
  Wrench,
  Code2,
  Rocket,
  FolderArchive,
  MessageSquareHeart,
  ShoppingBag,
  Home,
  Crown,
  ShieldAlert,
  Navigation,
  RefreshCw,
} from "lucide-react";

interface CommandItem {
  id: string;
  label: string;
  description: string;
  href: string;
  category: "Academic Tools" | "Study & AI" | "Campus & Community" | "Dashboard" | "Admin";
  keywords: string[];
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
  feature?: FeatureFlagKey;
}

const COMMAND_ITEMS: CommandItem[] = [
  // Public Academic Tools
  {
    id: "tool-hub-all",
    label: "All Free SEU Student Tools",
    description: "Browse every zero-login calculator, PDF maker, CodeShare & campus utility",
    href: "/tools",
    category: "Academic Tools",
    keywords: ["tools", "all", "hub", "toolkit", "calculators"],
    icon: Wrench,
  },
  {
    id: "tool-bus",
    label: "SEU Bus Routes & Interactive Map (Public)",
    description: "8 Dhaka shuttle corridors, stop pickup times & Locate Me map",
    href: "/tools/bus",
    category: "Campus & Community",
    keywords: ["bus", "shuttle", "route", "map", "bosila", "nilkhet", "uttara", "mirpur", "pickup"],
    icon: Bus,
  },
  {
    id: "tool-attendance",
    label: "Attendance Calculator",
    description: "Check 75% eligibility, safe skips, and classes needed",
    href: "/tools/attendance",
    category: "Academic Tools",
    keywords: ["attendance", "75%", "skip", "miss", "classes"],
    icon: Percent,
  },
  {
    id: "tool-tuition",
    label: "Tuition & Waiver Calculator",
    description: "SEU fee estimator with waivers & 40/30/30 installments",
    href: "/tools/tuition",
    category: "Academic Tools",
    keywords: ["tuition", "fee", "waiver", "installment", "credit", "payment"],
    icon: Wallet,
  },
  {
    id: "tool-coverpage",
    label: "Assignment Cover Page Generator",
    description: "4 SEU cover page styles with live SEU faculty autofill & direct PDF export",
    href: "/tools/cover-page",
    category: "Academic Tools",
    keywords: ["cover", "page", "assignment", "lab", "report", "pdf"],
    icon: FileSpreadsheet,
  },
  {
    id: "tool-marks",
    label: "Marks & Final Target Tracker",
    description: "Calculate exact final marks needed to keep your target grade",
    href: "/tools/marks",
    category: "Academic Tools",
    keywords: ["marks", "assessment", "midterm", "ct", "final", "target", "grade"],
    icon: Target,
  },
  {
    id: "tool-cgpa",
    label: "Quick CGPA Calculator",
    description: "Instant SEU UGC 4.00 CGPA calculator — no sign-in needed",
    href: "/tools/cgpa",
    category: "Academic Tools",
    keywords: ["cgpa", "gpa", "grade", "ugc", "calculator"],
    icon: Calculator,
  },
  {
    id: "tool-catalog",
    label: "All-Department Course Catalog",
    description: "Browse 1,000+ courses across all 20 SEU programs with syllabus topics & faculty",
    href: "/tools/course-catalog",
    category: "Academic Tools",
    keywords: [
      "course",
      "catalog",
      "syllabus",
      "topics",
      "prerequisites",
      "electives",
      "cse",
      "swe",
      "eee",
      "bba",
      "mba",
      "pharmacy",
      "law",
      "textile",
      "architecture",
      "english",
      "economics",
      "bangla",
      "faculty",
    ],
    icon: Library,
  },
  {
    id: "tool-curriculum",
    label: "All-Department Semester Curriculum",
    description: "Semester-wise roadmap across all 20 SEU programs with progress & faculty tagging",
    href: "/tools/curriculum",
    category: "Academic Tools",
    keywords: [
      "curriculum",
      "roadmap",
      "semester",
      "cse",
      "swe",
      "eee",
      "bba",
      "mba",
      "pharmacy",
      "law",
      "textile",
      "architecture",
      "credits",
      "degree",
      "faculty",
    ],
    icon: GraduationCap,
  },
  // Campus & Community
  {
    id: "tool-hub",
    label: "SEU Quick Hub & Campus Guide",
    description: "Notices, academic calendar, portals, contacts, campus rooms, clubs, FAQ & prayer times",
    href: "/tools/seu-hub",
    category: "Campus & Community",
    keywords: [
      "calendar",
      "contacts",
      "portals",
      "ums",
      "library",
      "campus",
      "tejgaon",
      "phone",
      "guide",
      "floor",
      "room",
      "clubs",
      "faq",
      "prayer",
      "namaz",
    ],
    icon: Compass,
  },
  {
    id: "tool-blood",
    label: "SEU Blood Donor Directory",
    description: "Find verified SEU blood donors by blood group",
    href: "/tools/blood-donors",
    category: "Campus & Community",
    keywords: ["blood", "donor", "emergency", "a+", "o+", "b+"],
    icon: Droplets,
    feature: "bloodDonors",
  },
  {
    id: "tool-cp",
    label: "SEU Codeforces CP Leaderboard",
    description: "Live Codeforces ratings, avatars & 90-day activity for SEU coders",
    href: "/tools/cp-leaderboard",
    category: "Campus & Community",
    keywords: ["cp", "codeforces", "competitive", "programming", "leaderboard", "rank"],
    icon: Trophy,
    feature: "cpLeaderboard",
  },
  {
    id: "tool-codeshare",
    label: "CodeShare — Instant Lab Code Sharing",
    description: "Share C, C++, Python, Java & SQL snippets with auto-expiring short links",
    href: "/tools/codeshare",
    category: "Academic Tools",
    keywords: ["code", "codeshare", "snippet", "paste", "lab", "cpp", "python", "java"],
    icon: Code2,
    feature: "codeShare",
  },
  {
    id: "tool-hackathons",
    label: "Bangladesh Hackathon & Contest Tracker",
    description: "Upcoming & past BD university hackathons, ICPC, NCPC & AI datathons",
    href: "/tools/hackathons",
    category: "Academic Tools",
    keywords: ["hackathon", "contest", "icpc", "ncpc", "datathon", "bangladesh", "tech fest"],
    icon: Rocket,
  },
  // Study & AI + Dashboard
  {
    id: "dash-home",
    label: "Student Dashboard Home",
    description: "Overview of today's classes, CGPA, deadlines & campus alerts",
    href: "/dashboard",
    category: "Dashboard",
    keywords: ["dashboard", "home", "overview", "student"],
    icon: LayoutDashboard,
  },
  {
    id: "dash-ums-sync",
    label: "UMS 1-Click Sync (Zero Password)",
    description: "Sync your SEU profile, routine, CGPA transcript, exams & tuition ledger from UMS",
    href: "/dashboard/ums-sync",
    category: "Dashboard",
    keywords: ["ums", "sync", "import", "extension", "transcript", "ledger", "tuition", "routine"],
    icon: RefreshCw,
    feature: "umsSync",
  },
  {
    id: "dash-profile",
    label: "My Profile & Avatar",
    description: "Manage your SEU profile, student ID, department & avatar",
    href: "/dashboard/profile",
    category: "Dashboard",
    keywords: ["profile", "account", "avatar", "settings"],
    icon: User,
  },
  {
    id: "page-activate",
    label: "Activate / Renew Student Pass",
    description: "Unlock or extend your Cloud Student Pass via bKash, Nagad, or Access Code",
    href: "/activate",
    category: "Dashboard",
    keywords: ["activate", "pass", "membership", "renew", "bkash", "nagad", "voucher", "code"],
    icon: Crown,
  },
  {
    id: "page-about",
    label: "About SEU Companion",
    description: "Mission, free public tools, Student Pass & campus credits",
    href: "/about",
    category: "Campus & Community",
    keywords: ["about", "mission", "privacy", "terms", "pass"],
    icon: Info,
  },
  {
    id: "dash-qbank",
    label: "SEU Past Question Bank",
    description: "Course folders with multi-image & PDF mid/final question papers",
    href: "/dashboard/question-bank",
    category: "Study & AI",
    keywords: ["question", "bank", "past", "paper", "midterm", "final", "quiz", "pdf", "exam"],
    icon: FolderArchive,
    feature: "questionBank",
  },
  {
    id: "dash-chat",
    label: "UniChat — Live SEU Campus Lounge",
    description: "Live topic rooms (#general, #academics, #exams, #tech, #business)",
    href: "/dashboard/chat",
    category: "Campus & Community",
    keywords: ["chat", "unichat", "lounge", "live", "talk", "students", "room"],
    icon: MessageSquareHeart,
    feature: "uniChat",
  },
  {
    id: "dash-mart",
    label: "SEU Campus Mart & Student Shops",
    description: "Buy & sell textbooks, lab gear, hostel essentials & student shops",
    href: "/dashboard/mart",
    category: "Campus & Community",
    keywords: ["mart", "marketplace", "buy", "sell", "shop", "books", "calculator", "store"],
    icon: ShoppingBag,
    feature: "campusMart",
  },
  {
    id: "dash-to-let",
    label: "SEU Campus To-Let & Roommate Finder",
    description: "Verified student seats, single rooms, sublets, flats & roommates near Tejgaon",
    href: "/dashboard/to-let",
    category: "Campus & Community",
    keywords: [
      "to-let",
      "tolet",
      "rent",
      "mess",
      "seat",
      "room",
      "sublet",
      "flat",
      "hostel",
      "roommate",
      "tejgaon",
      "housing",
    ],
    icon: Home,
    feature: "toLet",
  },
  {
    id: "dash-ai",
    label: "AI Study Studio & Smart Quizzes",
    description: "Gemini AI chat with SEU rules + interactive MCQ quiz generator",
    href: "/dashboard/ai",
    category: "Study & AI",
    keywords: ["ai", "gemini", "quiz", "mcq", "study", "rules", "chat"],
    icon: Sparkles,
    feature: "aiChat",
  },
  {
    id: "dash-advising",
    label: "Advising Routine Planner & Clash Solver",
    description: "Multi-screenshot UMS OCR, clash solver, ranking & export",
    href: "/dashboard/advising",
    category: "Dashboard",
    keywords: ["advising", "clash", "solver", "routine", "ocr", "ums"],
    icon: CalendarClock,
  },
  {
    id: "dash-exams",
    label: "Cloud Exam Routine & AI Screenshot Parser",
    description: "Multi-screenshot exam OCR, clash detection, .ics, PNG & PDF export",
    href: "/dashboard/exams",
    category: "Dashboard",
    keywords: ["exam", "routine", "schedule", "ocr", "screenshot", "room", "final", "midterm"],
    icon: CalendarCheck,
  },
  {
    id: "dash-resume",
    label: "Cloud ATS Resume Studio (3 PDF Templates)",
    description: "Cloud-synced A4 resume with SEU CGPA autofill, AI polish & vector PDF",
    href: "/dashboard/resume",
    category: "Dashboard",
    keywords: ["resume", "cv", "pdf", "ats", "ai", "job", "internship", "career"],
    icon: FileUser,
  },
  {
    id: "dash-routine",
    label: "Class Routine & Smart Alarms",
    description: "Weekly class timetable with browser alarms",
    href: "/dashboard/routine",
    category: "Dashboard",
    keywords: ["class", "routine", "alarm", "timetable"],
    icon: Clock,
  },
  {
    id: "dash-cgpa",
    label: "Cloud CGPA Tracker (UMS OCR)",
    description: "Synced multi-semester CGPA history with What-If mode",
    href: "/dashboard/cgpa",
    category: "Dashboard",
    keywords: ["cgpa", "transcript", "ocr", "what-if", "cloud"],
    icon: Calculator,
  },
  {
    id: "dash-bus",
    label: "Live GPS Bus Tracker",
    description: "Real-time SEU shuttle map, schedules & crowdsourced updates",
    href: "/dashboard/bus",
    category: "Campus & Community",
    keywords: ["bus", "gps", "shuttle", "route", "map", "transport"],
    icon: Bus,
    feature: "busLiveTracking",
  },
  {
    id: "dash-faculty",
    label: "Faculty Directory & Reviews",
    description: "Browse live SEU faculty profiles, rooms & anonymous student ratings",
    href: "/dashboard/faculty",
    category: "Campus & Community",
    keywords: ["faculty", "teacher", "review", "rating", "directory"],
    icon: Star,
  },
  {
    id: "dash-forum",
    label: "Community Forum",
    description: "Department discussions, Q&A, and peer help",
    href: "/dashboard/forum",
    category: "Campus & Community",
    keywords: ["forum", "discussion", "community", "post"],
    icon: MessageSquare,
    feature: "forum",
  },
  {
    id: "dash-resources",
    label: "Study Resources",
    description: "Shared lecture notes, slides, and past papers",
    href: "/dashboard/resources",
    category: "Study & AI",
    keywords: ["resources", "notes", "slides", "pdf", "past papers"],
    icon: BookOpen,
    feature: "resources",
  },
  {
    id: "dash-assignments",
    label: "Assignments & Deadlines",
    description: "Track upcoming coursework and TODO items",
    href: "/dashboard/assignments",
    category: "Dashboard",
    keywords: ["assignments", "tasks", "deadlines", "todo"],
    icon: ClipboardList,
  },
  {
    id: "dash-events",
    label: "Campus Events & Announcements",
    description: "Official notices, campus events, and urgent alerts",
    href: "/dashboard/events",
    category: "Campus & Community",
    keywords: ["events", "announcements", "notices", "urgent"],
    icon: Calendar,
  },
  {
    id: "dash-admin",
    label: "Admin Control Panel",
    description: "Manage users, payments, feature flags, Studio theme & campus CMS",
    href: "/dashboard/admin",
    category: "Admin",
    keywords: ["admin", "panel", "control", "cms", "settings", "payments", "users", "studio"],
    icon: ShieldAlert,
    adminOnly: true,
  },
  {
    id: "dash-driver",
    label: "Bus Driver GPS Portal",
    description: "Broadcast live shuttle coordinates and manage driver sessions",
    href: "/dashboard/bus/driver",
    category: "Admin",
    keywords: ["driver", "gps", "bus", "portal", "broadcast", "shuttle"],
    icon: Navigation,
    adminOnly: true,
  },
];

export function CommandPalette({ initialOpen = false }: { initialOpen?: boolean }) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const shouldRestoreFocusRef = useRef(true);
  const router = useRouter();
  const pathname = usePathname();
  const { data: session } = useSession();
  const ui = useUiConfig();
  const features = useSiteFeatures();

  const userRole = (session?.user as { role?: string } | undefined)?.role;
  const isAdmin = userRole === "ADMIN";
  const isDisabled =
    !ui.theme.showQuickJump || userRole === "DRIVER" || isDriverPortalPath(pathname);
  const [open, setOpen] = useState(() => initialOpen && !isDisabled);

  useEffect(() => {
    if (isDisabled) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setOpen(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    const onCustomOpen = () => setOpen(true);

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener(COMMAND_PALETTE_OPEN_EVENT, onCustomOpen);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener(COMMAND_PALETTE_OPEN_EVENT, onCustomOpen);
    };
  }, [isDisabled]);

  useEffect(() => {
    if (!open || isDisabled) return;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    shouldRestoreFocusRef.current = true;
    const releaseLock = acquireBodyScrollLock();
    const onDialogKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        return;
      }
      if (e.key === "Tab") {
        const container = dialogRef.current;
        if (!container) return;
        const focusables = Array.from(
          container.querySelectorAll<HTMLElement>(
            'input:not([disabled]), button:not([disabled]):not([tabindex="-1"]), a[href], [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null);
        if (focusables.length === 0) {
          e.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;
        if (e.shiftKey) {
          if (!active || active === first || !container.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else if (!active || active === last || !container.contains(active)) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    // Capture phase ensures Escape closes the palette first without dismissing an underlying modal
    // and keeps Tab focus trapped within the dialog.
    window.addEventListener("keydown", onDialogKeyDown, { capture: true });
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setQuery("");
    setActiveIndex(0);
    const t = window.setTimeout(() => inputRef.current?.focus(), 10);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onDialogKeyDown, { capture: true });
      releaseLock();
      if (shouldRestoreFocusRef.current) {
        const restoreTarget = previousFocusRef.current;
        if (restoreTarget && restoreTarget.isConnected) {
          window.requestAnimationFrame(() => {
            if (restoreTarget.isConnected) {
              restoreTarget.focus();
            }
          });
        }
      }
    };
  }, [open, isDisabled]);

  const visibleItems = useMemo(() => {
    const hiddenToolSlugs = new Set(ui.modules.toolsHub.hiddenToolSlugs ?? []);
    const baseVisible = COMMAND_ITEMS.filter((item) => {
      if (item.adminOnly && !isAdmin) return false;
      if (!isAdmin) {
        if (item.feature && features[item.feature] === false) {
          return false;
        }
        if (ui.pageOverrides[item.href]?.isHiddenInNav) {
          return false;
        }
        if (item.href.startsWith("/tools/")) {
          const slug = item.href.slice("/tools/".length);
          if (hiddenToolSlugs.has(slug)) {
            return false;
          }
        }
      }
      return true;
    });

    const visibleToolCount = baseVisible.filter((item) => item.href.startsWith("/tools/")).length;

    return baseVisible.map((item) => {
      const override = ui.pageOverrides[item.href];
      const dynamicLabel =
        item.id === "tool-hub-all"
          ? `All ${visibleToolCount} Free ${ui.brand.siteNamePrefix} Student Tools`
          : item.label;
      const dynamicDescription =
        item.id === "page-about"
          ? `Mission, ${visibleToolCount} free public tools, Student Pass & campus credits`
          : item.description;
      return {
        ...item,
        resolvedLabel: override?.customTitle?.trim() || dynamicLabel,
        resolvedDescription: override?.customSubtitle?.trim() || dynamicDescription,
      };
    });
  }, [
    isAdmin,
    features,
    ui.pageOverrides,
    ui.modules.toolsHub.hiddenToolSlugs,
    ui.brand.siteNamePrefix,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return visibleItems;
    return visibleItems.filter(
      (item) =>
        item.resolvedLabel.toLowerCase().includes(q) ||
        item.label.toLowerCase().includes(q) ||
        item.resolvedDescription.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.keywords.some((kw) => kw.includes(q))
    );
  }, [query, visibleItems]);

  const safeIndex = Math.min(activeIndex, Math.max(0, filtered.length - 1));

  useEffect(() => {
    if (!open || isDisabled) return;
    const activeEl = listRef.current?.querySelector<HTMLElement>('[data-active="true"]');
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [safeIndex, open, isDisabled]);

  const handleSelect = (href: string) => {
    shouldRestoreFocusRef.current = false;
    setOpen(false);
    router.push(href);
  };

  if (!open || isDisabled) return null;

  const listboxId = "command-palette-listbox";
  const activeOptionId = filtered[safeIndex]
    ? `command-palette-option-${filtered[safeIndex].id}`
    : undefined;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center pt-[calc(0.75rem+env(safe-area-inset-top,0px))] sm:pt-[10dvh] pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] px-3 sm:px-4 bg-black/65 backdrop-blur-sm"
      onClick={() => setOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-label="Quick command search"
    >
      <div
        ref={dialogRef}
        className="modal-surface w-full max-w-xl max-h-[calc(100dvh-1.5rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] sm:max-h-[80dvh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Header */}
        <div className="flex-shrink-0 flex items-center gap-2.5 sm:gap-3 px-3.5 sm:px-4 py-2.5 sm:py-3 border-b border-border/80 bg-bg-sidebar/75">
          <div className="w-8 h-8 rounded-xl studio-badge-accent flex items-center justify-center flex-shrink-0 shadow-xs">
            <Search className="w-4 h-4" />
          </div>
          <input
            ref={inputRef}
            type="search"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={true}
            aria-controls={listboxId}
            aria-activedescendant={activeOptionId}
            enterKeyHint="search"
            autoCapitalize="none"
            autoCorrect="off"
            aria-label="Search SEU tools, calculators, curriculum, and dashboard pages"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActiveIndex((prev) => (prev + 1) % Math.max(1, filtered.length));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIndex(
                  (prev) => (prev - 1 + Math.max(1, filtered.length)) % Math.max(1, filtered.length)
                );
              } else if (e.key === "Enter" && filtered[safeIndex]) {
                e.preventDefault();
                handleSelect(filtered[safeIndex].href);
              }
            }}
            placeholder="Search SEU tools, calculators, curriculum, AI quizzes..."
            className="flex-1 min-w-0 bg-transparent text-base sm:text-sm text-text-primary placeholder:text-text-muted focus:outline-none"
          />
          <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-md border border-border/80 bg-bg-card text-[10px] font-mono font-semibold text-text-muted flex-shrink-0">
            ESC
          </kbd>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close search"
            className="inline-flex items-center justify-center min-w-9 min-h-9 p-2 -mr-1 rounded-xl text-text-muted hover:text-text-primary hover:bg-bg-card transition-colors duration-150 flex-shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results Feed */}
        <div
          id={listboxId}
          ref={listRef}
          role="listbox"
          aria-label="Quick navigation destinations"
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-2 space-y-1"
        >
          {filtered.length === 0 ? (
            <div className="py-12 px-4 text-center space-y-1.5">
              <p className="text-sm font-semibold text-text-primary">
                No matching destinations
              </p>
              <p className="text-xs text-text-muted">
                Nothing matched &ldquo;{query}&rdquo;. Try searching CGPA, advising, bus, or quiz.
              </p>
            </div>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const isSelected = idx === safeIndex;
              return (
                <button
                  key={item.id}
                  id={`command-palette-option-${item.id}`}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  tabIndex={-1}
                  data-active={isSelected ? "true" : undefined}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => handleSelect(item.href)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left border transition-colors duration-100 ${
                    isSelected
                      ? "bg-accent/12 text-text-primary border-accent/35"
                      : "text-text-secondary hover:bg-bg-sidebar/60 border-transparent"
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 border ${
                      isSelected
                        ? "studio-badge-accent border-accent/40 shadow-xs"
                        : "bg-bg-sidebar/70 text-text-muted border-border/70"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-text-primary truncate">
                        {item.resolvedLabel}
                      </span>
                      <span className="hidden sm:inline-flex items-center text-[10px] font-semibold px-2 py-0.5 rounded-full bg-bg-sidebar border border-border/80 text-text-muted flex-shrink-0">
                        {item.category}
                      </span>
                    </div>
                    <p className="text-xs text-text-muted truncate mt-0.5">
                      {item.resolvedDescription}
                    </p>
                  </div>
                  {isSelected && (
                    <kbd className="hidden sm:inline-flex items-center justify-center px-1.5 py-1 rounded-md bg-bg-card border border-border/80 text-accent flex-shrink-0">
                      <CornerDownLeft className="w-3 h-3" />
                    </kbd>
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Footer Hints */}
        <div className="hidden sm:flex flex-shrink-0 px-4 py-2.5 border-t border-border/80 bg-bg-sidebar/75 items-center justify-between text-[11px] text-text-muted">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded-md border border-border/80 bg-bg-card font-mono text-[10px] text-text-secondary">
                ↑↓
              </kbd>
              Navigate
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded-md border border-border/80 bg-bg-card font-mono text-[10px] text-text-secondary">
                ↵
              </kbd>
              Open
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded-md border border-border/80 bg-bg-card font-mono text-[10px] text-text-secondary">
                Esc
              </kbd>
              Close
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="font-mono tabular-nums text-[10px] text-text-muted">
              {filtered.length} {filtered.length === 1 ? "result" : "results"}
            </span>
            <span className="inline-flex items-center gap-1 font-semibold text-text-secondary">
              <Bot className="w-3.5 h-3.5 text-accent" />
              {ui.brand.siteNamePrefix} {ui.brand.siteNameAccent}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
