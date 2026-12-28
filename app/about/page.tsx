import type { Metadata } from "next";
import Link from "next/link";
import { GraduationCap, ShieldCheck, Layers, KeyRound, ArrowRight, Info } from "lucide-react";
import { PublicNavbar } from "@/components/PublicNavbar";
import { SiteFooter } from "@/components/SiteFooter";
import { PUBLIC_TOOLS, buildPageMetadata } from "@/lib/seo";
import { getLiveAppSettings, getLiveUiConfig } from "@/lib/site-config";
import type { FeatureFlagKey } from "@/lib/site-config-types";

export const metadata: Metadata = buildPageMetadata({
  title: "About SEU Companion",
  description: `Learn about SEU Companion — the student-built academic & campus platform for Southeast University (SEU), Dhaka, with ${PUBLIC_TOOLS.length} free public tools and a Cloud Student Pass.`,
  path: "/about",
});

const TOOL_FEATURE_FLAGS: Partial<Record<string, FeatureFlagKey>> = {
  "blood-donors": "bloodDonors",
  "cp-leaderboard": "cpLeaderboard",
  codeshare: "codeShare",
};

export default async function AboutPage() {
  const [ui, appSettings] = await Promise.all([
    getLiveUiConfig(),
    getLiveAppSettings(),
  ]);
  const hiddenSlugs = new Set(ui.modules.toolsHub.hiddenToolSlugs);
  const visibleToolCount = PUBLIC_TOOLS.filter((tool) => {
    if (hiddenSlugs.has(tool.slug)) return false;
    if (ui.pageOverrides[tool.path]?.isHiddenInNav) return false;
    const flag = TOOL_FEATURE_FLAGS[tool.slug];
    if (flag && appSettings.features[flag] === false) return false;
    return true;
  }).length;

  const aboutPillars = [
    {
      icon: Layers,
      iconAccent: "from-amber-400 to-amber-500",
      title: `${visibleToolCount} Free Public ${visibleToolCount === 1 ? "Tool" : "Tools"}`,
      desc: "CGPA, 75% attendance, tuition estimator, marks target, cover page PDFs, CodeShare, BD Hackathon Tracker, SEU Quick Hub & Campus Guide, bus map, and 20 curricula—always free with no login.",
    },
    {
      icon: ShieldCheck,
      iconAccent: "from-emerald-400 to-teal-500",
      title: "Privacy-First",
      desc: "Public calculators run locally with zero login; blood donor phone numbers are protected behind server-verified human checks.",
    },
    {
      icon: KeyRound,
      iconAccent: "from-indigo-400 to-violet-500",
      title: "SEU Student Pass",
      desc: "Activate a Student Pass via bKash, Nagad, or Access Code for cloud sync, 10-screenshot UMS OCR, AI Study Studio, Campus To-Let, live bus GPS, and ATS resumes.",
    },
  ] as const;

  return (
    <div className="relative isolate min-h-dvh flex flex-col bg-bg-dark text-text-primary">
      <div
        aria-hidden="true"
        className="no-print pointer-events-none fixed inset-x-0 top-0 h-72 -z-10 bg-[radial-gradient(ellipse_at_top,color-mix(in_srgb,var(--brand-accent)_6%,transparent),transparent_70%)]"
      />
      <PublicNavbar />
      <main
        id="main-content"
        className="flex-1 pt-[calc(5.25rem+env(safe-area-inset-top,0px))] sm:pt-[calc(6rem+env(safe-area-inset-top,0px))] pb-16 sm:pb-20 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto w-full space-y-6"
      >
        {/* Studio Header Surface */}
        <header className="studio-surface overflow-hidden">
          <div className="p-5 sm:p-7 space-y-4">
            <div className="flex items-start sm:items-center gap-3.5">
              <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-500 text-slate-950 flex items-center justify-center flex-shrink-0 shadow-sm">
                <GraduationCap className="w-5 h-5 sm:w-6 sm:h-6" />
              </div>
              <div className="min-w-0 space-y-1">
                <span className="studio-pill border-accent/25 bg-accent/10 text-accent">
                  Built by SEU students, for SEU students
                </span>
                <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-text-primary leading-tight">
                  About SEU Companion
                </h1>
              </div>
            </div>
            <p className="text-sm sm:text-[15px] text-text-secondary leading-relaxed max-w-3xl">
              SEU Companion is an independent, student-built web platform created to simplify daily
              academic life at Southeast University (Permanent Campus, Tejgaon, Dhaka). All{" "}
              <span className="font-mono tabular-nums font-semibold text-text-primary">
                {visibleToolCount}
              </span>{" "}
              core calculators, cover page PDFs, CodeShare, SEU Quick Hub &amp; Campus Guide, bus
              maps, and academic references stay free without sign-in, supported by the SEU Student
              Dashboard Pass.
            </p>
          </div>
        </header>

        {/* Core Pillars */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {aboutPillars.map((item) => (
            <div key={item.title} className="studio-card p-5 space-y-3">
              <div
                className={`w-10 h-10 rounded-xl bg-gradient-to-br ${item.iconAccent} text-slate-950 flex items-center justify-center shadow-xs`}
              >
                <item.icon className="w-5 h-5" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-sm font-bold text-text-primary">{item.title}</h2>
                <p className="text-xs text-text-secondary leading-relaxed">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Disclaimer & Official Notice */}
        <section className="studio-card overflow-hidden">
          <div className="px-5 py-3.5 border-b border-border/80 bg-bg-sidebar/50 flex items-center gap-2">
            <Info className="w-4 h-4 text-accent flex-shrink-0" />
            <h2 className="text-sm font-bold text-text-primary">
              Disclaimer &amp; Official Notice
            </h2>
          </div>
          <div className="p-5 sm:p-6 space-y-4 text-sm text-text-secondary leading-relaxed">
            <p>
              SEU Companion is an unofficial student project and is not formally affiliated with the
              Southeast University administration. Always cross-verify official exam dates, billing
              ledgers, and advising rules on{" "}
              <a
                href="https://ums.seu.edu.bd/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-accent font-medium underline underline-offset-2 hover:opacity-85 transition-opacity duration-150"
              >
                ums.seu.edu.bd
              </a>{" "}
              and{" "}
              <a
                href="https://www.seu.edu.bd/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-accent font-medium underline underline-offset-2 hover:opacity-85 transition-opacity duration-150"
              >
                seu.edu.bd
              </a>
              .
            </p>
            <div className="pt-1 flex flex-wrap gap-2.5">
              <Link
                href="/tools"
                className="inline-flex items-center gap-1.5 min-h-10 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold shadow-xs hover:opacity-95 transition-opacity duration-150"
              >
                Explore All {visibleToolCount} Tools <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <Link
                href="/privacy"
                className="inline-flex items-center min-h-10 px-4 py-2 rounded-xl bg-bg-card border border-border/80 text-xs font-semibold text-text-primary hover:border-border-hover transition-colors duration-150"
              >
                Read Privacy Policy
              </Link>
              <Link
                href="/terms"
                className="inline-flex items-center min-h-10 px-4 py-2 rounded-xl bg-bg-card border border-border/80 text-xs font-semibold text-text-primary hover:border-border-hover transition-colors duration-150"
              >
                Terms of Use
              </Link>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
