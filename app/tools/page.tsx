import Link from "next/link";
import type { Metadata } from "next";
import {
  Calculator,
  Percent,
  Wallet,
  Target,
  FileSpreadsheet,
  Library,
  GraduationCap,
  Compass,
  Droplets,
  Trophy,
  Bus,
  Code2,
  Rocket,
  Building2,
  ArrowRight,
  Layers,
} from "lucide-react";
import { PUBLIC_TOOLS, buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "SEU Student Toolkit — 14 Free Instant Tools (No Sign-In Needed)",
  description:
    "14 free instant tools for Southeast University (SEU) students: CGPA calculator, 75% attendance tracker, tuition & waiver calculator, marks target tracker, free PDF cover page generator, instant CodeShare, Hackathon Tracker BD, SEU Campus Guide & Prayer Times, 8-route interactive bus map, all-department course catalog & 20 curricula, SEU Quick Hub, blood donors, and CP leaderboard.",
  path: "/tools",
});

const ICON_BY_SLUG: Record<string, React.ComponentType<{ className?: string }>> = {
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

const CATEGORIES = ["Calculators", "Documents", "Academics", "Campus & Community"] as const;

export default function AllToolsPage() {
  return (
    <div className="space-y-10">
      <div className="text-center max-w-3xl mx-auto pt-2">
        <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent mb-3">
          <Layers className="w-3.5 h-3.5 flex-shrink-0" /> Zero sign-in required · Works instantly
        </p>
        <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-text-primary">
          SEU Student Toolkit
        </h1>
        <p className="mt-3 text-sm sm:text-base text-text-secondary leading-relaxed">
          All {PUBLIC_TOOLS.length} calculators, academic references, PDF cover pages, CodeShare,
          Hackathon Tracker, and campus utilities built for Southeast University, free on web with
          no login. Activate the Student Dashboard Pass anytime for Question Bank, UniChat, Campus
          Mart, cloud sync, UMS OCR, AI Smart Quizzes, and Live Bus GPS.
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
                          <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-accent/12 text-accent">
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
