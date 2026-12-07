import Link from "next/link";
import type { Metadata } from "next";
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
  Bus,
  ArrowRight,
  Sparkles,
  Lock,
} from "lucide-react";
import { PUBLIC_TOOLS, buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "SEU Student Toolkit — 11 Free Instant Tools (No Sign-In Needed)",
  description:
    "11 free instant tools for Southeast University (SEU) students: CGPA calculator, 75% attendance tracker, tuition & waiver calculator, marks target tracker, free PDF cover page generator, 8-route interactive bus map, CSE catalog & curriculum, SEU Quick Hub, blood donors, and CP leaderboard.",
  path: "/tools",
});

const ICON_BY_SLUG: Record<string, React.ComponentType<{ className?: string }>> = {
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

const CATEGORIES = ["Calculators", "Documents", "Academics", "Campus & Community"] as const;

export default function AllToolsPage() {
  return (
    <div className="space-y-10">
      <div className="text-center max-w-3xl mx-auto pt-2">
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-2xl sm:rounded-full bg-accent/10 border border-accent/25 text-xs font-medium text-accent mb-4">
          <Sparkles className="w-3.5 h-3.5 flex-shrink-0" /> Zero Sign-In Required · Works Instantly
        </span>
        <h1 className="text-3xl sm:text-5xl font-bold tracking-tight">
          The Complete <span className="gradient-text">SEU Student Toolkit</span>
        </h1>
        <p className="mt-3 text-sm sm:text-base text-text-secondary leading-relaxed">
          Every calculator, academic reference, PDF generator, and campus utility tailored for
          Southeast University—100% free on web. Sign in anytime for cloud sync, UMS OCR, AI Smart
          Quizzes, and Live Bus GPS.
        </p>
      </div>

      {CATEGORIES.map((category) => {
        const items = PUBLIC_TOOLS.filter((t) => t.category === category);
        return (
          <section key={category} className="space-y-4">
            <h2 className="text-sm font-bold uppercase tracking-wider text-text-muted">
              {category}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {items.map((tool) => {
                const Icon = ICON_BY_SLUG[tool.slug] || Calculator;
                return (
                  <Link
                    key={tool.slug}
                    href={tool.path}
                    className="glass-card p-5 group flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="w-10 h-10 rounded-xl bg-accent/12 text-accent flex items-center justify-center group-hover:scale-105 transition-transform">
                          <Icon className="w-5 h-5" />
                        </div>
                        {tool.badge && (
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-accent/15 text-accent border border-accent/25">
                            {tool.badge}
                          </span>
                        )}
                      </div>
                      <div>
                        <h3 className="text-base font-semibold text-text-primary group-hover:text-accent transition-colors">
                          {tool.shortTitle}
                        </h3>
                        <p className="text-xs text-text-secondary mt-1 leading-relaxed">
                          {tool.description}
                        </p>
                      </div>
                    </div>
                    <div className="inline-flex items-center gap-1 text-xs font-medium text-accent">
                      Open tool
                      <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        );
      })}

      {/* Cloud Studios Banner for Exam Routine & Resume Builder */}
      <section className="glass-card p-4 sm:p-8 border-accent/25 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent mb-1">
              <Lock className="w-3.5 h-3.5 flex-shrink-0" /> Free Cloud Dashboard Studios (Sign-In)
            </span>
            <h2 className="text-lg sm:text-xl font-bold text-text-primary">
              Exam Routine (AI OCR) &amp; ATS Resume Builder live in your Dashboard
            </h2>
            <p className="text-xs sm:text-sm text-text-secondary mt-1">
              Sign in for free to unlock multi-screenshot AI OCR exam parsing, conflict alerts,
              cloud-synced 3-template ATS resumes with SEU CGPA autofill, and AI bullet polishing.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
          <Link
            href="/dashboard/exams"
            className="p-3 sm:p-4 rounded-2xl bg-bg-dark/60 border border-border hover:border-accent/50 transition-all group flex items-start gap-2.5 sm:gap-3.5"
          >
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-400 flex items-center justify-center flex-shrink-0">
              <CalendarCheck className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-bold text-text-primary group-hover:text-accent transition-colors">
                Cloud Exam Routine + AI Screenshot Parser
              </h3>
              <p className="text-xs text-text-secondary mt-1 leading-relaxed">
                Upload up to 10 SEU exam routine screenshots, auto-match your Class Routine, detect
                clashes, and export .ics, 2x PNG &amp; PDF.
              </p>
            </div>
            <ArrowRight className="hidden min-[400px]:block w-4 h-4 text-accent flex-shrink-0 mt-1 group-hover:translate-x-1 transition-transform" />
          </Link>

          <Link
            href="/dashboard/resume"
            className="p-3 sm:p-4 rounded-2xl bg-bg-dark/60 border border-border hover:border-accent/50 transition-all group flex items-start gap-2.5 sm:gap-3.5"
          >
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-blue-500/15 text-blue-700 dark:text-blue-400 flex items-center justify-center flex-shrink-0">
              <FileUser className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-bold text-text-primary group-hover:text-accent transition-colors">
                Cloud ATS Resume Studio (3 Templates + AI Polish)
              </h3>
              <p className="text-xs text-text-secondary mt-1 leading-relaxed">
                Autofill your SEU profile &amp; exact cloud CGPA in 1 click, polish bullets with AI,
                and export selectable-text vector A4 PDFs.
              </p>
            </div>
            <ArrowRight className="hidden min-[400px]:block w-4 h-4 text-accent flex-shrink-0 mt-1 group-hover:translate-x-1 transition-transform" />
          </Link>
        </div>
      </section>
    </div>
  );
}
