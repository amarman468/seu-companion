"use client";

import { useState } from "react";
import Link from "next/link";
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
  Building2,
} from "lucide-react";
import { PUBLIC_TOOLS } from "@/lib/seo";
import { calculateAttendance, calculateSeuTuition } from "@/lib/academic-tools";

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
  "campus-guide": Building2,
  "blood-donors": Droplets,
  "cp-leaderboard": Trophy,
};

const TOOL_ICON_CLASS = "bg-accent/12 text-accent";

export function LandingClient() {
  const [showAllTools, setShowAllTools] = useState(false);
  const [demoTab, setDemoTab] = useState<"attendance" | "tuition" | "snapshot">("attendance");
  const [demoAttended, setDemoAttended] = useState(19);
  const [demoTotal, setDemoTotal] = useState(22);
  const [demoWaiver, setDemoWaiver] = useState(25);

  const displayedTools = showAllTools ? PUBLIC_TOOLS : PUBLIC_TOOLS.slice(0, 8);
  const demoAtt = calculateAttendance(demoAttended, demoTotal, 75);
  const demoBill = calculateSeuTuition({
    perCreditFee: 5500,
    totalCredits: 12,
    labFee: 5600,
    waiverPercent: demoWaiver,
    busFee: 0,
  });

  return (
    <main id="main-content" className="flex-1 min-w-0">
      {/* Hero Section */}
      <section className="pt-[calc(5.5rem+env(safe-area-inset-top,0px))] lg:pt-[calc(7.5rem+env(safe-area-inset-top,0px))] pb-14 sm:pb-20 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Copy */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="min-w-0 lg:col-span-7 space-y-6 text-center lg:text-left"
          >
            <p className="inline-flex items-center gap-2 text-xs font-semibold text-accent">
              <span>{PUBLIC_TOOLS.length} free public tools</span>
              <span className="text-text-muted">·</span>
              <span className="text-text-secondary font-medium">
                Cloud Student Pass for AI &amp; OCR
              </span>
            </p>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.06]">
              Your SEU semester, <span className="gradient-text">sorted.</span>
            </h1>

            <p className="text-base sm:text-lg text-text-secondary max-w-2xl mx-auto lg:mx-0 leading-relaxed">
              Instant CGPA, 75% attendance, tuition waiver, PDF cover page, bus map, and
              20-program curricula for Southeast University students. Upgrade with a Student Pass
              for UMS screenshot OCR, AI Study Studio, ATS Resume Builder, and live bus GPS.
            </p>

            <div className="flex flex-col sm:flex-row gap-3 justify-center lg:justify-start pt-1">
              <a
                href="#features"
                className="group inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 font-bold text-sm sm:text-base hover:shadow-lg hover:shadow-amber-500/20 transition-all hover:-translate-y-0.5"
              >
                Explore {PUBLIC_TOOLS.length} Free Tools
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </a>
              <Link
                href="/register"
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl glass text-text-primary font-semibold text-sm sm:text-base hover:border-border-hover transition-all"
              >
                <KeyRound className="w-4 h-4 text-accent" />
                Get Student Pass
              </Link>
            </div>

            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-6 gap-y-2 text-xs text-text-muted pt-2">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-success" /> {PUBLIC_TOOLS.length} public tools without login
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-success" /> Official SEU UGC 4.00 scale
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-success" /> 3 daily guest AI chats
              </span>
            </div>
          </motion.div>

          {/* Right Live Interactive Mini-Widget Playground */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.1 }}
            className="w-full min-w-0 max-w-lg mx-auto lg:max-w-none lg:col-span-5"
          >
            <div className="glass-card p-4 sm:p-5 space-y-4 border-border-hover shadow-2xl">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-primary-light to-amber-500 flex items-center justify-center flex-shrink-0">
                    <GraduationCap className="w-4 h-4 text-white" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-text-primary truncate">Try Live Right Here</p>
                    <p className="text-[11px] text-text-muted truncate">Interactive SEU preview</p>
                  </div>
                </div>
                <div
                  role="tablist"
                  aria-label="Interactive SEU preview tabs"
                  className="inline-flex flex-shrink-0 rounded-lg border border-border bg-bg-dark/60 p-0.5 text-xs"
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
                      className={`px-2.5 py-2 sm:py-1.5 min-h-9 sm:min-h-0 rounded-md font-semibold whitespace-nowrap transition-colors ${
                        demoTab === t.key
                          ? "bg-amber-400 text-slate-950"
                          : "text-text-muted hover:text-text-primary"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {demoTab === "attendance" && (
                <div className="space-y-3.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] uppercase tracking-wider text-text-muted font-semibold">
                        SEU 75% Attendance Check
                      </p>
                      <p className="text-2xl sm:text-3xl font-extrabold font-mono tabular-nums mt-0.5">
                        {demoAtt.percentage.toFixed(1)}%
                      </p>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-bold whitespace-nowrap flex-shrink-0 ${
                        demoAtt.isSafe
                          ? "bg-success/15 text-success"
                          : "bg-danger/15 text-danger"
                      }`}
                    >
                      {demoAtt.isSafe
                        ? `Can skip ${demoAtt.safeSkips}`
                        : `Attend next ${demoAtt.classesNeeded}`}
                    </span>
                  </div>

                  <div className="space-y-2 text-xs">
                    <label className="block space-y-1">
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
                        className="w-full accent-amber-500"
                      />
                    </label>
                    <label className="block space-y-1">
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
                        className="w-full accent-amber-500"
                      />
                    </label>
                  </div>

                  <Link
                    href="/tools/attendance"
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-primary/15 border border-primary/25 text-xs font-bold text-text-primary hover:bg-primary/20 transition-colors"
                  >
                    Open Full Multi-Course Tracker <ArrowRight className="w-3.5 h-3.5 text-accent" />
                  </Link>
                </div>
              )}

              {demoTab === "tuition" && (
                <div className="space-y-3.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] uppercase tracking-wider text-text-muted font-semibold">
                        CSE 12-Credit Semester Total
                      </p>
                      <p className="text-2xl sm:text-3xl font-extrabold font-mono tabular-nums text-accent mt-0.5">
                        ৳{demoBill.netTotal.toLocaleString("en-US")}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-success/15 text-success whitespace-nowrap flex-shrink-0">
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
                        className={`px-3 py-2 sm:py-1.5 min-h-9 sm:min-h-0 rounded-lg text-xs font-mono font-bold border transition-colors ${
                          demoWaiver === w
                            ? "bg-amber-400 text-slate-950 border-amber-400"
                            : "border-border text-text-secondary hover:text-text-primary"
                        }`}
                      >
                        {w}%
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 sm:gap-2 text-center font-mono tabular-nums text-[11px] sm:text-xs">
                    <div className="p-1.5 sm:p-2 rounded-xl bg-bg-dark/60 border border-border min-w-0">
                      <p className="text-[10px] text-text-muted truncate">1st (40%)</p>
                      <p className="font-bold text-accent truncate">
                        ৳{Math.round(demoBill.installments.first).toLocaleString("en-US")}
                      </p>
                    </div>
                    <div className="p-1.5 sm:p-2 rounded-xl bg-bg-dark/60 border border-border min-w-0">
                      <p className="text-[10px] text-text-muted truncate">2nd (30%)</p>
                      <p className="font-bold text-text-primary truncate">
                        ৳{Math.round(demoBill.installments.second).toLocaleString("en-US")}
                      </p>
                    </div>
                    <div className="p-1.5 sm:p-2 rounded-xl bg-bg-dark/60 border border-border min-w-0">
                      <p className="text-[10px] text-text-muted truncate">3rd</p>
                      <p className="font-bold text-text-primary truncate">
                        ৳{Math.round(demoBill.installments.third).toLocaleString("en-US")}
                      </p>
                    </div>
                  </div>

                  <Link
                    href="/tools/tuition"
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-primary/15 border border-primary/25 text-xs font-bold text-text-primary hover:bg-primary/20 transition-colors"
                  >
                    Customize Credits &amp; Bus Fee <ArrowRight className="w-3.5 h-3.5 text-accent" />
                  </Link>
                </div>
              )}

              {demoTab === "snapshot" && (
                <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                  <Link
                    href="/tools/cgpa"
                    className="p-3 sm:p-3.5 rounded-xl bg-bg-dark/60 border border-border hover:border-accent/50 transition-colors min-w-0"
                  >
                    <p className="text-[10px] uppercase tracking-wider text-text-muted font-semibold truncate">
                      Cumulative CGPA
                    </p>
                    <p className="text-lg sm:text-2xl font-extrabold font-mono tabular-nums gradient-text mt-1">
                      3.78
                    </p>
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-0.5 truncate">
                      A · Excellent
                    </p>
                  </Link>

                  <Link
                    href="/tools/bus"
                    className="p-3 sm:p-3.5 rounded-xl bg-bg-dark/60 border border-border hover:border-accent/50 transition-colors min-w-0"
                  >
                    <p className="text-[10px] uppercase tracking-wider text-text-muted font-semibold truncate">
                      Shuttle Map
                    </p>
                    <p className="text-lg sm:text-2xl font-extrabold font-mono tabular-nums text-text-primary mt-1 whitespace-nowrap">
                      8 Routes
                    </p>
                    <p className="text-[11px] text-blue-700 dark:text-blue-400 mt-0.5 truncate">
                      Dhaka → Tejgaon
                    </p>
                  </Link>

                  <Link
                    href="/tools/cover-page"
                    className="p-3 sm:p-3.5 rounded-xl bg-bg-dark/60 border border-border hover:border-accent/50 transition-colors min-w-0"
                  >
                    <p className="text-[10px] uppercase tracking-wider text-text-muted font-semibold truncate">
                      Cover Page PDF
                    </p>
                    <p className="text-base sm:text-xl font-extrabold text-text-primary mt-1 whitespace-nowrap">
                      4 Styles
                    </p>
                    <p className="text-[11px] text-violet-700 dark:text-violet-400 mt-0.5 truncate">
                      Live SEU Faculty Autofill
                    </p>
                  </Link>

                  <Link
                    href="/dashboard/resume"
                    className="p-3 sm:p-3.5 rounded-xl bg-bg-dark/60 border border-border hover:border-accent/50 transition-colors min-w-0"
                  >
                    <p className="text-[10px] uppercase tracking-wider text-text-muted font-semibold truncate">
                      Cloud ATS Resume
                    </p>
                    <p className="text-base sm:text-xl font-extrabold text-text-primary mt-1 whitespace-nowrap">
                      3 Templates
                    </p>
                    <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-0.5 truncate">
                      AI Polish &amp; Vector PDF
                    </p>
                  </Link>
                </div>
              )}

              <div className="p-3.5 rounded-xl bg-primary/10 border border-primary/25 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-text-primary line-clamp-2 sm:truncate">
                    Advising Solver + Multi-Screenshot UMS OCR
                  </p>
                  <p className="text-[11px] text-text-secondary line-clamp-2 sm:truncate">
                    Upload up to 10 UMS screenshots to build clash-free routines
                  </p>
                </div>
                <Link
                  href="/dashboard/advising"
                  className="inline-flex items-center justify-center min-h-10 px-3.5 py-2 rounded-lg bg-amber-400 text-slate-950 text-xs font-bold flex-shrink-0 hover:bg-amber-300 transition-colors"
                >
                  Open
                </Link>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* The SEU Student Toolkit Grid */}
      <section id="features" className="py-16 sm:py-20 px-4 sm:px-6 lg:px-8 border-t border-border">
        <div className="max-w-7xl mx-auto space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-accent mb-1.5">
                No sign-in required
              </p>
              <h2 className="text-2xl sm:text-4xl font-bold">The SEU Student Toolkit</h2>
              <p className="text-sm text-text-secondary mt-2 max-w-xl">
                {PUBLIC_TOOLS.length} instant tools including calculators, PDF cover pages,
                CodeShare, BD Hackathon Tracker, SEU Campus Guide &amp; Prayer Times, an 8-route bus
                map, and 20 official SEU curricula.
              </p>
            </div>
            <button
              type="button"
              aria-expanded={showAllTools}
              onClick={() => setShowAllTools((v) => !v)}
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-border bg-bg-card text-xs font-semibold text-text-primary hover:border-accent transition-colors"
            >
              {showAllTools ? (
                <>
                  Show fewer <ChevronUp className="w-4 h-4" />
                </>
              ) : (
                <>
                  Show all {PUBLIC_TOOLS.length} tools <ChevronDown className="w-4 h-4" />
                </>
              )}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {displayedTools.map((tool) => {
              const Icon = TOOL_ICONS[tool.slug] || Calculator;
              return (
                <Link
                  key={tool.slug}
                  href={tool.path}
                  className="glass-card p-5 group flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center group-hover:scale-105 transition-transform ${TOOL_ICON_CLASS}`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      {tool.badge && (
                        <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-accent/12 text-accent">
                          {tool.badge}
                        </span>
                      )}
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-text-primary group-hover:text-accent transition-colors">
                        {tool.shortTitle}
                      </h3>
                      <p className="text-xs text-text-secondary mt-1 line-clamp-2 leading-relaxed">
                        {tool.description}
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-accent">
                    Open tool
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                  </span>
                </Link>
              );
            })}
          </div>

          <button
            type="button"
            aria-expanded={showAllTools}
            onClick={() => setShowAllTools((v) => !v)}
            className="sm:hidden w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-border bg-bg-card text-xs font-semibold text-text-primary"
          >
            {showAllTools ? "Show fewer tools" : `Show all ${PUBLIC_TOOLS.length} tools`}
          </button>
        </div>
      </section>

      {/* Bento Showcase: Cloud Student Pass Workspace */}
      <section className="py-16 sm:py-20 px-4 sm:px-6 lg:px-8 border-t border-border">
        <div className="max-w-7xl mx-auto space-y-8">
          <div className="text-center max-w-2xl mx-auto">
            <p className="text-xs font-semibold text-accent mb-1.5">
              SEU Student Pass · Cloud Sync &amp; AI Studios
            </p>
            <h2 className="text-2xl sm:text-4xl font-bold text-text-primary">
              Built for SEU Students
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-6 gap-4">
            <Link
              href="/dashboard/advising"
              className="md:col-span-3 glass-card p-6 flex flex-col justify-between gap-4 group"
            >
              <div className="space-y-2.5">
                <div className="w-11 h-11 rounded-2xl bg-accent/12 text-accent flex items-center justify-center">
                  <CalendarClock className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-bold text-text-primary group-hover:text-accent transition-colors">
                  Advising Clash Solver + Multi-Screenshot OCR
                </h3>
                <p className="text-sm text-text-secondary leading-relaxed">
                  Paste UMS advising tables or upload up to 10 screenshots at once. Rank clash-free
                  routines by gaps, time window, and preferred faculty, then export PNG/PDF or save
                  to your Class Routine.
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-accent">
                Open Advising Planner <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </Link>

            <Link
              href="/dashboard/ai"
              className="md:col-span-3 glass-card p-6 flex flex-col justify-between gap-4 group"
            >
              <div className="space-y-2.5">
                <div className="w-11 h-11 rounded-2xl bg-primary/15 text-primary-light dark:text-accent flex items-center justify-center">
                  <Bot className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-bold text-text-primary group-hover:text-accent transition-colors">
                  AI Study Studio &amp; Interactive Smart Quizzes
                </h3>
                <p className="text-sm text-text-secondary leading-relaxed">
                  Gemini AI grounded in SEU academic rules, your CGPA, and your routine. Upload
                  lecture slides or PDFs to get clear explanations and generate interactive graded
                  MCQ quizzes with saved score history.
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-accent">
                Open AI Study Studio <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </Link>

            <Link
              href="/dashboard/exams"
              className="md:col-span-3 glass-card p-6 flex flex-col justify-between gap-4 group"
            >
              <div className="space-y-2.5">
                <div className="w-11 h-11 rounded-2xl bg-accent/12 text-accent flex items-center justify-center">
                  <CalendarCheck className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-bold text-text-primary group-hover:text-accent transition-colors">
                  Cloud Exam Routine + AI Screenshot Parser
                </h3>
                <p className="text-sm text-text-secondary leading-relaxed">
                  Upload up to 10 SEU exam routine screenshots at once, auto-match your Class
                  Routine, detect overlapping exam clashes and double-exam days, and export .ics
                  alarms, 2x PNG posters, and PDFs.
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-accent">
                Open Exam Routine Studio <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </Link>

            <Link
              href="/dashboard/resume"
              className="md:col-span-3 glass-card p-6 flex flex-col justify-between gap-4 group"
            >
              <div className="space-y-2.5">
                <div className="w-11 h-11 rounded-2xl bg-primary/15 text-primary-light dark:text-accent flex items-center justify-center">
                  <FileUser className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-bold text-text-primary group-hover:text-accent transition-colors">
                  Cloud ATS Resume Builder (3 PDF Templates + AI Polish)
                </h3>
                <p className="text-sm text-text-secondary leading-relaxed">
                  Autofill your SEU profile, exact cloud CGPA, and Codeforces rank in one click.
                  Polish bullets with AI, reorder sections, check ATS readiness, and export
                  selectable-text vector A4 PDFs.
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-accent">
                Open Resume Studio <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </Link>

            <Link
              href="/dashboard/bus"
              className="md:col-span-2 glass-card p-5 flex flex-col justify-between gap-4 group"
            >
              <div className="space-y-2">
                <div className="w-10 h-10 rounded-xl bg-accent/12 text-accent flex items-center justify-center">
                  <Bus className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-text-primary group-hover:text-accent transition-colors">
                  Live GPS Bus Tracker
                </h3>
                <p className="text-xs text-text-secondary leading-relaxed">
                  Real-time driver GPS shuttle locations on an interactive Dhaka map plus
                  crowdsourced student updates.
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-accent">
                Open Bus Tracker <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </Link>

            <Link
              href="/dashboard/faculty"
              className="md:col-span-2 glass-card p-5 flex flex-col justify-between gap-4 group"
            >
              <div className="space-y-2">
                <div className="w-10 h-10 rounded-xl bg-accent/12 text-accent flex items-center justify-center">
                  <Star className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-text-primary group-hover:text-accent transition-colors">
                  Live SEU Faculty Reviews
                </h3>
                <p className="text-xs text-text-secondary leading-relaxed">
                  Search every department&apos;s faculty directory and read ratings on teaching,
                  grading fairness, and helpfulness.
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-accent">
                Browse Faculty <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </Link>

            <Link
              href="/dashboard/routine"
              className="md:col-span-2 glass-card p-5 flex flex-col justify-between gap-4 group"
            >
              <div className="space-y-2">
                <div className="w-10 h-10 rounded-xl bg-accent/12 text-accent flex items-center justify-center">
                  <Clock className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-text-primary group-hover:text-accent transition-colors">
                  Class Routine + Smart Alarms
                </h3>
                <p className="text-xs text-text-secondary leading-relaxed">
                  Color-coded weekly timetable with Dhaka-timezone class reminders and sound alarms.
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-accent">
                Open Routine <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </Link>
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="py-14 sm:py-16 px-4 sm:px-6 lg:px-8 border-t border-border">
        <div className="max-w-4xl mx-auto glass-card p-5 sm:p-10 lg:p-12 text-center space-y-5">
          <GraduationCap className="w-11 h-11 text-accent mx-auto" />
          <h2 className="text-2xl sm:text-3xl font-bold text-text-primary">
            Ready to simplify your SEU semester?
          </h2>
          <p className="text-sm text-text-secondary max-w-xl mx-auto">
            Use all {PUBLIC_TOOLS.length} public tools free with no sign-in required, or activate
            the SEU Student Pass for Question Bank, UniChat, Campus Mart, Exam Routine OCR, ATS
            Resume Studio, Advising Solver, AI Study Studio, and Live Bus GPS.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-1">
            <Link
              href="/tools"
              className="px-6 py-3 rounded-2xl border border-border bg-bg-dark/60 text-sm font-semibold text-text-primary hover:border-accent transition-colors"
            >
              Browse All {PUBLIC_TOOLS.length} Free Tools
            </Link>
            <Link
              href="/register"
              className="inline-flex items-center justify-center gap-2 px-7 py-3 rounded-2xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 font-bold text-sm hover:opacity-95"
            >
              Get Student Pass <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
