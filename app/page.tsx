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
  Sparkles,
  CalendarClock,
  Bot,
  Bus,
  Star,
  Clock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  HelpCircle,
} from "lucide-react";
import { PublicNavbar } from "@/components/PublicNavbar";
import { SiteFooter } from "@/components/SiteFooter";
import { PUBLIC_TOOLS } from "@/lib/seo";
import { calculateAttendance, calculateSeuTuition } from "@/lib/academic-tools";

const TOOL_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  cgpa: Calculator,
  attendance: Percent,
  tuition: Wallet,
  marks: Target,
  "cover-page": FileSpreadsheet,
  "course-catalog": Library,
  curriculum: GraduationCap,
  bus: Bus,
  "seu-hub": Compass,
  "blood-donors": Droplets,
  "cp-leaderboard": Trophy,
};

const TOOL_ACCENTS: Record<string, string> = {
  cgpa: "text-emerald-700 dark:text-emerald-400 bg-emerald-500/15",
  attendance: "text-blue-700 dark:text-blue-400 bg-blue-500/15",
  tuition: "text-amber-700 dark:text-amber-400 bg-amber-500/15",
  marks: "text-rose-700 dark:text-rose-400 bg-rose-500/15",
  "cover-page": "text-violet-700 dark:text-violet-400 bg-violet-500/15",
  "course-catalog": "text-indigo-700 dark:text-indigo-400 bg-indigo-500/15",
  curriculum: "text-teal-700 dark:text-teal-400 bg-teal-500/15",
  bus: "text-sky-700 dark:text-sky-400 bg-sky-500/15",
  "seu-hub": "text-blue-700 dark:text-sky-400 bg-sky-500/15",
  "blood-donors": "text-red-700 dark:text-red-400 bg-red-500/15",
  "cp-leaderboard": "text-amber-700 dark:text-yellow-400 bg-yellow-500/15",
};

const FAQ_ITEMS = [
  {
    q: "Is SEU Companion really 100% free — including PDF downloads?",
    a: "Yes. Unlike paid campus portals, every PDF export (Cover Page Generator, ATS Resume Builder, Exam Routine PNG/PDF), unlimited Marks Tracker courses, Bus Route Map, and AI assistant are 100% free with zero paywalls or watermarks.",
  },
  {
    q: "What grading scale does Southeast University (SEU) use?",
    a: "SEU follows the official Bangladesh UGC 4.00 grading scale: A+ (80-100%, 4.00), A (75-79%, 3.75), A- (70-74%, 3.50), B+ (65-69%, 3.25), B (60-64%, 3.00), B- (55-59%, 2.75), C+ (50-54%, 2.50), C (45-49%, 2.25), D (40-44%, 2.00), and F (<40%, 0.00). Minimum good standing CGPA is 2.00.",
  },
  {
    q: "How does SEU's 75% attendance requirement work?",
    a: "Students need at least 75% attendance in each course to sit for final examinations. Our Attendance Calculator computes both how many classes you can safely skip and how many consecutive classes you need to attend to recover 75%.",
  },
  {
    q: "How are SEU tuition waivers and 40/30/30 installments calculated?",
    a: "Waivers apply to base credit tuition only (not lab or bus fees) and generally require at least 12 registered credits. SEU computes the 40% and 30% installment ceilings on the gross bill first, meaning waivers reduce your 3rd installment first.",
  },
  {
    q: "How are blood donor phone numbers kept safe from scrapers?",
    a: "Donor phone numbers are masked server-side before the page loads and are never exposed in public HTML. Revealing a number requires passing a rate-limited, server-signed human verification check.",
  },
];

const FAQ_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQ_ITEMS.map((item) => ({
    "@type": "Question",
    name: item.q,
    acceptedAnswer: {
      "@type": "Answer",
      text: item.a,
    },
  })),
};

export default function LandingPage() {
  const [showAllTools, setShowAllTools] = useState(false);
  const [demoTab, setDemoTab] = useState<"attendance" | "tuition" | "snapshot">("attendance");
  const [demoAttended, setDemoAttended] = useState(19);
  const [demoTotal, setDemoTotal] = useState(22);
  const [demoWaiver, setDemoWaiver] = useState(25);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const displayedTools = showAllTools ? PUBLIC_TOOLS : PUBLIC_TOOLS.slice(0, 8);
  const demoAtt = calculateAttendance(demoAttended, demoTotal, 75);
  const demoBill = calculateSeuTuition({
    perCreditFee: 4500,
    totalCredits: 12,
    labFee: 2000,
    waiverPercent: demoWaiver,
    busFee: 0,
  });

  return (
    <div className="relative min-h-dvh flex flex-col overflow-x-clip bg-bg-dark text-text-primary">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(FAQ_JSON_LD) }}
      />

      {/* Subtle ambient background */}
      <div className="fixed inset-0 -z-10 overflow-hidden pointer-events-none">
        <div className="absolute -top-[35%] -left-[15%] w-[560px] h-[560px] rounded-full bg-primary/12 blur-[128px]" />
        <div className="absolute -bottom-[20%] -right-[15%] w-[480px] h-[480px] rounded-full bg-accent/10 blur-[128px]" />
      </div>

      <PublicNavbar />

      {/* Hero Section */}
      <section className="pt-24 sm:pt-32 pb-16 sm:pb-24 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Copy */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="lg:col-span-7 space-y-6 text-center lg:text-left"
          >
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full glass text-xs font-medium text-text-secondary">
              <span className="px-2 py-0.5 rounded-full bg-accent text-slate-950 font-bold text-[10px]">
                100% FREE
              </span>
              <span>11 Instant Web Tools · Zero Paywalls · Cloud Synced</span>
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.06]">
              Your SEU semester,{" "}
              <span className="gradient-text">sorted.</span>
            </h1>

            <p className="text-base sm:text-lg text-text-secondary max-w-2xl mx-auto lg:mx-0 leading-relaxed">
              CGPA &amp; 75% attendance calculators, tuition waiver estimator, free vector PDF cover
              page &amp; ATS resume makers, 8-route interactive bus map, CSE curriculum, UMS
              screenshot OCR, AI Smart Quizzes, and live bus GPS—built for Southeast University.
            </p>

            <div className="flex flex-col sm:flex-row gap-3 justify-center lg:justify-start pt-1">
              <a
                href="#features"
                className="group inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-gradient-to-r from-accent to-accent-glow text-slate-950 font-bold text-sm sm:text-base hover:shadow-xl hover:shadow-accent/25 transition-all hover:-translate-y-0.5"
              >
                Explore 11 Free Tools
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </a>
              <Link
                href="/register"
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl glass text-text-primary font-semibold text-sm sm:text-base hover:border-border-hover transition-all"
              >
                <Sparkles className="w-4 h-4 text-accent" />
                Create Free Account
              </Link>
            </div>

            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-6 gap-y-2 text-xs text-text-muted pt-2">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-success" /> Free direct PDF &amp; PNG exports
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-success" /> Official SEU UGC 4.00 scale
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-success" /> Free guest AI assistant
              </span>
            </div>
          </motion.div>

          {/* Right Live Interactive Mini-Widget Playground */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.1 }}
            className="lg:col-span-5"
          >
            <div className="glass-card p-5 space-y-4 border-border-hover shadow-2xl">
              <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-primary-light to-accent flex items-center justify-center flex-shrink-0">
                    <GraduationCap className="w-4 h-4 text-white" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-text-primary truncate">Try Live Right Here</p>
                    <p className="text-[11px] text-text-muted truncate">Interactive SEU preview</p>
                  </div>
                </div>
                <div className="inline-flex rounded-lg border border-border bg-bg-dark/60 p-0.5 text-[11px]">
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
                      onClick={() => setDemoTab(t.key)}
                      className={`px-2 py-1 rounded-md font-semibold transition-colors ${
                        demoTab === t.key
                          ? "bg-accent text-slate-950"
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
                  <div className="flex items-baseline justify-between">
                    <div>
                      <p className="text-[11px] uppercase tracking-wider text-text-muted font-semibold">
                        SEU 75% Attendance Check
                      </p>
                      <p className="text-3xl font-extrabold font-mono tabular-nums mt-0.5">
                        {demoAtt.percentage.toFixed(1)}%
                      </p>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-bold ${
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
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-primary/15 border border-primary/25 text-xs font-bold text-accent hover:bg-primary/20 transition-colors"
                  >
                    Open Full Multi-Course Tracker <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              )}

              {demoTab === "tuition" && (
                <div className="space-y-3.5">
                  <div className="flex items-baseline justify-between">
                    <div>
                      <p className="text-[11px] uppercase tracking-wider text-text-muted font-semibold">
                        CSE 12-Credit Semester Total
                      </p>
                      <p className="text-3xl font-extrabold font-mono tabular-nums gradient-text mt-0.5">
                        ৳{demoBill.netTotal.toLocaleString("en-US")}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-success/15 text-success">
                      {demoWaiver}% Waiver
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {[0, 20, 25, 50, 75, 100].map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => setDemoWaiver(w)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold border transition-colors ${
                          demoWaiver === w
                            ? "bg-accent text-slate-950 border-accent"
                            : "border-border text-text-secondary hover:text-text-primary"
                        }`}
                      >
                        {w}%
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center font-mono tabular-nums text-xs">
                    <div className="p-2 rounded-xl bg-bg-dark/60 border border-border">
                      <p className="text-[10px] text-text-muted">1st (40%)</p>
                      <p className="font-bold text-accent">
                        ৳{Math.round(demoBill.installments.first).toLocaleString()}
                      </p>
                    </div>
                    <div className="p-2 rounded-xl bg-bg-dark/60 border border-border">
                      <p className="text-[10px] text-text-muted">2nd (30%)</p>
                      <p className="font-bold text-text-primary">
                        ৳{Math.round(demoBill.installments.second).toLocaleString()}
                      </p>
                    </div>
                    <div className="p-2 rounded-xl bg-bg-dark/60 border border-border">
                      <p className="text-[10px] text-text-muted">3rd</p>
                      <p className="font-bold text-text-primary">
                        ৳{Math.round(demoBill.installments.third).toLocaleString()}
                      </p>
                    </div>
                  </div>

                  <Link
                    href="/tools/tuition"
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-primary/15 border border-primary/25 text-xs font-bold text-accent hover:bg-primary/20 transition-colors"
                  >
                    Customize Credits &amp; Bus Fee <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              )}

              {demoTab === "snapshot" && (
                <div className="grid grid-cols-2 gap-3">
                  <Link
                    href="/tools/cgpa"
                    className="p-3.5 rounded-xl bg-bg-dark/60 border border-border hover:border-accent/50 transition-colors"
                  >
                    <p className="text-[10px] uppercase tracking-wider text-text-muted font-semibold">
                      Cumulative CGPA
                    </p>
                    <p className="text-2xl font-extrabold font-mono tabular-nums gradient-text mt-1">
                      3.78
                    </p>
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-0.5">
                      A · Excellent
                    </p>
                  </Link>

                  <Link
                    href="/tools/bus"
                    className="p-3.5 rounded-xl bg-bg-dark/60 border border-border hover:border-accent/50 transition-colors"
                  >
                    <p className="text-[10px] uppercase tracking-wider text-text-muted font-semibold">
                      Shuttle Map
                    </p>
                    <p className="text-2xl font-extrabold font-mono tabular-nums text-text-primary mt-1">
                      8 Routes
                    </p>
                    <p className="text-[11px] text-blue-700 dark:text-blue-400 mt-0.5">
                      Dhaka → Tejgaon
                    </p>
                  </Link>

                  <Link
                    href="/tools/cover-page"
                    className="p-3.5 rounded-xl bg-bg-dark/60 border border-border hover:border-accent/50 transition-colors"
                  >
                    <p className="text-[10px] uppercase tracking-wider text-text-muted font-semibold">
                      Cover Page PDF
                    </p>
                    <p className="text-xl font-extrabold text-text-primary mt-1">4 Styles</p>
                    <p className="text-[11px] text-violet-700 dark:text-violet-400 mt-0.5">
                      318 Faculty Autofill
                    </p>
                  </Link>

                  <Link
                    href="/dashboard/resume"
                    className="p-3.5 rounded-xl bg-bg-dark/60 border border-border hover:border-accent/50 transition-colors"
                  >
                    <p className="text-[10px] uppercase tracking-wider text-text-muted font-semibold">
                      Cloud ATS Resume
                    </p>
                    <p className="text-xl font-extrabold text-text-primary mt-1">3 Templates</p>
                    <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-0.5">
                      AI Polish &amp; Vector PDF
                    </p>
                  </Link>
                </div>
              )}

              <div className="p-3.5 rounded-xl bg-primary/10 border border-primary/25 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-text-primary truncate">
                    Advising Solver + Multi-Screenshot UMS OCR
                  </p>
                  <p className="text-[11px] text-text-secondary truncate">
                    Upload up to 10 UMS screenshots to build clash-free routines
                  </p>
                </div>
                <Link
                  href="/dashboard/advising"
                  className="px-3 py-1.5 rounded-lg bg-accent text-slate-950 text-xs font-bold flex-shrink-0"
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
              <p className="text-xs font-bold uppercase tracking-widest text-accent mb-2">
                No Sign-In Needed · Zero Paywalls
              </p>
              <h2 className="text-2xl sm:text-4xl font-bold">The SEU Student Toolkit</h2>
              <p className="text-sm text-text-secondary mt-2 max-w-xl">
                11 instant calculators, cover page PDF generator, 8-route bus map, CSE catalog &amp;
                curriculum, and campus utilities—engineered specifically for Southeast University.
              </p>
            </div>
            <button
              type="button"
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

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {displayedTools.map((tool) => {
              const Icon = TOOL_ICONS[tool.slug] || Calculator;
              const accentCls = TOOL_ACCENTS[tool.slug] || "text-accent bg-accent/15";
              return (
                <Link
                  key={tool.slug}
                  href={tool.path}
                  className="glass-card p-5 group flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center group-hover:scale-105 transition-transform ${accentCls}`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      {tool.badge && (
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-accent/15 text-accent">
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
                    Launch
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                  </span>
                </Link>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setShowAllTools((v) => !v)}
            className="sm:hidden w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-border bg-bg-card text-xs font-semibold text-text-primary"
          >
            {showAllTools ? "Show fewer tools" : `Show all ${PUBLIC_TOOLS.length} tools`}
          </button>
        </div>
      </section>

      {/* Bento Showcase: Authenticated Superpowers */}
      <section className="py-16 sm:py-20 px-4 sm:px-6 lg:px-8 border-t border-border">
        <div className="max-w-7xl mx-auto space-y-8">
          <div className="text-center max-w-2xl mx-auto">
            <p className="text-xs font-bold uppercase tracking-widest text-accent mb-2">
              Free Account Unlocks Cloud Sync &amp; AI
            </p>
            <h2 className="text-2xl sm:text-4xl font-bold">
              Built Stronger for <span className="gradient-text">SEU Students</span>
            </h2>
          </div>

          <div className="grid md:grid-cols-6 gap-4">
            <Link
              href="/dashboard/advising"
              className="md:col-span-3 glass-card p-6 flex flex-col justify-between gap-4 group"
            >
              <div className="space-y-2.5">
                <div className="w-11 h-11 rounded-2xl bg-amber-500/15 text-amber-700 dark:text-amber-400 flex items-center justify-center">
                  <CalendarClock className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-bold text-text-primary group-hover:text-accent transition-colors">
                  Advising Clash Solver + Multi-Screenshot OCR
                </h3>
                <p className="text-sm text-text-secondary leading-relaxed">
                  Paste UMS advising tables or upload up to 10 screenshots at once. Rank clash-free
                  routines by gaps, morning/afternoon preference, and favourite faculty—then export
                  PNG/PDF or save straight to your Class Routine.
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
                <div className="w-11 h-11 rounded-2xl bg-violet-500/15 text-violet-700 dark:text-violet-400 flex items-center justify-center">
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
                Launch AI Study Studio <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </Link>

            <Link
              href="/dashboard/exams"
              className="md:col-span-3 glass-card p-6 flex flex-col justify-between gap-4 group"
            >
              <div className="space-y-2.5">
                <div className="w-11 h-11 rounded-2xl bg-orange-500/15 text-orange-700 dark:text-orange-400 flex items-center justify-center">
                  <CalendarCheck className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-bold text-text-primary group-hover:text-accent transition-colors">
                  Cloud Exam Routine + AI Screenshot Parser
                </h3>
                <p className="text-sm text-text-secondary leading-relaxed">
                  Upload up to 10 SEU exam routine screenshots at once, auto-match your Class
                  Routine, detect overlapping exam clashes &amp; double-exam days, and export .ics
                  alarms, 2x PNG posters &amp; PDFs.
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
                <div className="w-11 h-11 rounded-2xl bg-sky-500/15 text-sky-700 dark:text-sky-400 flex items-center justify-center">
                  <FileUser className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-bold text-text-primary group-hover:text-accent transition-colors">
                  Cloud ATS Resume Builder (3 PDF Templates + AI Polish)
                </h3>
                <p className="text-sm text-text-secondary leading-relaxed">
                  Autofill your SEU profile, exact cloud CGPA, and Codeforces rank in 1 click.
                  Polish bullets with AI, reorder sections, check ATS readiness, and export true
                  selectable-text vector A4 PDFs.
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-accent">
                Open Resume Studio <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </Link>

            <Link href="/dashboard/bus" className="md:col-span-2 glass-card p-5 space-y-2 group">
              <div className="w-10 h-10 rounded-xl bg-cyan-500/15 text-cyan-700 dark:text-cyan-400 flex items-center justify-center">
                <Bus className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-text-primary group-hover:text-accent transition-colors">
                Live GPS Bus Tracker
              </h3>
              <p className="text-xs text-text-secondary leading-relaxed">
                Real-time driver GPS shuttle locations on an interactive Dhaka map plus crowdsourced
                student updates.
              </p>
            </Link>

            <Link href="/dashboard/faculty" className="md:col-span-2 glass-card p-5 space-y-2 group">
              <div className="w-10 h-10 rounded-xl bg-pink-500/15 text-pink-700 dark:text-pink-400 flex items-center justify-center">
                <Star className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-text-primary group-hover:text-accent transition-colors">
                318 SEU Faculty Reviews
              </h3>
              <p className="text-xs text-text-secondary leading-relaxed">
                Search every department&apos;s faculty directory and read ratings on teaching,
                grading fairness, and helpfulness.
              </p>
            </Link>

            <Link href="/dashboard/routine" className="md:col-span-2 glass-card p-5 space-y-2 group">
              <div className="w-10 h-10 rounded-xl bg-blue-500/15 text-blue-700 dark:text-blue-400 flex items-center justify-center">
                <Clock className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-text-primary group-hover:text-accent transition-colors">
                Class Routine + Smart Alarms
              </h3>
              <p className="text-xs text-text-secondary leading-relaxed">
                Color-coded weekly timetable with Dhaka-timezone class reminders and sound alarms.
              </p>
            </Link>
          </div>
        </div>
      </section>

      {/* SEU Student FAQ Accordion */}
      <section className="py-16 px-4 sm:px-6 lg:px-8 border-t border-border">
        <div className="max-w-3xl mx-auto space-y-6">
          <div className="text-center space-y-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-accent">
              <HelpCircle className="w-3.5 h-3.5" /> Quick Answers
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold">Frequently Asked Questions</h2>
          </div>

          <div className="space-y-2.5">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q} className="glass-card overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    aria-expanded={isOpen}
                    className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left"
                  >
                    <span className="text-sm font-semibold text-text-primary">{item.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-text-muted flex-shrink-0 transition-transform ${
                        isOpen ? "rotate-180 text-accent" : ""
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4 text-xs sm:text-sm text-text-secondary leading-relaxed border-t border-border/60 pt-3">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="py-16 px-4 sm:px-6 lg:px-8">
        <div className="max-w-4xl mx-auto glass-card p-8 sm:p-12 text-center space-y-5">
          <GraduationCap className="w-11 h-11 text-accent mx-auto" />
          <h2 className="text-2xl sm:text-3xl font-bold">
            Ready to simplify your <span className="gradient-text">SEU semester</span>?
          </h2>
          <p className="text-sm text-text-secondary max-w-xl mx-auto">
            Start using any of the 11 public tools immediately, or create a free account to unlock
            Cloud Exam Routine AI OCR, ATS Resume Studio, Advising Solver, CGPA &amp; quizzes across
            devices.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-1">
            <Link
              href="/tools"
              className="px-6 py-3 rounded-2xl border border-border bg-bg-dark/60 text-sm font-semibold text-text-primary hover:border-accent transition-colors"
            >
              Browse All 11 Tools
            </Link>
            <Link
              href="/register"
              className="inline-flex items-center justify-center gap-2 px-7 py-3 rounded-2xl bg-gradient-to-r from-accent to-accent-glow text-slate-950 font-bold text-sm hover:opacity-95"
            >
              Create Free Account <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
