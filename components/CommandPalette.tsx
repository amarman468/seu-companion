"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { isDriverPortalPath } from "@/lib/role-access";
import {
  COMMAND_PALETTE_OPEN_EVENT,
  openCommandPalette,
} from "@/lib/command-palette-trigger";
import { acquireBodyScrollLock } from "@/lib/scroll-lock";
export { openCommandPalette };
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
  Building2,
  FolderArchive,
  MessageSquareHeart,
  ShoppingBag,
} from "lucide-react";

interface CommandItem {
  id: string;
  label: string;
  description: string;
  href: string;
  category: "Academic Tools" | "Study & AI" | "Campus & Community" | "Dashboard";
  keywords: string[];
  icon: React.ComponentType<{ className?: string }>;
}

const COMMAND_ITEMS: CommandItem[] = [
  // Public Academic Tools
  {
    id: "tool-hub-all",
    label: "All 14 Free SEU Student Tools",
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
    label: "SEU Quick Hub & Academic Calendar",
    description: "Academic calendar, UMS/Library portals, contacts & campus info",
    href: "/tools/seu-hub",
    category: "Campus & Community",
    keywords: ["calendar", "contacts", "portals", "ums", "library", "campus", "tejgaon", "phone"],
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
  },
  {
    id: "tool-cp",
    label: "SEU Codeforces CP Leaderboard",
    description: "Live Codeforces ratings, avatars & 90-day activity for SEU coders",
    href: "/tools/cp-leaderboard",
    category: "Campus & Community",
    keywords: ["cp", "codeforces", "competitive", "programming", "leaderboard", "rank"],
    icon: Trophy,
  },
  {
    id: "tool-codeshare",
    label: "CodeShare — Instant Lab Code Sharing",
    description: "Share C, C++, Python, Java & SQL snippets with auto-expiring short links",
    href: "/tools/codeshare",
    category: "Academic Tools",
    keywords: ["code", "codeshare", "snippet", "paste", "lab", "cpp", "python", "java"],
    icon: Code2,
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
  {
    id: "tool-campus-guide",
    label: "SEU Campus Guide, Clubs & Prayer Times",
    description: "Tejgaon floor finder, SEU contacts, policy FAQ, student clubs & Dhaka prayer times",
    href: "/tools/campus-guide",
    category: "Campus & Community",
    keywords: ["campus", "guide", "floor", "room", "clubs", "faq", "prayer", "namaz", "tejgaon"],
    icon: Building2,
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
    id: "dash-profile",
    label: "My Profile & Avatar",
    description: "Manage your SEU profile, student ID, department & avatar",
    href: "/dashboard/profile",
    category: "Dashboard",
    keywords: ["profile", "account", "avatar", "settings"],
    icon: User,
  },
  {
    id: "page-about",
    label: "About SEU Companion",
    description: "Mission, 14 free public tools, Student Pass & campus credits",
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
  },
  {
    id: "dash-chat",
    label: "UniChat — Live SEU Campus Lounge",
    description: "Live topic rooms (#general, #academics, #exams, #tech, #business)",
    href: "/dashboard/chat",
    category: "Campus & Community",
    keywords: ["chat", "unichat", "lounge", "live", "talk", "students", "room"],
    icon: MessageSquareHeart,
  },
  {
    id: "dash-mart",
    label: "SEU Campus Mart & Student Shops",
    description: "Buy & sell textbooks, lab gear, hostel essentials & student shops",
    href: "/dashboard/mart",
    category: "Campus & Community",
    keywords: ["mart", "marketplace", "buy", "sell", "shop", "books", "calculator", "store"],
    icon: ShoppingBag,
  },
  {
    id: "dash-ai",
    label: "AI Study Studio & Smart Quizzes",
    description: "Gemini AI chat with SEU rules + interactive MCQ quiz generator",
    href: "/dashboard/ai",
    category: "Study & AI",
    keywords: ["ai", "gemini", "quiz", "mcq", "study", "rules", "chat"],
    icon: Sparkles,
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
  },
  {
    id: "dash-resources",
    label: "Study Resources",
    description: "Shared lecture notes, slides, and past papers",
    href: "/dashboard/resources",
    category: "Study & AI",
    keywords: ["resources", "notes", "slides", "pdf", "past papers"],
    icon: BookOpen,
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
];

export function CommandPalette({ initialOpen = false }: { initialOpen?: boolean }) {
  const [open, setOpen] = useState(initialOpen);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const pathname = usePathname();
  const { data: session } = useSession();

  const userRole = (session?.user as { role?: string } | undefined)?.role;
  const isDisabled = userRole === "DRIVER" || isDriverPortalPath(pathname);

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
    if (!open) return;
    const releaseLock = acquireBodyScrollLock();
    const onEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
      }
    };
    // Capture phase ensures Escape closes the palette first without dismissing an underlying modal
    window.addEventListener("keydown", onEscape, { capture: true });
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setQuery("");
    setActiveIndex(0);
    const t = window.setTimeout(() => inputRef.current?.focus(), 10);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onEscape, { capture: true });
      releaseLock();
    };
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return COMMAND_ITEMS;
    return COMMAND_ITEMS.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.keywords.some((kw) => kw.includes(q))
    );
  }, [query]);

  const safeIndex = Math.min(activeIndex, Math.max(0, filtered.length - 1));

  useEffect(() => {
    if (!open) return;
    const activeEl = listRef.current?.querySelector<HTMLElement>('[data-active="true"]');
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [safeIndex, open]);

  const handleSelect = (href: string) => {
    setOpen(false);
    router.push(href);
  };

  if (!open || isDisabled) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center pt-[calc(0.75rem+env(safe-area-inset-top,0px))] sm:pt-[10dvh] pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] px-3 sm:px-4 bg-black/60 backdrop-blur-sm"
      onClick={() => setOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-label="Quick command search"
    >
      <div
        className="w-full max-w-xl max-h-[calc(100dvh-1.5rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] sm:max-h-[80dvh] flex flex-col rounded-2xl bg-bg-card border border-border shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex-shrink-0 flex items-center gap-2.5 sm:gap-3 px-3.5 sm:px-4 py-2.5 sm:py-3.5 border-b border-border">
          <Search className="w-4.5 h-4.5 text-text-muted flex-shrink-0" />
          <input
            ref={inputRef}
            type="text"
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
            className="flex-1 min-w-0 bg-transparent text-sm text-text-primary placeholder:text-text-muted focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close search"
            className="inline-flex items-center justify-center min-w-10 min-h-10 p-2 -mr-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-card-hover flex-shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div ref={listRef} className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-2 space-y-1">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-sm text-text-muted">
              No matching tools found for &ldquo;{query}&rdquo;
            </div>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const isSelected = idx === safeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-active={isSelected ? "true" : undefined}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => handleSelect(item.href)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors ${
                    isSelected
                      ? "bg-primary/15 text-text-primary border border-primary/25"
                      : "text-text-secondary hover:bg-bg-card-hover border border-transparent"
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${
                      isSelected ? "bg-accent/15 text-accent" : "bg-bg-dark/60 text-text-muted"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-text-primary truncate">
                        {item.label}
                      </span>
                      <span className="hidden sm:inline-block text-[10px] px-1.5 py-0.5 rounded-md bg-bg-dark/70 text-text-muted flex-shrink-0">
                        {item.category}
                      </span>
                    </div>
                    <p className="text-xs text-text-muted truncate">{item.description}</p>
                  </div>
                  {isSelected && (
                    <CornerDownLeft className="hidden sm:block w-3.5 h-3.5 text-accent flex-shrink-0" />
                  )}
                </button>
              );
            })
          )}
        </div>

        <div className="hidden sm:flex flex-shrink-0 px-4 py-2 border-t border-border bg-bg-dark/40 items-center justify-between text-[11px] text-text-muted">
          <div className="flex items-center gap-3">
            <span>↑↓ Navigate</span>
            <span>↵ Open</span>
            <span>Esc Close</span>
          </div>
          <span className="inline-flex items-center gap-1">
            <Bot className="w-3 h-3 text-accent" /> SEU Companion
          </span>
        </div>
      </div>
    </div>
  );
}
