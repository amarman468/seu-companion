"use client";

import { useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { motion } from "framer-motion";
import {
  Calculator,
  Percent,
  Wallet,
  Target,
  FileSpreadsheet,
  FileUser,
  Library,
  GraduationCap,
  CalendarCheck,
  Compass,
  Droplets,
  Trophy,
  ArrowRight,
  KeyRound,
  CalendarClock,
  Bot,
  Bus,
  Star,
  Clock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  Rocket,
  Sparkles,
  LayoutDashboard,
  Home,
} from "lucide-react";
import { useSiteFeatures, useUiConfig } from "@/components/studio/StudioContext";
import type { FeatureFlagKey } from "@/lib/site-config-types";
import { PUBLIC_TOOLS } from "@/lib/seo";
import { calculateAttendance, calculateSeuTuition } from "@/lib/academic-tools";

const TOOL_FEATURE_FLAGS: Partial<Record<string, FeatureFlagKey>> = {
  codeshare: "codeShare",
  "blood-donors": "bloodDonors",
  "cp-leaderboard": "cpLeaderboard",
};

const TOOL_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  cgpa: Calculator,
  attendance: Percent,
  tuition: Wallet,
  marks: Target,
  "cover-page": FileSpreadsheet,
  codeshare: Code2,
  "course-catalog": Library,
  curriculum: GraduationCap,
  hackathons: Rocket,
  bus: Bus,
  "seu-hub": Compass,
  "blood-donors": Droplets,
  "cp-leaderboard": Trophy,
};

const STUDIO_SHOWCASE_LARGE: ReadonlyArray<{
  href: string;
  icon: typeof CalendarClock;
  iconAccent: string;
  tag: string;
  title: string;
  description: string;
  cta: string;
  feature?: FeatureFlagKey;
}> = [
  {
    href: "/dashboard/advising",
    icon: CalendarClock,
    iconAccent: "from-indigo-400 to-violet-500",
    tag: "OCR & Solver",
    title: "Advising Clash Solver + Multi-Screenshot OCR",
    description:
      "Paste UMS advising tables or upload up to 10 screenshots at once. Rank clash-free routines by gaps, time window, and preferred faculty, then export PNG/PDF or save to your Class Routine.",
    cta: "Open Advising Planner",
  },
  {
    href: "/dashboard/ai",
    icon: Bot,
    iconAccent: "from-violet-400 to-purple-500",
    tag: "Live Campus AI",
    title: "AI Study Studio & Read-Only Live Campus AI",
    description:
      "AI tutor grounded in SEU academic rules plus read-only live campus data (notices, faculty, rooms, bus routes) and your own CGPA, routine, exams & deadlines. Upload lecture slides or PDFs for explanations and graded MCQ quizzes.",
    cta: "Open AI Study Studio",
    feature: "aiChat",
  },
  {
    href: "/dashboard/exams",
    icon: CalendarCheck,
    iconAccent: "from-rose-400 to-pink-500",
    tag: "Exam Studio",
    title: "Cloud Exam Routine + AI Screenshot Parser",
    description:
      "Upload up to 10 SEU exam routine screenshots at once, auto-match your Class Routine, detect overlapping exam clashes and double-exam days, and export .ics alarms, 2x PNG posters, and PDFs.",
    cta: "Open Exam Routine Studio",
  },
  {
    href: "/dashboard/resume",
    icon: FileUser,
    iconAccent: "from-cyan-400 to-sky-500",
    tag: "Career PDF",
    title: "Cloud ATS Resume Builder (3 PDF Templates + AI Polish)",
    description:
      "Autofill your SEU profile, exact cloud CGPA, and Codeforces rank in one click. Polish bullets with AI, reorder sections, check ATS readiness, and export selectable-text vector A4 PDFs.",
    cta: "Open Resume Studio",
  },
];

const STUDIO_SHOWCASE_COMPACT: ReadonlyArray<{
  href: string;
  icon: typeof Bus;
  iconAccent: string;
  title: string;
  description: string;
  cta: string;
  feature?: FeatureFlagKey;
}> = [
  {
    href: "/dashboard/bus",
    icon: Bus,
    iconAccent: "from-emerald-400 to-teal-500",
    title: "Live GPS Bus Tracker",
    description:
      "Real-time driver GPS shuttle locations on an interactive Dhaka map plus crowdsourced student updates.",
    cta: "Open Bus Tracker",
    feature: "busLiveTracking",
  },
  {
    href: "/dashboard/faculty",
    icon: Star,
    iconAccent: "from-amber-400 to-amber-500",
    title: "Live SEU Faculty Reviews",
    description:
      "Search every department's faculty directory and read ratings on teaching, grading fairness, and helpfulness.",
    cta: "Browse Faculty",
  },
  {
    href: "/dashboard/routine",
    icon: Clock,
    iconAccent: "from-sky-400 to-blue-500",
    title: "Class Routine + Smart Alarms",
    description:
      "Color-coded weekly timetable with Dhaka-timezone class reminders and sound alarms.",
    cta: "Open Routine",
  },
];

export function LandingClient({
  freeFirstSemesterEnabled = true,
}: {
  freeFirstSemesterEnabled?: boolean;
}) {
  const ui = useUiConfig();
  const features = useSiteFeatures();
  const { data: session, status } = useSession();
  const isAuthenticated = status === "authenticated";
  const hasActivePass = session?.user?.hasActiveMembership ?? false;
  const [showAllTools, setShowAllTools] = useState(false);
  const [demoTab, setDemoTab] = useState<"attendance" | "tuition" | "snapshot">("attendance");
  const [demoAttended, setDemoAttended] = useState(19);
  const [demoTotal, setDemoTotal] = useState(22);
  const [demoWaiver, setDemoWaiver] = useState(25);

  const hiddenToolSlugs = new Set(ui.modules.toolsHub.hiddenToolSlugs);
  const visibleTools = PUBLIC_TOOLS.filter((tool) => {
    if (hiddenToolSlugs.has(tool.slug)) return false;
    if (ui.pageOverrides[tool.path]?.isHiddenInNav) return false;
    const flag = TOOL_FEATURE_FLAGS[tool.slug];
    if (flag && features[flag] === false) return false;
    return true;
  });
  const displayedTools = showAllTools ? visibleTools : visibleTools.slice(0, 8);
  const toolCount = visibleTools.length;

  const visibleShowcaseLarge = STUDIO_SHOWCASE_LARGE.filter((item) => {
    if (ui.pageOverrides[item.href]?.isHiddenInNav) return false;
    if (item.feature && features[item.feature] === false) return false;
    return true;
  });
  const visibleShowcaseCompact = STUDIO_SHOWCASE_COMPACT.filter((item) => {
    if (ui.pageOverrides[item.href]?.isHiddenInNav) return false;
    if (item.feature && features[item.feature] === false) return false;
    return true;
  });
  const showToLetShowcase =
    features.toLet !== false && !ui.pageOverrides["/dashboard/to-let"]?.isHiddenInNav;
  const compactColSpan =
    visibleShowcaseCompact.length === 1
      ? "md:col-span-6"
      : visibleShowcaseCompact.length === 2
        ? "md:col-span-3"
        : "md:col-span-2";

  const demoAtt = calculateAttendance(demoAttended, demoTotal, 75);
  const demoBill = calculateSeuTuition({
    perCreditFee: 5500,
    totalCredits: 12,
    labFee: 5600,
    waiverPercent: demoWaiver,
    busFee: 0,
  });

  const headline =
    ui.brand.landingHeadline.trim() ||
    "Your entire SEU semester, unified in one fast workspace.";
  const rawSubheadline = ui.brand.landingSubheadline.trim();
  const subheadline = rawSubheadline
    ? rawSubheadline.replace(/^13(?=\s+free\b)/i, String(toolCount))
    : "Instant CGPA, 75% attendance, tuition waiver, PDF cover page, bus map, and 20-program curricula for Southeast University students. Upgrade with a Student Pass for UMS screenshot OCR, AI Study Studio, ATS Resume Builder, Campus To-Let, and live bus GPS.";
  const primaryCta = ui.brand.landingPrimaryCta.trim() || "Open Free Toolkit";
  const secondaryCta = ui.brand.landingSecondaryCta.trim() || "Activate Student Pass";
  const secondaryCtaHref = isAuthenticated
    ? hasActivePass
      ? "/dashboard"
      : "/activate"
    : features.registrations
      ? "/register"
      : "/login";
  const secondaryCtaLabel = isAuthenticated
    ? hasActivePass
      ? "Open Cloud Dashboard"
      : secondaryCta
    : features.registrations
      ? secondaryCta
      : "Sign In to Dashboard";
  const toolkitHeading = ui.modules.toolsHub.title.trim() || "The SEU Student Toolkit";
  const toolkitSubtitle =
    ui.modules.toolsHub.subtitle.trim() ||
    `${toolCount} instant tools including calculators, PDF cover pages, CodeShare, BD Hackathon Tracker, SEU Quick Hub & Campus Guide (rooms, clubs, FAQ & prayer times), an 8-route bus map, and 20 official SEU curricula.`;

  return (
    <main id="main-content" className="relative isolate flex-1 min-w-0">
      {/* Subtle Studio ambient tint */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[420px] -z-10 bg-[radial-gradient(ellipse_at_top,color-mix(in_srgb,var(--brand-accent)_8%,transparent),transparent_72%)]"
      />

      {/* Hero Section */}
      <section className="pt-[calc(5.25rem+env(safe-area-inset-top,0px))] lg:pt-[calc(7rem+env(safe-area-inset-top,0px))] pb-14 sm:pb-20 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Copy (visible on first paint for instant LCP) */}
          <div className="min-w-0 lg:col-span-7 space-y-6 text-center lg:text-left">
            <div className="inline-flex items-center gap-2 flex-wrap justify-center lg:justify-start">
              {ui.brand.badgeText && (
                <span className="studio-pill border-accent/30 bg-accent/10 text-[var(--gradient-text-start)] dark:text-accent">
                  <Sparkles className="w-3 h-3" />
                  {ui.brand.badgeText}
                </span>
              )}
              <span className="studio-pill font-mono tabular-nums">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                {toolCount} free tools · Cloud Student Pass
              </span>
            </div>

            <h1 className="text-3xl sm:text-5xl lg:text-[3.35rem] font-extrabold tracking-tight leading-[1.08] text-text-primary">
              {headline}
            </h1>

            <p className="text-base sm:text-lg text-text-secondary max-w-2xl mx-auto lg:mx-0 leading-relaxed">
              {subheadline}
            </p>

            <div className="flex flex-col sm:flex-row gap-3 justify-center lg:justify-start pt-1">
              <a
                href="#features"
                className="studio-cta group inline-flex items-center justify-center gap-2 px-6 py-3.5 font-bold text-sm sm:text-base shadow-sm"
              >
                {primaryCta}
                <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform duration-150" />
              </a>
              <Link
                href={secondaryCtaHref}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-bg-card border border-border/80 hover:border-border-hover text-text-primary font-semibold text-sm sm:text-base shadow-xs transition-colors duration-150"
              >
                {isAuthenticated && hasActivePass ? (
                  <LayoutDashboard className="w-4 h-4 text-[var(--gradient-text-start)] dark:text-accent" />
                ) : (
                  <KeyRound className="w-4 h-4 text-[var(--gradient-text-start)] dark:text-accent" />
                )}
                {secondaryCtaLabel}
              </Link>
            </div>

            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-5 gap-y-2 text-xs text-text-muted pt-1">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-success flex-shrink-0" />
                <span className="font-mono tabular-nums font-semibold text-text-secondary">
                  {toolCount}
                </span>{" "}
                public tools without login
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-success flex-shrink-0" />
                Official SEU UGC{" "}
                <span className="font-mono tabular-nums font-semibold text-text-secondary">
                  4.00
                </span>{" "}
                scale
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-success flex-shrink-0" />
                {freeFirstSemesterEnabled ? "1st semester free with " : "Verified sign-in with "}
                <span className="font-mono font-semibold text-text-secondary">id@seu.edu.bd</span>
              </span>
              {features.aiChat && features.floatingAiWidget && (
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-success flex-shrink-0" />
                  <span className="font-mono tabular-nums font-semibold text-text-secondary">
                    3
                  </span>{" "}
                  daily guest AI chats
                </span>
              )}
            </div>
          </div>

          {/* Right Live Interactive Studio Playground */}
          <motion.div
            initial={ui.theme.reducedMotion ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.32, ease: [0.23, 1, 0.32, 1] }}
            className="w-full min-w-0 max-w-lg mx-auto lg:max-w-none lg:col-span-5"
          >
            <div className="studio-surface overflow-hidden border-border/80 shadow-xl">
              {/* Studio Window Header */}
              <div className="px-4 py-3 border-b border-border/80 bg-bg-sidebar/70 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl studio-badge-accent flex items-center justify-center flex-shrink-0 shadow-xs">
                    <GraduationCap className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-text-primary leading-tight truncate">
                      Try Live Right Here
                    </p>
                    <p className="text-[11px] text-text-muted leading-tight truncate">
                      Interactive SEU Studio preview
                    </p>
                  </div>
                </div>
                <div
                  role="tablist"
                  aria-label="Interactive SEU preview tabs"
                  className="inline-flex flex-shrink-0 rounded-xl border border-border/80 bg-bg-input p-0.5 text-xs"
                >
                  {(
                    [
                      { key: "attendance", label: "75%" },
                      { key: "tuition", label: "Fees" },
                      { key: "snapshot", label: "All" },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      role="tab"
                      aria-selected={demoTab === t.key}
                      onClick={() => setDemoTab(t.key)}
                      className={`px-2.5 py-1.5 min-h-8 sm:min-h-0 rounded-lg font-semibold whitespace-nowrap transition-colors duration-150 ${
                        demoTab === t.key
                          ? "studio-cta shadow-xs"
                          : "text-text-muted hover:text-text-primary"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Studio Window Body */}
              <div className="p-4 sm:p-5 bg-bg-card/70 space-y-4">
                {demoTab === "attendance" && (
                  <div className="space-y-3.5">
                    <div className="p-3.5 rounded-xl bg-bg-input/80 border border-border/80 flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[10px] uppercase tracking-wider text-text-muted font-bold">
                          SEU 75% Attendance Check
                        </p>
                        <p className="text-2xl sm:text-3xl font-extrabold font-mono tabular-nums text-text-primary mt-0.5 leading-none">
                          {demoAtt.percentage.toFixed(1)}%
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-bold font-mono tabular-nums whitespace-nowrap flex-shrink-0 border ${
                          demoAtt.isSafe
                            ? "bg-success/12 border-success/25 text-success"
                            : "bg-danger/12 border-danger/25 text-danger"
                        }`}
                      >
                        {demoAtt.isSafe
                          ? `Can skip ${demoAtt.safeSkips}`
                          : `Attend next ${demoAtt.classesNeeded}`}
                      </span>
                    </div>

                    <div className="space-y-2.5 text-xs">
                      <label className="block space-y-1.5">
                        <div className="flex justify-between text-text-secondary">
                          <span>Classes Attended</span>
                          <span className="font-mono font-bold text-text-primary tabular-nums">
                            {demoAttended} / {demoTotal}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={demoTotal}
                          value={demoAttended}
                          onChange={(e) => setDemoAttended(Number(e.target.value))}
                          className="w-full accent-amber-500 cursor-pointer"
                        />
                      </label>
                      <label className="block space-y-1.5">
                        <div className="flex justify-between text-text-secondary">
                          <span>Total Classes Held</span>
                          <span className="font-mono font-bold text-text-primary tabular-nums">
                            {demoTotal}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={5}
                          max={40}
                          value={demoTotal}
                          onChange={(e) => {
                            const next = Number(e.target.value);
                            setDemoTotal(next);
                            if (demoAttended > next) setDemoAttended(next);
                          }}
                          className="w-full accent-amber-500 cursor-pointer"
                        />
                      </label>
                    </div>

                    <Link
                      href="/tools/attendance"
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-primary/15 border border-primary/30 text-xs font-semibold text-text-primary hover:bg-primary/20 transition-colors duration-150"
                    >
                      Open Full Multi-Course Tracker
                      <ArrowRight className="w-3.5 h-3.5 text-accent" />
                    </Link>
                  </div>
                )}

                {demoTab === "tuition" && (
                  <div className="space-y-3.5">
                    <div className="p-3.5 rounded-xl bg-bg-input/80 border border-border/80 flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[10px] uppercase tracking-wider text-text-muted font-bold">
                          CSE 12-Credit Semester Total
                        </p>
                        <p className="text-2xl sm:text-3xl font-extrabold font-mono tabular-nums text-accent mt-0.5 leading-none">
                          ৳{demoBill.netTotal.toLocaleString("en-US")}
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-full text-xs font-bold font-mono tabular-nums bg-success/12 border border-success/25 text-success whitespace-nowrap flex-shrink-0">
                        {demoWaiver}% Waiver
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {[0, 20, 25, 50, 75, 100].map((w) => (
                        <button
                          key={w}
                          type="button"
                          aria-pressed={demoWaiver === w}
                          onClick={() => setDemoWaiver(w)}
                          className={`px-3 py-1.5 min-h-9 sm:min-h-0 rounded-xl text-xs font-mono tabular-nums font-bold border transition-colors duration-150 ${
                            demoWaiver === w
                              ? "studio-cta border-accent/40"
                              : "bg-bg-input/80 border-border/80 text-text-secondary hover:text-text-primary hover:border-border-hover"
                          }`}
                        >
                          {w}%
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center font-mono tabular-nums text-[11px] sm:text-xs">
                      <div className="p-2 rounded-xl bg-bg-input/80 border border-border/80 min-w-0">
                        <p className="text-[10px] text-text-muted truncate">1st (40%)</p>
                        <p className="font-bold text-accent truncate mt-0.5">
                          ৳{Math.round(demoBill.installments.first).toLocaleString("en-US")}
                        </p>
                      </div>
                      <div className="p-2 rounded-xl bg-bg-input/80 border border-border/80 min-w-0">
                        <p className="text-[10px] text-text-muted truncate">2nd (30%)</p>
                        <p className="font-bold text-text-primary truncate mt-0.5">
                          ৳{Math.round(demoBill.installments.second).toLocaleString("en-US")}
                        </p>
                      </div>
                      <div className="p-2 rounded-xl bg-bg-input/80 border border-border/80 min-w-0">
                        <p className="text-[10px] text-text-muted truncate">3rd (30%)</p>
                        <p className="font-bold text-text-primary truncate mt-0.5">
                          ৳{Math.round(demoBill.installments.third).toLocaleString("en-US")}
                        </p>
                      </div>
                    </div>

                    <Link
                      href="/tools/tuition"
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-primary/15 border border-primary/30 text-xs font-semibold text-text-primary hover:bg-primary/20 transition-colors duration-150"
                    >
                      Customize Credits &amp; Bus Fee
                      <ArrowRight className="w-3.5 h-3.5 text-accent" />
                    </Link>
                  </div>
                )}

                {demoTab === "snapshot" && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <Link
                      href="/tools/cgpa"
                      className="p-3.5 rounded-xl bg-bg-input/80 border border-border/80 hover:border-border-hover transition-colors duration-150 min-w-0"
                    >
                      <p className="text-[10px] uppercase tracking-wider text-text-muted font-bold truncate">
                        Cumulative CGPA
                      </p>
                      <p className="text-xl sm:text-2xl font-extrabold font-mono tabular-nums gradient-text mt-1">
                        3.78
                      </p>
                      <p className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-0.5 truncate">
                        A · Excellent
                      </p>
                    </Link>

                    <Link
                      href="/tools/bus"
                      className="p-3.5 rounded-xl bg-bg-input/80 border border-border/80 hover:border-border-hover transition-colors duration-150 min-w-0"
                    >
                      <p className="text-[10px] uppercase tracking-wider text-text-muted font-bold truncate">
                        Shuttle Map
                      </p>
                      <p className="text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-text-primary mt-1 whitespace-nowrap">
                        8 Routes
                      </p>
                      <p className="text-[11px] text-blue-700 dark:text-blue-400 mt-0.5 truncate">
                        Dhaka → Tejgaon
                      </p>
                    </Link>

                    <Link
                      href="/tools/cover-page"
                      className="p-3.5 rounded-xl bg-bg-input/80 border border-border/80 hover:border-border-hover transition-colors duration-150 min-w-0"
                    >
                      <p className="text-[10px] uppercase tracking-wider text-text-muted font-bold truncate">
                        Cover Page PDF
                      </p>
                      <p className="text-lg sm:text-xl font-extrabold font-mono tabular-nums text-text-primary mt-1 whitespace-nowrap">
                        4 Styles
                      </p>
                      <p className="text-[11px] text-violet-700 dark:text-violet-400 mt-0.5 truncate">
                        Live SEU Faculty Autofill
                      </p>
                    </Link>

                    <Link
                      href="/dashboard/resume"
                      className="p-3.5 rounded-xl bg-bg-input/80 border border-border/80 hover:border-border-hover transition-colors duration-150 min-w-0"
                    >
                      <p className="text-[10px] uppercase tracking-wider text-text-muted font-bold truncate">
                        Cloud ATS Resume
                      </p>
                      <p className="text-lg sm:text-xl font-extrabold font-mono tabular-nums text-text-primary mt-1 whitespace-nowrap">
                        3 Templates
                      </p>
                      <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-0.5 truncate">
                        AI Polish &amp; Vector PDF
                      </p>
                    </Link>
                  </div>
                )}
              </div>

              {/* Studio Window Footer Strip */}
              <div className="px-4 py-3 border-t border-border/80 bg-bg-sidebar/60 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-text-primary line-clamp-1">
                    Advising Solver + Multi-Screenshot UMS OCR
                  </p>
                  <p className="text-[11px] text-text-muted line-clamp-1">
                    Upload up to 10 UMS screenshots to build clash-free routines
                  </p>
                </div>
                <Link
                  href="/dashboard/advising"
                  className="studio-cta inline-flex items-center justify-center min-h-9 px-3.5 py-1.5 text-xs font-bold flex-shrink-0"
                >
                  Open
                </Link>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* The SEU Student Toolkit Grid */}
      <section
        id="features"
        className="scroll-mt-20 py-16 sm:py-20 px-4 sm:px-6 lg:px-8 border-t border-border/80"
      >
        <div className="max-w-7xl mx-auto space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-2">
              <span className="studio-pill border-accent/25 bg-accent/10 text-[var(--gradient-text-start)] dark:text-accent">
                No sign-in required
              </span>
              <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-text-primary">
                {toolkitHeading}
              </h2>
              <p className="text-sm text-text-secondary max-w-2xl leading-relaxed">
                {toolkitSubtitle}
              </p>
            </div>
            {toolCount > 8 && (
              <button
                type="button"
                aria-expanded={showAllTools}
                onClick={() => setShowAllTools((v) => !v)}
                className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-border/80 bg-bg-card text-xs font-semibold text-text-primary hover:border-border-hover transition-colors duration-150 flex-shrink-0"
              >
                {showAllTools ? (
                  <>
                    Show fewer <ChevronUp className="w-4 h-4" />
                  </>
                ) : (
                  <>
                    Show all{" "}
                    <span className="font-mono tabular-nums">{toolCount}</span> tools{" "}
                    <ChevronDown className="w-4 h-4" />
                  </>
                )}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {displayedTools.map((tool) => {
              const Icon = TOOL_ICONS[tool.slug] || Calculator;
              const override = ui.pageOverrides[tool.path];
              const resolvedTitle = override?.customTitle?.trim() || tool.shortTitle;
              const resolvedDescription = override?.customSubtitle?.trim() || tool.description;
              return (
                <Link
                  key={tool.slug}
                  href={tool.path}
                  className="studio-card p-5 group flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="w-10 h-10 rounded-xl bg-accent/12 border border-accent/20 text-[var(--gradient-text-start)] dark:text-accent flex items-center justify-center flex-shrink-0">
                        <Icon className="w-5 h-5" />
                      </div>
                      {tool.badge && (
                        <span className="studio-pill text-[11px] border-border/80 text-text-secondary">
                          {tool.badge}
                        </span>
                      )}
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-text-primary group-hover:text-accent transition-colors duration-150">
                        {resolvedTitle}
                      </h3>
                      <p className="text-xs text-text-secondary mt-1.5 line-clamp-2 leading-relaxed">
                        {resolvedDescription}
                      </p>
                    </div>
                  </div>
                  <div className="pt-2 border-t border-border/60 flex items-center justify-between text-xs font-semibold text-[var(--gradient-text-start)] dark:text-accent">
                    <span>Open tool</span>
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform duration-150" />
                  </div>
                </Link>
              );
            })}
          </div>

          {toolCount > 8 && (
            <button
              type="button"
              aria-expanded={showAllTools}
              onClick={() => setShowAllTools((v) => !v)}
              className="sm:hidden w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-border/80 bg-bg-card text-xs font-semibold text-text-primary hover:border-border-hover transition-colors duration-150"
            >
              {showAllTools ? "Show fewer tools" : `Show all ${toolCount} tools`}
            </button>
          )}
        </div>
      </section>

      {/* Bento Showcase: Cloud Student Pass Workspace */}
      <section className="py-16 sm:py-20 px-4 sm:px-6 lg:px-8 border-t border-border/80">
        <div className="max-w-7xl mx-auto space-y-8">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <span className="studio-pill border-accent/25 bg-accent/10 text-[var(--gradient-text-start)] dark:text-accent">
              SEU Student Pass · Cloud Sync &amp; AI Studios
            </span>
            <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-text-primary">
              Built for SEU Students
            </h2>
            <p className="text-sm text-text-secondary leading-relaxed">
              One cloud workspace for advising schedules, AI study sessions, past question papers,
              UniChat rooms, Campus Mart, Campus To-Let, and real-time Dhaka shuttle tracking.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-6 gap-4">
            {visibleShowcaseLarge.map((item, idx) => {
              const isOddTail =
                visibleShowcaseLarge.length % 2 === 1 && idx === visibleShowcaseLarge.length - 1;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`${isOddTail ? "md:col-span-6" : "md:col-span-3"} studio-card p-5 sm:p-6 flex flex-col justify-between gap-5 group`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div
                        className={`w-10 h-10 rounded-2xl bg-gradient-to-br ${item.iconAccent} text-slate-950 flex items-center justify-center shadow-xs flex-shrink-0`}
                      >
                        <item.icon className="w-5 h-5" />
                      </div>
                      <span className="studio-pill text-[11px]">{item.tag}</span>
                    </div>
                    <div className="space-y-1.5">
                      <h3 className="text-base sm:text-lg font-bold tracking-tight text-text-primary group-hover:text-accent transition-colors duration-150">
                        {ui.pageOverrides[item.href]?.customTitle?.trim() || item.title}
                      </h3>
                      <p className="text-sm text-text-secondary leading-relaxed">
                        {ui.pageOverrides[item.href]?.customSubtitle?.trim() || item.description}
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--gradient-text-start)] dark:text-accent">
                    {item.cta}
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform duration-150" />
                  </span>
                </Link>
              );
            })}

            {showToLetShowcase && (
              <Link
                href="/dashboard/to-let"
                className="md:col-span-6 studio-card p-5 sm:p-6 group block"
              >
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-center">
                  <div className="lg:col-span-7 flex flex-col justify-between gap-5 min-w-0">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-orange-400 to-amber-500 text-slate-950 flex items-center justify-center shadow-xs flex-shrink-0">
                          <Home className="w-5 h-5" />
                        </div>
                        <span className="studio-pill text-[11px] border-accent/30 bg-accent/10 text-[var(--gradient-text-start)] dark:text-accent">
                          New · Student Housing
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        <h3 className="text-base sm:text-lg font-bold tracking-tight text-text-primary group-hover:text-accent transition-colors duration-150">
                          {ui.pageOverrides["/dashboard/to-let"]?.customTitle?.trim() ||
                            "Campus To-Let & Roommate Finder"}
                        </h3>
                        <p className="text-sm text-text-secondary leading-relaxed max-w-2xl">
                          {ui.pageOverrides["/dashboard/to-let"]?.customSubtitle?.trim() ||
                            "Find or post verified SEU student seats, single rooms, sublets, full flats, and roommate openings around Tejgaon, Nakhalpara, Farmgate & Niketan. Filter by rent, gender preference, commute distance, and amenities with up to 4 private room photos."}
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--gradient-text-start)] dark:text-accent">
                      Open Campus To-Let
                      <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform duration-150" />
                    </span>
                  </div>

                  <div className="lg:col-span-5 grid grid-cols-2 gap-2.5">
                    <div className="p-3.5 rounded-xl bg-bg-input/80 border border-border/80 min-w-0">
                      <p className="text-[10px] uppercase tracking-wider text-text-muted font-bold truncate">
                        Listing Types
                      </p>
                      <p className="text-sm sm:text-base font-extrabold font-mono tabular-nums text-text-primary mt-1 truncate">
                        6 Categories
                      </p>
                      <p className="text-[11px] text-text-secondary mt-0.5 truncate">
                        Seat · Room · Sublet · Flat
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-bg-input/80 border border-border/80 min-w-0">
                      <p className="text-[10px] uppercase tracking-wider text-text-muted font-bold truncate">
                        Campus Zones
                      </p>
                      <p className="text-sm sm:text-base font-extrabold font-mono tabular-nums text-text-primary mt-1 truncate">
                        15+ Areas
                      </p>
                      <p className="text-[11px] text-text-secondary mt-0.5 truncate">
                        Tejgaon · Farmgate · Niketan
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-bg-input/80 border border-border/80 min-w-0">
                      <p className="text-[10px] uppercase tracking-wider text-text-muted font-bold truncate">
                        Private Media
                      </p>
                      <p className="text-sm sm:text-base font-extrabold font-mono tabular-nums text-text-primary mt-1 truncate">
                        Up to 4 Photos
                      </p>
                      <p className="text-[11px] text-text-secondary mt-0.5 truncate">
                        SEU Student Pass gated
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-bg-input/80 border border-border/80 min-w-0">
                      <p className="text-[10px] uppercase tracking-wider text-text-muted font-bold truncate">
                        Smart Matching
                      </p>
                      <p className="text-sm sm:text-base font-extrabold font-mono tabular-nums text-text-primary mt-1 truncate">
                        Offering &amp; Wanted
                      </p>
                      <p className="text-[11px] text-text-secondary mt-0.5 truncate">
                        Rent · Gender · Amenities
                      </p>
                    </div>
                  </div>
                </div>
              </Link>
            )}

            {visibleShowcaseCompact.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`${compactColSpan} studio-card p-5 flex flex-col justify-between gap-4 group`}
              >
                <div className="space-y-2.5">
                  <div
                    className={`w-10 h-10 rounded-xl bg-gradient-to-br ${item.iconAccent} text-slate-950 flex items-center justify-center shadow-xs`}
                  >
                    <item.icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-bold tracking-tight text-text-primary group-hover:text-accent transition-colors duration-150">
                    {ui.pageOverrides[item.href]?.customTitle?.trim() || item.title}
                  </h3>
                  <p className="text-xs text-text-secondary leading-relaxed">
                    {ui.pageOverrides[item.href]?.customSubtitle?.trim() || item.description}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--gradient-text-start)] dark:text-accent">
                  {item.cta}
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform duration-150" />
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="py-14 sm:py-20 px-4 sm:px-6 lg:px-8 border-t border-border/80">
        <div className="max-w-4xl mx-auto studio-surface overflow-hidden">
          <div className="p-6 sm:p-10 lg:p-12 text-center space-y-5">
            <div className="w-12 h-12 rounded-2xl studio-badge-accent flex items-center justify-center mx-auto shadow-sm">
              <GraduationCap className="w-6 h-6" />
            </div>
            <div className="space-y-2">
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-text-primary">
                Ready to simplify your SEU semester?
              </h2>
              <p className="text-sm text-text-secondary max-w-xl mx-auto leading-relaxed">
                Use all{" "}
                <span className="font-mono tabular-nums font-semibold text-text-primary">
                  {toolCount}
                </span>{" "}
                public tools free with no sign-in required, or sign in with your official{" "}
                <span className="font-mono font-semibold text-text-primary">id@seu.edu.bd</span>{" "}
                email{" "}
                {freeFirstSemesterEnabled
                  ? "to get your 1st semester free — unlocking"
                  : "to activate your Student Pass — unlocking"}{" "}
                Question Bank, UniChat, Campus Mart, Campus To-Let, Exam Routine OCR, ATS Resume
                Studio, Advising Solver, AI Study Studio, and Live Bus GPS.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 justify-center pt-1">
              <Link
                href="/tools"
                className="inline-flex items-center justify-center px-6 py-3 rounded-xl border border-border/80 bg-bg-card text-sm font-semibold text-text-primary hover:border-border-hover transition-colors duration-150"
              >
                Browse All {toolCount} Free Tools
              </Link>
              <Link
                href={secondaryCtaHref}
                className="studio-cta inline-flex items-center justify-center gap-2 px-7 py-3 font-bold text-sm shadow-xs"
              >
                {secondaryCtaLabel} <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
