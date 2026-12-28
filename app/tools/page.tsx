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
  ArrowRight,
  Layers,
  Sparkles,
  Info,
  AlertTriangle,
} from "lucide-react";
import { PUBLIC_TOOLS, buildPageMetadata } from "@/lib/seo";
import { getLiveAppSettings, getLiveUiConfig } from "@/lib/site-config";
import type { FeatureFlagKey } from "@/lib/site-config-types";

const TOOL_FEATURE_FLAGS: Partial<Record<string, FeatureFlagKey>> = {
  "blood-donors": "bloodDonors",
  "cp-leaderboard": "cpLeaderboard",
  codeshare: "codeShare",
};

export const metadata: Metadata = buildPageMetadata({
  title: "SEU Student Toolkit — 13 Free Instant Tools (No Sign-In Needed)",
  description:
    "13 free instant tools for Southeast University (SEU) students: CGPA calculator, 75% attendance tracker, tuition & waiver calculator, marks target tracker, free PDF cover page generator, instant CodeShare, Hackathon Tracker BD, SEU Quick Hub & Campus Guide (rooms, clubs, FAQ & prayer times), 8-route interactive bus map, all-department course catalog & 20 curricula, blood donors, and CP leaderboard.",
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
  "blood-donors": Droplets,
  "cp-leaderboard": Trophy,
};

const ICON_ACCENT_BY_SLUG: Record<string, string> = {
  cgpa: "from-amber-400 to-orange-500",
  attendance: "from-emerald-400 to-teal-500",
  tuition: "from-sky-400 to-blue-500",
  marks: "from-violet-400 to-purple-500",
  "cover-page": "from-rose-400 to-pink-500",
  codeshare: "from-cyan-400 to-teal-500",
  "course-catalog": "from-indigo-400 to-blue-500",
  curriculum: "from-amber-400 to-amber-500",
  hackathons: "from-orange-400 to-rose-500",
  bus: "from-emerald-400 to-cyan-500",
  "seu-hub": "from-amber-400 to-yellow-500",
  "blood-donors": "from-rose-400 to-red-500",
  "cp-leaderboard": "from-yellow-400 to-amber-500",
};

const CATEGORIES = [
  {
    name: "Calculators",
    anchor: "calculators",
    hint: "Instant UGC grades, attendance, tuition & final exam targets",
  },
  {
    name: "Documents",
    anchor: "documents",
    hint: "Print-ready academic cover sheets & zero-login code links",
  },
  {
    name: "Academics",
    anchor: "academics",
    hint: "All-department course catalog, 20 curricula & BD contests",
  },
  {
    name: "Campus & Community",
    anchor: "campus-community",
    hint: "Tejgaon campus guide, bus routes, blood donors & CP standings",
  },
] as const;

export default async function AllToolsPage() {
  const [ui, appSettings] = await Promise.all([
    getLiveUiConfig(),
    getLiveAppSettings(),
  ]);
  const pageOverride = ui.pageOverrides["/tools"];
  const hiddenSlugs = new Set(ui.modules.toolsHub.hiddenToolSlugs);

  const visibleTools = PUBLIC_TOOLS.filter((tool) => {
    if (hiddenSlugs.has(tool.slug)) return false;
    if (ui.pageOverrides[tool.path]?.isHiddenInNav) return false;
    const flag = TOOL_FEATURE_FLAGS[tool.slug];
    if (flag && appSettings.features[flag] === false) return false;
    return true;
  });

  const resolvedTitle =
    pageOverride?.customTitle?.trim() ||
    ui.modules.toolsHub.title?.trim() ||
    "SEU Student Toolkit";

  const defaultSubtitle = `All ${visibleTools.length} calculators, academic references, PDF cover pages, CodeShare, Hackathon Tracker, and campus utilities built for Southeast University—free on web with zero login required.`;

  const resolvedSubtitle =
    pageOverride?.customSubtitle?.trim() ||
    ui.modules.toolsHub.subtitle?.trim() ||
    defaultSubtitle;

  const noticeBanner = pageOverride?.noticeBanner?.trim() || "";
  const noticeVariant = pageOverride?.noticeVariant ?? "info";

  const noticeTone =
    noticeVariant === "warning"
      ? "bg-amber-500/10 border-amber-500/25 text-amber-700 dark:text-amber-300"
      : noticeVariant === "accent"
        ? "bg-accent/10 border-accent/25 text-accent"
        : "bg-bg-card/80 border-border/80 text-text-secondary";

  const NoticeIcon =
    noticeVariant === "warning"
      ? AlertTriangle
      : noticeVariant === "accent"
        ? Sparkles
        : Info;

  const groupedCategories = CATEGORIES.map((cat) => ({
    ...cat,
    items: visibleTools.filter((t) => t.category === cat.name),
  })).filter((cat) => cat.items.length > 0);

  return (
    <div className="space-y-8">
      {/* Studio Hero Header Panel */}
      <section className="studio-surface overflow-hidden">
        <div className="p-5 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-start gap-4 min-w-0">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-500 text-slate-950 flex items-center justify-center flex-shrink-0 shadow-sm">
              <Layers className="w-6 h-6 sm:w-7 sm:h-7" />
            </div>
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="studio-pill text-accent border-accent/25 bg-accent/10 font-mono tabular-nums">
                  {visibleTools.length} Free {visibleTools.length === 1 ? "Tool" : "Tools"}
                </span>
                <span className="studio-pill">Zero Sign-In · Instant Web Access</span>
              </div>
              <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-text-primary leading-tight">
                {resolvedTitle}
              </h1>
              <p className="text-xs sm:text-sm text-text-secondary leading-relaxed max-w-2xl">
                {resolvedSubtitle}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 flex-shrink-0">
            <Link
              href="/dashboard"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold hover:opacity-95 transition-opacity duration-150 whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5 flex-shrink-0" />
              Student Pass Workspace
              <ArrowRight className="w-3.5 h-3.5 flex-shrink-0" />
            </Link>
          </div>
        </div>

        {/* Category Jump Rail */}
        {groupedCategories.length > 1 && (
          <div className="px-5 sm:px-7 py-3 border-t border-border/80 bg-bg-sidebar/50 flex items-center gap-2 overflow-x-auto hide-scrollbar">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted flex-shrink-0 mr-1">
              Categories
            </span>
            {groupedCategories.map((cat) => (
              <a
                key={cat.anchor}
                href={`#${cat.anchor}`}
                className="studio-pill hover:border-border-hover hover:text-text-primary transition-colors duration-150 flex-shrink-0 whitespace-nowrap"
              >
                <span>{cat.name}</span>
                <span className="font-mono tabular-nums text-accent">{cat.items.length}</span>
              </a>
            ))}
          </div>
        )}

        {/* Admin Notice Banner Override */}
        {noticeBanner && (
          <div className={`px-5 sm:px-7 py-2.5 border-t text-xs flex items-center gap-2 ${noticeTone}`}>
            <NoticeIcon className="w-3.5 h-3.5 flex-shrink-0" />
            <span className="leading-snug">{noticeBanner}</span>
          </div>
        )}
      </section>

      {/* Tool Catalog Sections */}
      {groupedCategories.length === 0 ? (
        <div className="studio-card px-6 py-14 text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-500 text-slate-950 flex items-center justify-center mx-auto mb-3 shadow-sm">
            <Layers className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold text-text-primary">
            No public tools are currently visible
          </h2>
          <p className="text-xs sm:text-sm text-text-muted max-w-md mx-auto">
            Campus Admin has temporarily hidden tools in this catalog. Check back soon or open your
            Student Pass dashboard.
          </p>
        </div>
      ) : (
        <div className="space-y-9">
          {groupedCategories.map((category) => (
            <section key={category.name} id={category.anchor} className="space-y-4 scroll-mt-24">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-2.5 border-b border-border/80">
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-sm sm:text-base font-bold tracking-tight text-text-primary">
                      {category.name}
                    </h2>
                    <span className="studio-pill font-mono tabular-nums text-accent">
                      {category.items.length}
                    </span>
                  </div>
                  <p className="text-xs text-text-muted mt-0.5">{category.hint}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {category.items.map((tool) => {
                  const Icon = ICON_BY_SLUG[tool.slug] || Calculator;
                  const iconAccent = ICON_ACCENT_BY_SLUG[tool.slug] || "from-amber-400 to-amber-500";
                  const toolOverride = ui.pageOverrides[tool.path];
                  const displayTitle = toolOverride?.customTitle?.trim() || tool.shortTitle;
                  const displayDesc = toolOverride?.customSubtitle?.trim() || tool.description;

                  return (
                    <Link
                      key={tool.slug}
                      href={tool.path}
                      className="studio-card p-5 group flex flex-col justify-between gap-4 min-w-0"
                    >
                      <div className="space-y-3.5">
                        <div className="flex items-start justify-between gap-2.5">
                          <div
                            className={`w-11 h-11 rounded-2xl bg-gradient-to-br ${iconAccent} text-slate-950 flex items-center justify-center flex-shrink-0 shadow-sm group-hover:scale-[1.04] transition-transform duration-150`}
                          >
                            <Icon className="w-5 h-5" />
                          </div>
                          {tool.badge && (
                            <span className="studio-pill text-[11px] font-semibold text-accent border-accent/25 bg-accent/10">
                              {tool.badge}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-base font-bold tracking-tight text-text-primary group-hover:text-accent transition-colors duration-150">
                            {displayTitle}
                          </h3>
                          <p className="text-xs text-text-secondary mt-1.5 leading-relaxed line-clamp-3">
                            {displayDesc}
                          </p>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-border/60 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-text-muted">
                          Instant Web Tool
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-accent">
                          Open
                          <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform duration-150" />
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
