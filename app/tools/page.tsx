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
} from "lucide-react";
import { PUBLIC_TOOLS } from "@/lib/seo";
import { SITE_URL } from "@/lib/constants";

export const metadata: Metadata = {
  title: "SEU Student Toolkit — 13 Free Tools (No Sign-In Needed)",
  description:
    "13 free instant tools for Southeast University (SEU) students: CGPA calculator, 75% attendance tracker, tuition & waiver calculator, marks target tracker, free PDF cover page & ATS resume builders, 8-route interactive bus map, CSE catalog & curriculum, exam routine, blood donors, and CP leaderboard.",
  alternates: { canonical: "/tools" },
  openGraph: {
    title: "SEU Student Toolkit | SEU Companion",
    description: "13 free Southeast University student tools—zero paywalls, no sign-in required.",
    url: `${SITE_URL}/tools`,
  },
};

const ICON_BY_SLUG: Record<string, React.ComponentType<{ className?: string }>> = {
  cgpa: Calculator,
  attendance: Percent,
  tuition: Wallet,
  marks: Target,
  "cover-page": FileSpreadsheet,
  resume: FileUser,
  "course-catalog": Library,
  curriculum: GraduationCap,
  "exam-routine": CalendarCheck,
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
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-accent/10 border border-accent/25 text-xs font-medium text-accent mb-4">
          <Sparkles className="w-3.5 h-3.5" /> Zero Sign-In Required · Works Instantly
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
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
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
    </div>
  );
}
