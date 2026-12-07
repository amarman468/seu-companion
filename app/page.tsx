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
} from "lucide-react";
import { PublicNavbar } from "@/components/PublicNavbar";
import { PUBLIC_TOOLS } from "@/lib/seo";

const TOOL_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  cgpa: Calculator,
  attendance: Percent,
  tuition: Wallet,
  marks: Target,
  "cover-page": FileSpreadsheet,
  resume: FileUser,
  "course-catalog": Library,
  curriculum: GraduationCap,
  "exam-routine": CalendarCheck,
  "seu-hub": Compass,
  "blood-donors": Droplets,
  "cp-leaderboard": Trophy,
};

const TOOL_ACCENTS: Record<string, string> = {
  cgpa: "text-emerald-400 bg-emerald-500/15",
  attendance: "text-blue-400 bg-blue-500/15",
  tuition: "text-amber-400 bg-amber-500/15",
  marks: "text-rose-400 bg-rose-500/15",
  "cover-page": "text-violet-400 bg-violet-500/15",
  resume: "text-cyan-400 bg-cyan-500/15",
  "course-catalog": "text-indigo-400 bg-indigo-500/15",
  curriculum: "text-teal-400 bg-teal-500/15",
  "exam-routine": "text-orange-400 bg-orange-500/15",
  "seu-hub": "text-sky-400 bg-sky-500/15",
  "blood-donors": "text-red-400 bg-red-500/15",
  "cp-leaderboard": "text-yellow-400 bg-yellow-500/15",
};

export default function LandingPage() {
  const [showAllTools, setShowAllTools] = useState(false);
  const displayedTools = showAllTools ? PUBLIC_TOOLS : PUBLIC_TOOLS.slice(0, 8);

  return (
    <div className="relative min-h-dvh flex flex-col overflow-x-clip bg-bg-dark text-text-primary">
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
                SEU
              </span>
              <span>12+ Free Instant Web Tools · 318 Faculty · 100% Free</span>
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.08]">
              Your SEU semester,{" "}
              <span className="gradient-text">sorted.</span>
            </h1>

            <p className="text-base sm:text-lg text-text-secondary max-w-2xl mx-auto lg:mx-0 leading-relaxed">
              CGPA &amp; 75% attendance calculators, tuition waiver estimator, cover page &amp; ATS
              resume PDF makers, CSE curriculum, multi-screenshot UMS OCR, AI Smart Quizzes, and
              live GPS bus tracking—all in one place for Southeast University students.
            </p>

            <div className="flex flex-col sm:flex-row gap-3 justify-center lg:justify-start pt-1">
              <a
                href="#features"
                className="group inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-gradient-to-r from-accent to-accent-glow text-slate-950 font-bold text-sm sm:text-base hover:shadow-xl hover:shadow-accent/25 transition-all hover:-translate-y-0.5"
              >
                Use Free Web Tools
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
                <CheckCircle2 className="w-3.5 h-3.5 text-success" /> Zero login for calculators
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-success" /> Official SEU UGC 4.00 scale
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-success" /> Light &amp; Dark modes
              </span>
            </div>
          </motion.div>

          {/* Right Live Interactive Preview Wall */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.1 }}
            className="lg:col-span-5"
          >
            <div className="glass-card p-5 space-y-4 border-border-hover shadow-2xl">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-primary-light to-accent flex items-center justify-center">
                    <GraduationCap className="w-4 h-4 text-white" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-text-primary">SEU Student Snapshot</p>
                    <p className="text-[11px] text-text-muted">Click any widget to launch tool</p>
                  </div>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-success/15 text-success font-semibold">
                  LIVE WEB
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Link
                  href="/tools/cgpa"
                  className="p-3.5 rounded-xl bg-bg-dark/60 border border-border hover:border-accent/50 transition-colors"
                >
                  <p className="text-[10px] uppercase tracking-wider text-text-muted font-semibold">
                    Cumulative CGPA
                  </p>
                  <p className="text-2xl font-extrabold gradient-text mt-1">3.78</p>
                  <p className="text-[11px] text-emerald-400 mt-0.5">A · Excellent</p>
                </Link>

                <Link
                  href="/tools/attendance"
                  className="p-3.5 rounded-xl bg-bg-dark/60 border border-border hover:border-accent/50 transition-colors"
                >
                  <p className="text-[10px] uppercase tracking-wider text-text-muted font-semibold">
                    Attendance
                  </p>
                  <p className="text-2xl font-extrabold text-text-primary mt-1">86%</p>
                  <p className="text-[11px] text-blue-400 mt-0.5">Can skip 3 classes</p>
                </Link>

                <Link
                  href="/tools/marks"
                  className="p-3.5 rounded-xl bg-bg-dark/60 border border-border hover:border-accent/50 transition-colors"
                >
                  <p className="text-[10px] uppercase tracking-wider text-text-muted font-semibold">
                    Final Target (A+)
                  </p>
                  <p className="text-xl font-extrabold text-text-primary mt-1">20 / 30</p>
                  <p className="text-[11px] text-rose-400 mt-0.5">CSE261 · Achievable</p>
                </Link>

                <Link
                  href="/tools/tuition"
                  className="p-3.5 rounded-xl bg-bg-dark/60 border border-border hover:border-accent/50 transition-colors"
                >
                  <p className="text-[10px] uppercase tracking-wider text-text-muted font-semibold">
                    1st Installment
                  </p>
                  <p className="text-xl font-extrabold text-text-primary mt-1">৳22,400</p>
                  <p className="text-[11px] text-amber-400 mt-0.5">25% Waiver Applied</p>
                </Link>
              </div>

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
                No Sign-In Needed
              </p>
              <h2 className="text-2xl sm:text-4xl font-bold">The SEU Student Toolkit</h2>
              <p className="text-sm text-text-secondary mt-2 max-w-xl">
                Calculators, PDF generators, CSE catalog &amp; curriculum, and campus utilities—set
                up specifically for Southeast University.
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
                <div className="w-11 h-11 rounded-2xl bg-amber-500/15 text-amber-400 flex items-center justify-center">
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
                <div className="w-11 h-11 rounded-2xl bg-violet-500/15 text-violet-400 flex items-center justify-center">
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
              href="/dashboard/bus"
              className="md:col-span-2 glass-card p-5 space-y-2 group"
            >
              <div className="w-10 h-10 rounded-xl bg-cyan-500/15 text-cyan-400 flex items-center justify-center">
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

            <Link
              href="/dashboard/faculty"
              className="md:col-span-2 glass-card p-5 space-y-2 group"
            >
              <div className="w-10 h-10 rounded-xl bg-pink-500/15 text-pink-400 flex items-center justify-center">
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

            <Link
              href="/dashboard/routine"
              className="md:col-span-2 glass-card p-5 space-y-2 group"
            >
              <div className="w-10 h-10 rounded-xl bg-blue-500/15 text-blue-400 flex items-center justify-center">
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

      {/* Final CTA */}
      <section className="py-16 px-4 sm:px-6 lg:px-8">
        <div className="max-w-4xl mx-auto glass-card p-8 sm:p-12 text-center space-y-5">
          <GraduationCap className="w-11 h-11 text-accent mx-auto" />
          <h2 className="text-2xl sm:text-3xl font-bold">
            Ready to simplify your <span className="gradient-text">SEU semester</span>?
          </h2>
          <p className="text-sm text-text-secondary max-w-xl mx-auto">
            Start using any of the 12+ public tools immediately, or create a free account to sync
            your routine, CGPA, quizzes, and forum posts across devices.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-1">
            <Link
              href="/tools"
              className="px-6 py-3 rounded-2xl border border-border bg-bg-dark/60 text-sm font-semibold text-text-primary hover:border-accent transition-colors"
            >
              Browse All Tools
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

      {/* Footer */}
      <footer className="mt-auto py-8 pb-safe border-t border-border px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-primary-light to-accent flex items-center justify-center">
              <GraduationCap className="w-4 h-4 text-white" />
            </div>
            <span className="text-sm font-semibold">
              SEU <span className="gradient-text">Companion</span>
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-text-muted">
            <Link href="/tools" className="hover:text-text-primary">Tools</Link>
            <Link href="/tools/course-catalog" className="hover:text-text-primary">Catalog</Link>
            <Link href="/tools/curriculum" className="hover:text-text-primary">Curriculum</Link>
            <Link href="/tools/seu-hub" className="hover:text-text-primary">SEU Hub</Link>
            <Link href="/tools/blood-donors" className="hover:text-text-primary">Blood Bank</Link>
            <Link href="/tools/cp-leaderboard" className="hover:text-text-primary">CP Rank</Link>
          </div>
          <p className="text-xs text-text-muted" suppressHydrationWarning>
            © {new Date().getFullYear()} SEU Companion · Southeast University, Dhaka
          </p>
        </div>
      </footer>
    </div>
  );
}
