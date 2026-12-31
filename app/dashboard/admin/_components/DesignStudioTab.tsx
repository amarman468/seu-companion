"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useTheme } from "@/components/ThemeProvider";
import {
  Palette,
  LayoutDashboard,
  Layers,
  SlidersHorizontal,
  Save,
  RotateCcw,
  Loader2,
  Check,
  Sparkles,
  Search,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  ChevronDown,
  ChevronUp,
  X,
  Info,
  AlertTriangle,
  Sun,
  Moon,
  Monitor,
  MessageSquare,
  ShoppingBag,
  Home,
  FolderArchive,
  Star,
  Wrench,
  MessageSquareHeart,
  Bot,
  CalendarCheck,
  FileText,
  Bus,
  Clock,
  FileUser,
  Code2,
  Building2,
  RefreshCw,
} from "lucide-react";
import {
  getAdminUiConfig,
  resetAdminUiConfig,
  saveAdminUiConfig,
} from "../actions/ui-config";
import {
  DEFAULT_UI_CONFIG,
  MANAGED_PAGES_CATALOG,
  UI_ACCENT_PRESETS,
  type ManagedPageCatalogEntry,
  type PageOverrideConfig,
  type UiConfig,
  type UiDefaultMode,
  type UiDensity,
  type UiRadiusScale,
  type UiSurfaceStyle,
} from "@/lib/site-config-types";
import { PUBLIC_TOOLS } from "@/lib/seo";
import {
  StudioEmptyState,
  StudioSection,
  StudioStatCard,
  StudioToolbar,
} from "@/components/studio/StudioUI";

type StudioSubView = "theme" | "home" | "pages" | "modules";
type PageGroupFilter = "All" | ManagedPageCatalogEntry["group"];

const EMPTY_PAGE_OVERRIDE: PageOverrideConfig = {
  customTitle: "",
  customSubtitle: "",
  noticeBanner: "",
  noticeVariant: "info",
  isHiddenInNav: false,
  isReadOnly: false,
};

const DASHBOARD_QUICK_ACTION_OPTIONS = [
  { id: "ums-sync", label: "UMS 1-Click Sync", desc: "Import routine, CGPA & ledger", icon: RefreshCw },
  { id: "question-bank", label: "Question Bank", desc: "Past mid & final papers", icon: FolderArchive },
  { id: "chat", label: "UniChat", desc: "Live SEU student rooms", icon: MessageSquareHeart },
  { id: "mart", label: "Campus Mart", desc: "Buy, sell & student shops", icon: ShoppingBag },
  { id: "to-let", label: "Campus To-Let", desc: "Seats, rooms & roommates", icon: Home },
  { id: "ai", label: "AI Assistant", desc: "Instant study tutoring", icon: Bot },
  { id: "exams", label: "Exam Routine", desc: "AI OCR & clash checker", icon: CalendarCheck },
  { id: "faculty", label: "Faculty Reviews", desc: "Ratings & teaching notes", icon: Star },
  { id: "advising", label: "Advising Planner", desc: "Zero-clash sections", icon: FileText },
  { id: "bus", label: "Bus Tracker", desc: "Live SEU shuttle GPS", icon: Bus },
  { id: "routine", label: "Class Routine", desc: "Weekly timetable & rooms", icon: Clock },
  { id: "resume", label: "Resume Studio", desc: "Cloud ATS vector PDF", icon: FileUser },
  { id: "codeshare", label: "CodeShare", desc: "Instant lab code links", icon: Code2 },
  { id: "campus-guide", label: "SEU Hub & Guide", desc: "Floors, clubs & notices", icon: Building2 },
] as const;

const SURFACE_OPTIONS: Array<{ value: UiSurfaceStyle; label: string; desc: string }> = [
  { value: "studio", label: "Studio Matte", desc: "Crisp flat surfaces with fine 1px borders" },
  { value: "glass", label: "Subtle Glass", desc: "Soft translucent gradients & depth" },
  { value: "contrast", label: "High Contrast", desc: "Deeper ink contrast & sharper hairlines" },
];

const RADIUS_OPTIONS: Array<{ value: UiRadiusScale; label: string; desc: string }> = [
  { value: "compact", label: "Compact", desc: "10px cards · technical" },
  { value: "studio", label: "Studio", desc: "16px cards · balanced" },
  { value: "plush", label: "Plush", desc: "20px cards · soft" },
];

const DENSITY_OPTIONS: Array<{ value: UiDensity; label: string; desc: string }> = [
  { value: "compact", label: "Compact", desc: "More info above the fold" },
  { value: "comfortable", label: "Comfortable", desc: "Balanced executive rhythm" },
  { value: "spacious", label: "Spacious", desc: "Generous editorial padding" },
];

const MODE_OPTIONS: Array<{ value: UiDefaultMode; label: string; icon: typeof Moon }> = [
  { value: "dark", label: "Dark", icon: Moon },
  { value: "light", label: "Light", icon: Sun },
  { value: "system", label: "System", icon: Monitor },
];

const PAGE_GROUPS: PageGroupFilter[] = [
  "All",
  "Dashboard",
  "Academics",
  "Community",
  "Public Tools",
];

function hasActivePageOverride(override?: PageOverrideConfig): boolean {
  if (!override) return false;
  return Boolean(
    override.customTitle.trim() ||
      override.customSubtitle.trim() ||
      override.noticeBanner.trim() ||
      override.isHiddenInNav ||
      override.isReadOnly
  );
}

function applyThemeAttributesToDom(theme: UiConfig["theme"]) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset.accent = theme.accentPreset;
  root.dataset.surface = theme.surfaceStyle;
  root.dataset.radius = theme.radiusScale;
  root.dataset.density = theme.density;
  if (theme.reducedMotion) {
    root.dataset.reducedMotion = "true";
  } else {
    delete root.dataset.reducedMotion;
  }
}

export function DesignStudioTab() {
  const router = useRouter();
  const { theme } = useTheme();
  const [subView, setSubView] = useState<StudioSubView>("theme");
  const [config, setConfig] = useState<UiConfig>(DEFAULT_UI_CONFIG);
  const [savedSnapshot, setSavedSnapshot] = useState<string>(() =>
    JSON.stringify(DEFAULT_UI_CONFIG)
  );
  const [isCustom, setIsCustom] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Pages sub-view local controls
  const [pageGroup, setPageGroup] = useState<PageGroupFilter>("All");
  const [pageSearch, setPageSearch] = useState("");
  const [showCustomizedOnly, setShowCustomizedOnly] = useState(false);
  const [expandedPath, setExpandedPath] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function loadInitial() {
      const res = await getAdminUiConfig();
      if (cancelled) return;
      if (res.success && res.data) {
        setConfig(res.data.config);
        setSavedSnapshot(JSON.stringify(res.data.config));
        setIsCustom(res.data.isCustom);
      } else {
        toast.error(res.error || "Failed to load Design & Pages Studio config");
      }
      setLoading(false);
    }
    void loadInitial();
    return () => {
      cancelled = true;
    };
  }, []);

  const isDirty = useMemo(
    () => JSON.stringify(config) !== savedSnapshot,
    [config, savedSnapshot]
  );

  const activePreset = useMemo(
    () =>
      UI_ACCENT_PRESETS.find((p) => p.id === config.theme.accentPreset) ??
      UI_ACCENT_PRESETS[0],
    [config.theme.accentPreset]
  );

  const pageOverrideStats = useMemo(() => {
    let activeCount = 0;
    let hiddenNavCount = 0;
    let readOnlyCount = 0;
    for (const entry of MANAGED_PAGES_CATALOG) {
      const ov = config.pageOverrides[entry.path];
      if (hasActivePageOverride(ov)) activeCount += 1;
      if (ov?.isHiddenInNav) hiddenNavCount += 1;
      if (ov?.isReadOnly) readOnlyCount += 1;
    }
    return { activeCount, hiddenNavCount, readOnlyCount };
  }, [config.pageOverrides]);

  const filteredPages = useMemo(() => {
    const q = pageSearch.trim().toLowerCase();
    return MANAGED_PAGES_CATALOG.filter((entry) => {
      if (pageGroup !== "All" && entry.group !== pageGroup) return false;
      const ov = config.pageOverrides[entry.path];
      if (showCustomizedOnly && !hasActivePageOverride(ov)) return false;
      if (!q) return true;
      return (
        entry.path.toLowerCase().includes(q) ||
        entry.defaultTitle.toLowerCase().includes(q) ||
        entry.defaultSubtitle.toLowerCase().includes(q) ||
        (ov?.customTitle.toLowerCase().includes(q) ?? false) ||
        (ov?.noticeBanner.toLowerCase().includes(q) ?? false)
      );
    });
  }, [pageGroup, pageSearch, showCustomizedOnly, config.pageOverrides]);

  const updatePageOverride = (
    routePath: string,
    patch: Partial<PageOverrideConfig>
  ) => {
    setConfig((prev) => {
      const current = prev.pageOverrides[routePath] ?? EMPTY_PAGE_OVERRIDE;
      const nextOverride: PageOverrideConfig = { ...current, ...patch };
      const nextMap = { ...prev.pageOverrides };
      if (hasActivePageOverride(nextOverride)) {
        nextMap[routePath] = nextOverride;
      } else {
        delete nextMap[routePath];
      }
      return { ...prev, pageOverrides: nextMap };
    });
  };

  const clearPageOverride = (routePath: string) => {
    setConfig((prev) => {
      const nextMap = { ...prev.pageOverrides };
      delete nextMap[routePath];
      return { ...prev, pageOverrides: nextMap };
    });
  };

  const toggleQuickAction = (actionId: string) => {
    setConfig((prev) => {
      const exists = prev.dashboardHome.defaultQuickActionIds.includes(actionId);
      const nextIds = exists
        ? prev.dashboardHome.defaultQuickActionIds.filter((id) => id !== actionId)
        : [...prev.dashboardHome.defaultQuickActionIds, actionId].slice(
            0,
            DASHBOARD_QUICK_ACTION_OPTIONS.length
          );
      return {
        ...prev,
        dashboardHome: {
          ...prev.dashboardHome,
          defaultQuickActionIds: nextIds,
        },
      };
    });
  };

  const toggleToolVisibility = (slug: string) => {
    setConfig((prev) => {
      const hidden = prev.modules.toolsHub.hiddenToolSlugs;
      const isHidden = hidden.includes(slug);
      const nextHidden = isHidden
        ? hidden.filter((s) => s !== slug)
        : [...hidden, slug].slice(0, 20);
      return {
        ...prev,
        modules: {
          ...prev.modules,
          toolsHub: {
            ...prev.modules.toolsHub,
            hiddenToolSlugs: nextHidden,
          },
        },
      };
    });
  };

  const handleSave = async () => {
    const sanitized: UiConfig = {
      ...config,
      modules: {
        ...config.modules,
        forum: {
          ...config.modules.forum,
          maxPostLength: Math.max(
            200,
            Math.min(10000, Math.round(config.modules.forum.maxPostLength || 4000))
          ),
        },
        mart: {
          ...config.modules.mart,
          maxActiveListingsPerUser: Math.max(
            1,
            Math.min(50, Math.round(config.modules.mart.maxActiveListingsPerUser || 12))
          ),
        },
        toLet: {
          ...config.modules.toLet,
          maxActiveListingsPerUser: Math.max(
            1,
            Math.min(20, Math.round(config.modules.toLet.maxActiveListingsPerUser || 5))
          ),
          maxPhotosPerListing: Math.max(
            1,
            Math.min(4, Math.round(config.modules.toLet.maxPhotosPerListing || 4))
          ),
        },
        questionBank: {
          ...config.modules.questionBank,
          maxFilesPerSubmission: Math.max(
            1,
            Math.min(10, Math.round(config.modules.questionBank.maxFilesPerSubmission || 5))
          ),
        },
      },
    };
    setSaving(true);
    const res = await saveAdminUiConfig(sanitized);
    if (res.success && res.data) {
      setConfig(res.data);
      setSavedSnapshot(JSON.stringify(res.data));
      setIsCustom(true);
      applyThemeAttributesToDom(res.data.theme);
      toast.success("Design & Page Controls saved and applied live.");
      router.refresh();
    } else {
      toast.error(res.error || "Failed to save UI Studio configuration");
    }
    setSaving(false);
  };

  const handleReset = async () => {
    if (
      typeof window !== "undefined" &&
      !window.confirm(
        `Reset Theme, Brand Copy, Dashboard Home, Module Policies, and ALL ${MANAGED_PAGES_CATALOG.length} Page Overrides back to Studio defaults?`
      )
    ) {
      return;
    }
    setSaving(true);
    const res = await resetAdminUiConfig();
    if (res.success && res.data) {
      setConfig(res.data);
      setSavedSnapshot(JSON.stringify(res.data));
      setIsCustom(false);
      applyThemeAttributesToDom(res.data.theme);
      toast.success("Design & Pages Studio reset to defaults.");
      router.refresh();
    } else {
      toast.error(res.error || "Failed to reset Design & Pages Studio");
    }
    setSaving(false);
  };

  if (loading) {
    return (
      <div className="studio-card p-10 flex items-center justify-center gap-2.5 text-sm text-text-secondary">
        <Loader2 className="w-4 h-4 animate-spin text-accent" />
        <span>Loading Admin Design & Pages Studio...</span>
      </div>
    );
  }

  const previewRadiusClass =
    config.theme.radiusScale === "compact"
      ? "rounded-lg"
      : config.theme.radiusScale === "plush"
        ? "rounded-3xl"
        : "rounded-2xl";

  const previewPadClass =
    config.theme.density === "compact"
      ? "p-3.5"
      : config.theme.density === "spacious"
        ? "p-6"
        : "p-4 sm:p-5";

  const previewSurfaceClass =
    config.theme.surfaceStyle === "contrast"
      ? "bg-bg-dark border-border-hover"
      : config.theme.surfaceStyle === "glass"
        ? "bg-bg-card/75 backdrop-blur-md border-border"
        : "bg-bg-card border-border/80";

  return (
    <div className="space-y-5">
      {/* Top Action Bar */}
      <div className="studio-surface p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`w-2 h-2 rounded-full flex-shrink-0 ${
                isDirty
                  ? "bg-amber-400"
                  : isCustom
                    ? "bg-emerald-500"
                    : "bg-text-muted"
              }`}
            />
            <h2 className="text-sm sm:text-base font-bold text-text-primary tracking-tight">
              Design & Pages Studio
            </h2>
            <span className="studio-pill">
              <span
                className={`w-2 h-2 rounded-full bg-gradient-to-br ${activePreset.swatch}`}
              />
              {activePreset.label}
            </span>
            <span className="studio-pill font-mono tabular-nums">
              {pageOverrideStats.activeCount} / {MANAGED_PAGES_CATALOG.length} pages customized
            </span>
            {isDirty && (
              <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[10px] font-bold uppercase tracking-wider">
                Unsaved changes
              </span>
            )}
          </div>
          <p className="text-xs text-text-muted">
            {isCustom
              ? "Live custom Studio configuration active. Save changes to broadcast immediately across every workspace."
              : "Using executive UniChat Studio defaults. Customize any token, page header, lock, or module rule below."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
          <button
            type="button"
            disabled={saving}
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset to Studio Defaults
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold shadow-sm hover:opacity-95 transition-colors disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            Save Design & Page Controls
          </button>
        </div>
      </div>

      {/* 4 Sub-View Segmented Pill Bar */}
      <div
        role="tablist"
        aria-label="Design Studio Sections"
        className="p-1.5 rounded-2xl bg-bg-sidebar/70 border border-border/80 flex items-center gap-1 overflow-x-auto hide-scrollbar"
      >
        {(
          [
            { id: "theme", label: "Theme & Brand", icon: Palette },
            { id: "home", label: "Dashboard Home & Nav", icon: LayoutDashboard },
            {
              id: "pages",
              label: "All Pages Control",
              icon: Layers,
              count: pageOverrideStats.activeCount,
            },
            { id: "modules", label: "Module Policies", icon: SlidersHorizontal },
          ] as Array<{
            id: StudioSubView;
            label: string;
            icon: typeof Palette;
            count?: number;
          }>
        ).map((tab) => {
          const active = subView === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSubView(tab.id)}
              className={`flex-shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                active
                  ? "bg-bg-card text-text-primary border border-accent/40 shadow-sm"
                  : "text-text-secondary hover:text-text-primary hover:bg-bg-card/50 border border-transparent"
              }`}
            >
              <tab.icon className={`w-3.5 h-3.5 ${active ? "text-accent" : ""}`} />
              <span>{tab.label}</span>
              {typeof tab.count === "number" && tab.count > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-accent/15 text-accent font-mono text-[10px] font-bold tabular-nums">
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ═══════════════ SUB-VIEW A: THEME & BRAND ═══════════════ */}
      {subView === "theme" && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 items-start">
            {/* Accent Palette Picker */}
            <StudioSection
              className="xl:col-span-2"
              title="Accent Palette"
              subtitle="Choose the signature accent across headers, focus rings, pills, and CTAs."
              badge={
                <span className="studio-pill font-mono text-[10px]">
                  6 presets
                </span>
              }
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {UI_ACCENT_PRESETS.map((preset) => {
                  const selected = config.theme.accentPreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        setConfig((prev) => ({
                          ...prev,
                          theme: { ...prev.theme, accentPreset: preset.id },
                        }))
                      }
                      className={`text-left p-3.5 rounded-xl border transition-colors flex flex-col gap-2.5 ${
                        selected
                          ? "bg-bg-card-hover border-accent ring-1 ring-accent/40"
                          : "bg-bg-card border-border/80 hover:border-border-hover"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div
                          className={`h-8 w-14 rounded-lg bg-gradient-to-br ${preset.swatch} shadow-sm flex items-center justify-center`}
                        >
                          {selected && <Check className="w-4 h-4 text-slate-950 stroke-[2.5]" />}
                        </div>
                        <span className="font-mono text-[10px] tabular-nums text-text-muted">
                          {preset.darkAccent}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-text-primary flex items-center gap-1.5">
                          <span>{preset.label}</span>
                          {selected && (
                            <span className="text-[10px] font-semibold text-accent">Active</span>
                          )}
                        </div>
                        <p className="text-[11px] text-text-muted mt-0.5 leading-snug">
                          {preset.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </StudioSection>

            {/* Live Visual Preview Card */}
            <StudioSection
              title="Live Studio Preview"
              subtitle="Instant preview of palette, surface, radius & brand copy."
            >
              <div
                className={`border ${previewSurfaceClass} ${previewRadiusClass} ${previewPadClass} space-y-3.5 transition-colors`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl bg-gradient-to-br ${activePreset.swatch} text-slate-950 flex items-center justify-center font-bold text-xs flex-shrink-0`}
                    >
                      {(config.brand.siteNamePrefix || "SEU").slice(0, 3)}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-text-primary truncate">
                        <span>{config.brand.siteNamePrefix || "SEU"} </span>
                        <span
                          style={{
                            color:
                              theme === "light"
                                ? activePreset.lightAccent
                                : activePreset.darkAccent,
                          }}
                        >
                          {config.brand.siteNameAccent || "Companion"}
                        </span>
                      </div>
                      <div className="text-[11px] text-text-muted truncate">
                        {config.brand.tagline || "Student workspace"}
                      </div>
                    </div>
                  </div>
                  {config.brand.badgeText.trim() && (
                    <span
                      className="px-2 py-0.5 rounded-full text-[10px] font-bold border flex-shrink-0"
                      style={{
                        color:
                          theme === "light"
                            ? activePreset.lightAccent
                            : activePreset.darkAccent,
                        borderColor: `${theme === "light" ? activePreset.lightAccent : activePreset.darkAccent}55`,
                        backgroundColor: `${theme === "light" ? activePreset.lightAccent : activePreset.darkAccent}18`,
                      }}
                    >
                      {config.brand.badgeText}
                    </span>
                  )}
                </div>

                <div className="space-y-1.5 pt-1 border-t border-border/70">
                  <p className="text-xs font-bold text-text-primary leading-snug">
                    {config.brand.landingHeadline}
                  </p>
                  <p className="text-[11px] text-text-secondary line-clamp-2 leading-relaxed">
                    {config.brand.landingSubheadline}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span
                    className={`px-3 py-1.5 rounded-xl bg-gradient-to-r ${activePreset.swatch} text-slate-950 text-[11px] font-bold`}
                  >
                    {config.brand.landingPrimaryCta || "Open Free Toolkit"}
                  </span>
                  <span className="px-3 py-1.5 rounded-xl bg-bg-input border border-border text-[11px] font-semibold text-text-primary">
                    {config.brand.landingSecondaryCta || "Activate Student Pass"}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[10px] font-mono text-text-muted">
                  <span className="px-2 py-0.5 rounded bg-bg-input border border-border">
                    surface:{config.theme.surfaceStyle}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-bg-input border border-border">
                    radius:{config.theme.radiusScale}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-bg-input border border-border">
                    density:{config.theme.density}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-bg-input border border-border">
                    mode:{config.theme.defaultMode}
                  </span>
                </div>
              </div>
            </StudioSection>
          </div>

          {/* Surface, Radius, Density, Color Mode & Accessibility */}
          <StudioSection
            title="Surface, Geometry & Motion Tokens"
            subtitle="Control global visual elevation, roundness, spacing rhythm, default color scheme, and Quick Jump."
          >
            <div className="space-y-5">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Surface Style */}
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-text-primary">
                    Surface Style
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {SURFACE_OPTIONS.map((opt) => {
                      const active = config.theme.surfaceStyle === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() =>
                            setConfig((prev) => ({
                              ...prev,
                              theme: { ...prev.theme, surfaceStyle: opt.value },
                            }))
                          }
                          className={`text-left p-3 rounded-xl border transition-colors ${
                            active
                              ? "bg-accent/10 border-accent text-text-primary"
                              : "bg-bg-input/60 border-border/80 text-text-secondary hover:border-border-hover"
                          }`}
                        >
                          <div className="text-xs font-bold">{opt.label}</div>
                          <div className="text-[11px] text-text-muted mt-0.5 leading-snug">
                            {opt.desc}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Corner Radius */}
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-text-primary">
                    Corner Radius
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {RADIUS_OPTIONS.map((opt) => {
                      const active = config.theme.radiusScale === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() =>
                            setConfig((prev) => ({
                              ...prev,
                              theme: { ...prev.theme, radiusScale: opt.value },
                            }))
                          }
                          className={`text-left p-3 rounded-xl border transition-colors ${
                            active
                              ? "bg-accent/10 border-accent text-text-primary"
                              : "bg-bg-input/60 border-border/80 text-text-secondary hover:border-border-hover"
                          }`}
                        >
                          <div className="text-xs font-bold">{opt.label}</div>
                          <div className="text-[11px] text-text-muted mt-0.5 leading-snug">
                            {opt.desc}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Layout Density */}
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-text-primary">
                    Layout Density
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {DENSITY_OPTIONS.map((opt) => {
                      const active = config.theme.density === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() =>
                            setConfig((prev) => ({
                              ...prev,
                              theme: { ...prev.theme, density: opt.value },
                            }))
                          }
                          className={`text-left p-3 rounded-xl border transition-colors ${
                            active
                              ? "bg-accent/10 border-accent text-text-primary"
                              : "bg-bg-input/60 border-border/80 text-text-secondary hover:border-border-hover"
                          }`}
                        >
                          <div className="text-xs font-bold">{opt.label}</div>
                          <div className="text-[11px] text-text-muted mt-0.5 leading-snug">
                            {opt.desc}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Default Color Mode */}
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-text-primary">
                    Default Color Mode (New Visitors)
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {MODE_OPTIONS.map((opt) => {
                      const active = config.theme.defaultMode === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() =>
                            setConfig((prev) => ({
                              ...prev,
                              theme: { ...prev.theme, defaultMode: opt.value },
                            }))
                          }
                          className={`p-3 rounded-xl border transition-colors flex flex-col items-center justify-center gap-1.5 ${
                            active
                              ? "bg-accent/10 border-accent text-text-primary"
                              : "bg-bg-input/60 border-border/80 text-text-secondary hover:border-border-hover"
                          }`}
                        >
                          <opt.icon className={`w-4 h-4 ${active ? "text-accent" : ""}`} />
                          <span className="text-xs font-bold">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Motion & Quick Jump toggles */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-border/70">
                <button
                  type="button"
                  role="switch"
                  aria-checked={config.theme.reducedMotion}
                  onClick={() =>
                    setConfig((prev) => ({
                      ...prev,
                      theme: { ...prev.theme, reducedMotion: !prev.theme.reducedMotion },
                    }))
                  }
                  className={`text-left p-3.5 rounded-xl border transition-colors flex items-center justify-between gap-3 ${
                    config.theme.reducedMotion
                      ? "bg-accent/10 border-accent/40"
                      : "bg-bg-card border-border/80 hover:border-border-hover"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-text-primary">
                      Global Reduced Motion
                    </div>
                    <div className="text-[11px] text-text-muted mt-0.5">
                      Disables animations & motion transitions sitewide for instant crisp swaps.
                    </div>
                  </div>
                  <span
                    className={`flex-shrink-0 px-2.5 py-1 rounded-full text-[10px] font-bold ${
                      config.theme.reducedMotion
                        ? "bg-accent text-slate-950"
                        : "bg-bg-input text-text-muted border border-border"
                    }`}
                  >
                    {config.theme.reducedMotion ? "ON" : "OFF"}
                  </span>
                </button>

                <button
                  type="button"
                  role="switch"
                  aria-checked={config.theme.showQuickJump}
                  onClick={() =>
                    setConfig((prev) => ({
                      ...prev,
                      theme: { ...prev.theme, showQuickJump: !prev.theme.showQuickJump },
                    }))
                  }
                  className={`text-left p-3.5 rounded-xl border transition-colors flex items-center justify-between gap-3 ${
                    config.theme.showQuickJump
                      ? "bg-emerald-500/10 border-emerald-500/35"
                      : "bg-bg-card border-border/80 hover:border-border-hover"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-text-primary">
                      Show Quick Jump (<span className="font-mono">Ctrl K</span>)
                    </div>
                    <div className="text-[11px] text-text-muted mt-0.5">
                      Displays the fast workspace search & command launcher in the top bar.
                    </div>
                  </div>
                  <span
                    className={`flex-shrink-0 px-2.5 py-1 rounded-full text-[10px] font-bold ${
                      config.theme.showQuickJump
                        ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                        : "bg-bg-input text-text-muted border border-border"
                    }`}
                  >
                    {config.theme.showQuickJump ? "VISIBLE" : "HIDDEN"}
                  </span>
                </button>
              </div>
            </div>
          </StudioSection>

          {/* Brand & Landing Copy */}
          <StudioSection
            title="Brand Identity & Landing Copy"
            subtitle="Edit navbar wordmark, Studio badge, landing hero headline, CTAs, and footer text."
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Site Name Prefix *
                </label>
                <input
                  type="text"
                  maxLength={24}
                  value={config.brand.siteNamePrefix}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      brand: { ...prev.brand, siteNamePrefix: e.target.value },
                    }))
                  }
                  placeholder="SEU"
                  className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Site Name Accent *
                </label>
                <input
                  type="text"
                  maxLength={24}
                  value={config.brand.siteNameAccent}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      brand: { ...prev.brand, siteNameAccent: e.target.value },
                    }))
                  }
                  placeholder="Companion"
                  className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Studio Badge Text
                </label>
                <input
                  type="text"
                  maxLength={32}
                  value={config.brand.badgeText}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      brand: { ...prev.brand, badgeText: e.target.value },
                    }))
                  }
                  placeholder="SEU Studio"
                  className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Brand Tagline
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={config.brand.tagline}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      brand: { ...prev.brand, tagline: e.target.value },
                    }))
                  }
                  placeholder="All-in-One Student Workspace for Southeast University"
                  className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Landing Hero Headline *
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={config.brand.landingHeadline}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      brand: { ...prev.brand, landingHeadline: e.target.value },
                    }))
                  }
                  className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Landing Subheadline
                </label>
                <textarea
                  rows={2}
                  maxLength={320}
                  value={config.brand.landingSubheadline}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      brand: { ...prev.brand, landingSubheadline: e.target.value },
                    }))
                  }
                  className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Primary CTA Label *
                </label>
                <input
                  type="text"
                  maxLength={40}
                  value={config.brand.landingPrimaryCta}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      brand: { ...prev.brand, landingPrimaryCta: e.target.value },
                    }))
                  }
                  className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Secondary CTA Label *
                </label>
                <input
                  type="text"
                  maxLength={40}
                  value={config.brand.landingSecondaryCta}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      brand: { ...prev.brand, landingSecondaryCta: e.target.value },
                    }))
                  }
                  className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Footer Attribution Note
                </label>
                <textarea
                  rows={2}
                  maxLength={220}
                  value={config.brand.footerNote}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      brand: { ...prev.brand, footerNote: e.target.value },
                    }))
                  }
                  className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                />
              </div>
            </div>
          </StudioSection>
        </div>
      )}

      {/* ═══════════════ SUB-VIEW B: DASHBOARD HOME & NAV ═══════════════ */}
      {subView === "home" && (
        <div className="space-y-5">
          <StudioSection
            title="Sidebar & Home Widgets"
            subtitle="Configure navigation grouping, welcome subtitle, and which live widgets appear on /dashboard."
          >
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {(
                  [
                    {
                      key: "groupedSidebar",
                      label: "Grouped Sidebar Navigation",
                      desc: "Organize dashboard navigation into Academics, Community & Tools sections.",
                    },
                    {
                      key: "showPrayerTimes",
                      label: "Dhaka Prayer Times Widget",
                      desc: "Display live Tejgaon campus prayer schedule on the student dashboard.",
                    },
                    {
                      key: "showOfficialNotices",
                      label: "Official SEU Notices Feed",
                      desc: "Show live synced seu.edu.bd circulars and exam notices on Home.",
                    },
                    {
                      key: "showQuickActions",
                      label: "Quick Actions Grid",
                      desc: "Display one-tap workspace shortcut cards on the dashboard landing view.",
                    },
                  ] as const
                ).map((item) => {
                  const enabled = config.dashboardHome[item.key];
                  return (
                    <button
                      key={item.key}
                      type="button"
                      role="switch"
                      aria-checked={enabled}
                      onClick={() =>
                        setConfig((prev) => ({
                          ...prev,
                          dashboardHome: {
                            ...prev.dashboardHome,
                            [item.key]: !prev.dashboardHome[item.key],
                          },
                        }))
                      }
                      className={`text-left p-3.5 rounded-xl border transition-colors flex items-start justify-between gap-3 ${
                        enabled
                          ? "bg-emerald-500/8 border-emerald-500/30"
                          : "bg-bg-card border-border/80 hover:border-border-hover"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-text-primary">{item.label}</div>
                        <div className="text-[11px] text-text-muted mt-0.5 leading-snug">
                          {item.desc}
                        </div>
                      </div>
                      <span
                        className={`flex-shrink-0 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          enabled
                            ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                            : "bg-bg-input text-text-muted border border-border"
                        }`}
                      >
                        {enabled ? "ON" : "OFF"}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="pt-2 border-t border-border/70">
                <label className="block text-xs font-semibold text-text-secondary mb-1">
                  Custom Dashboard Welcome Subtitle (optional)
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={config.dashboardHome.welcomeSubtitle}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      dashboardHome: {
                        ...prev.dashboardHome,
                        welcomeSubtitle: e.target.value,
                      },
                    }))
                  }
                  placeholder="Leave blank to show the automatic daily semester greeting"
                  className="studio-input w-full px-3.5 py-2.5 text-base sm:text-xs"
                />
              </div>
            </div>
          </StudioSection>

          <StudioSection
            title="Default Quick Action Shortcuts"
            subtitle={`Pick which of the ${DASHBOARD_QUICK_ACTION_OPTIONS.length} workspace shortcuts are pinned by default for students on /dashboard.`}
            badge={
              <span className="studio-pill font-mono tabular-nums">
                {config.dashboardHome.defaultQuickActionIds.length} / {DASHBOARD_QUICK_ACTION_OPTIONS.length} pinned
              </span>
            }
            actions={
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setConfig((prev) => ({
                      ...prev,
                      dashboardHome: {
                        ...prev.dashboardHome,
                        defaultQuickActionIds: [...DEFAULT_UI_CONFIG.dashboardHome.defaultQuickActionIds],
                      },
                    }))
                  }
                  className="px-2.5 py-1 rounded-lg bg-bg-card border border-border hover:border-border-hover text-[11px] font-semibold text-text-secondary hover:text-text-primary transition-colors"
                >
                  Default 8
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setConfig((prev) => ({
                      ...prev,
                      dashboardHome: {
                        ...prev.dashboardHome,
                        defaultQuickActionIds: DASHBOARD_QUICK_ACTION_OPTIONS.map((a) => a.id),
                      },
                    }))
                  }
                  className="px-2.5 py-1 rounded-lg bg-bg-card border border-border hover:border-border-hover text-[11px] font-semibold text-text-secondary hover:text-text-primary transition-colors"
                >
                  Select All
                </button>
              </div>
            }
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
              {DASHBOARD_QUICK_ACTION_OPTIONS.map((item) => {
                const selected = config.dashboardHome.defaultQuickActionIds.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleQuickAction(item.id)}
                    className={`text-left p-3 rounded-xl border transition-colors flex items-center gap-2.5 ${
                      selected
                        ? "bg-accent/10 border-accent/45 text-text-primary"
                        : "bg-bg-card border-border/80 text-text-secondary hover:border-border-hover opacity-80"
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${
                        selected
                          ? "bg-accent/20 text-accent"
                          : "bg-bg-input text-text-muted"
                      }`}
                    >
                      <item.icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold truncate">{item.label}</div>
                      <div className="text-[11px] text-text-muted truncate">{item.desc}</div>
                    </div>
                    <div
                      className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 border ${
                        selected
                          ? "bg-accent border-accent text-slate-950"
                          : "border-border bg-bg-input"
                      }`}
                    >
                      {selected && <Check className="w-3 h-3 stroke-[2.75]" />}
                    </div>
                  </button>
                );
              })}
            </div>
          </StudioSection>
        </div>
      )}

      {/* ═══════════════ SUB-VIEW C: ALL PAGES CONTROL ═══════════════ */}
      {subView === "pages" && (
        <div className="space-y-4">
          {/* Summary Stats */}
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
            <StudioStatCard
              icon={<Layers className="w-4 h-4" />}
              label="Managed Pages"
              value={MANAGED_PAGES_CATALOG.length}
              hint="Dashboard, Academics, Community & Tools"
            />
            <StudioStatCard
              icon={<Sparkles className="w-4 h-4" />}
              iconClassName="bg-emerald-500/15 text-emerald-500"
              label="Active Overrides"
              value={pageOverrideStats.activeCount}
              hint="Pages with custom rules or copy"
            />
            <StudioStatCard
              icon={<EyeOff className="w-4 h-4" />}
              iconClassName="bg-blue-500/15 text-blue-400"
              label="Hidden in Nav"
              value={pageOverrideStats.hiddenNavCount}
              hint="Hidden from student navigation"
            />
            <StudioStatCard
              icon={<Lock className="w-4 h-4" />}
              iconClassName="bg-amber-500/15 text-amber-500"
              label="Read-Only Locked"
              value={pageOverrideStats.readOnlyCount}
              hint="Admin always bypasses locks"
            />
          </div>

          {/* Search & Group Filter Toolbar */}
          <StudioToolbar className="flex-col lg:flex-row lg:items-center justify-between">
            <div className="relative flex-1 min-w-0 w-full">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
              <input
                type="text"
                value={pageSearch}
                onChange={(e) => setPageSearch(e.target.value)}
                placeholder={`Search any of the ${MANAGED_PAGES_CATALOG.length} pages by route, title, or notice...`}
                className="studio-input w-full pl-9 pr-8 py-2 text-base sm:text-xs"
              />
              {pageSearch && (
                <button
                  type="button"
                  aria-label="Clear page search"
                  onClick={() => setPageSearch("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar w-full lg:w-auto">
              {PAGE_GROUPS.map((group) => {
                const active = pageGroup === group;
                return (
                  <button
                    key={group}
                    type="button"
                    onClick={() => setPageGroup(group)}
                    className={`flex-shrink-0 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
                      active
                        ? "bg-accent text-slate-950 border-accent"
                        : "bg-bg-card border-border/80 text-text-secondary hover:text-text-primary"
                    }`}
                  >
                    {group}
                  </button>
                );
              })}
              <button
                type="button"
                aria-pressed={showCustomizedOnly}
                onClick={() => setShowCustomizedOnly((v) => !v)}
                className={`flex-shrink-0 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
                  showCustomizedOnly
                    ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300"
                    : "bg-bg-card border-border/80 text-text-secondary hover:text-text-primary"
                }`}
              >
                Customized Only ({pageOverrideStats.activeCount})
              </button>
            </div>
          </StudioToolbar>

          {/* Pages List */}
          {filteredPages.length === 0 ? (
            <StudioEmptyState
              icon={<Layers className="w-6 h-6" />}
              title="No pages match this filter"
              description="Try clearing your search query or switching back to All page groups."
              action={
                <button
                  type="button"
                  onClick={() => {
                    setPageGroup("All");
                    setPageSearch("");
                    setShowCustomizedOnly(false);
                  }}
                  className="px-4 py-2 rounded-xl bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-primary transition-colors"
                >
                  Reset Filters
                </button>
              }
            />
          ) : (
            <div className="space-y-2">
              {filteredPages.map((entry) => {
                const ov = config.pageOverrides[entry.path] ?? EMPTY_PAGE_OVERRIDE;
                const isCustomized = hasActivePageOverride(ov);
                const isExpanded = expandedPath === entry.path;
                const hasCustomCopy = Boolean(ov.customTitle.trim() || ov.customSubtitle.trim());
                const hasNotice = Boolean(ov.noticeBanner.trim());

                const previewNoticeTone =
                  ov.noticeVariant === "warning"
                    ? "bg-amber-500/10 border-amber-500/25 text-amber-700 dark:text-amber-300"
                    : ov.noticeVariant === "accent"
                      ? "bg-accent/10 border-accent/25 text-accent"
                      : "bg-bg-card/80 border-border/80 text-text-secondary";

                const PreviewNoticeIcon =
                  ov.noticeVariant === "warning"
                    ? AlertTriangle
                    : ov.noticeVariant === "accent"
                      ? Sparkles
                      : Info;

                return (
                  <div
                    key={entry.path}
                    className={`studio-card overflow-hidden ${
                      isCustomized ? "border-accent/35" : ""
                    }`}
                  >
                    {/* Summary Row */}
                    <div className="px-3.5 py-3 sm:px-4 flex flex-col md:flex-row md:items-center justify-between gap-2.5 hover:bg-bg-card-hover/50 transition-colors">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedPath((prev) => (prev === entry.path ? null : entry.path))
                        }
                        aria-expanded={isExpanded}
                        className="flex-1 text-left min-w-0 space-y-1"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-md bg-bg-input border border-border text-[10px] font-semibold text-text-muted">
                            {entry.group}
                          </span>
                          <span className="text-xs sm:text-sm font-bold text-text-primary truncate">
                            {ov.customTitle.trim() || entry.defaultTitle}
                          </span>
                          <span className="font-mono text-[11px] text-text-muted truncate">
                            {entry.path}
                          </span>
                          {hasCustomCopy && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                              CUSTOM COPY
                            </span>
                          )}
                          {hasNotice && (
                            <span className="px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-700 dark:text-blue-300 text-[10px] font-bold">
                              NOTICE
                            </span>
                          )}
                          {ov.isHiddenInNav && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-600 dark:text-rose-400 text-[10px] font-bold">
                              HIDDEN IN NAV
                            </span>
                          )}
                          {ov.isReadOnly && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                              READ-ONLY
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-text-muted truncate">
                          {ov.customSubtitle.trim() || entry.defaultSubtitle}
                        </p>
                      </button>

                      <div className="flex flex-wrap items-center gap-1.5 flex-shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            updatePageOverride(entry.path, {
                              isHiddenInNav: !ov.isHiddenInNav,
                            })
                          }
                          title={
                            ov.isHiddenInNav
                              ? "Show page in navigation"
                              : "Hide page in navigation"
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors ${
                            ov.isHiddenInNav
                              ? "bg-rose-500/15 border-rose-500/35 text-rose-600 dark:text-rose-400"
                              : "bg-bg-input/60 border-border text-text-secondary hover:text-text-primary"
                          }`}
                        >
                          {ov.isHiddenInNav ? (
                            <Eye className="w-3 h-3" />
                          ) : (
                            <EyeOff className="w-3 h-3" />
                          )}
                          {ov.isHiddenInNav ? "Unhide" : "Hide in Nav"}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            updatePageOverride(entry.path, {
                              isReadOnly: !ov.isReadOnly,
                            })
                          }
                          title={
                            ov.isReadOnly
                              ? "Unlock page mutations for students"
                              : "Lock page read-only for students (Admin bypasses)"
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors ${
                            ov.isReadOnly
                              ? "bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300"
                              : "bg-bg-input/60 border-border text-text-secondary hover:text-text-primary"
                          }`}
                        >
                          {ov.isReadOnly ? (
                            <Unlock className="w-3 h-3" />
                          ) : (
                            <Lock className="w-3 h-3" />
                          )}
                          {ov.isReadOnly ? "Unlock" : "Read-Only"}
                        </button>

                        {isCustomized && (
                          <button
                            type="button"
                            onClick={() => clearPageOverride(entry.path)}
                            className="px-2.5 py-1.5 rounded-lg border border-border bg-bg-card text-[11px] font-semibold text-text-muted hover:text-danger hover:border-danger/40 transition-colors"
                          >
                            Clear override
                          </button>
                        )}

                        <button
                          type="button"
                          aria-label={isExpanded ? "Collapse page controls" : "Expand page controls"}
                          onClick={() =>
                            setExpandedPath((prev) => (prev === entry.path ? null : entry.path))
                          }
                          className="p-1.5 rounded-lg border border-border bg-bg-input/60 text-text-secondary hover:text-text-primary transition-colors"
                        >
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Expanded Editor Panel */}
                    {isExpanded && (
                      <div className="px-4 py-4 border-t border-border/80 bg-bg-sidebar/40 space-y-3.5">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                              Custom Page Title
                            </label>
                            <input
                              type="text"
                              maxLength={80}
                              value={ov.customTitle}
                              placeholder={entry.defaultTitle}
                              onChange={(e) =>
                                updatePageOverride(entry.path, {
                                  customTitle: e.target.value,
                                })
                              }
                              className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                              Custom Page Subtitle
                            </label>
                            <input
                              type="text"
                              maxLength={180}
                              value={ov.customSubtitle}
                              placeholder={entry.defaultSubtitle}
                              onChange={(e) =>
                                updatePageOverride(entry.path, {
                                  customSubtitle: e.target.value,
                                })
                              }
                              className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 items-end">
                          <div className="lg:col-span-2">
                            <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                              Inline Page Notice / Rules Strip (shown directly under page header)
                            </label>
                            <input
                              type="text"
                              maxLength={240}
                              value={ov.noticeBanner}
                              placeholder="e.g. Midterm exam papers from Spring 2026 are now open for uploads."
                              onChange={(e) =>
                                updatePageOverride(entry.path, {
                                  noticeBanner: e.target.value,
                                })
                              }
                              className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                              Notice Strip Variant
                            </label>
                            <div className="grid grid-cols-3 gap-1.5">
                              {(["info", "warning", "accent"] as const).map((variant) => (
                                <button
                                  key={variant}
                                  type="button"
                                  onClick={() =>
                                    updatePageOverride(entry.path, {
                                      noticeVariant: variant,
                                    })
                                  }
                                  className={`py-2 rounded-xl border text-[11px] font-semibold capitalize transition-colors ${
                                    ov.noticeVariant === variant
                                      ? "bg-accent/15 border-accent text-text-primary"
                                      : "bg-bg-input border-border text-text-secondary hover:text-text-primary"
                                  }`}
                                >
                                  {variant}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>

                        {ov.noticeBanner.trim() && (
                          <div
                            className={`px-3.5 py-2 rounded-xl border text-xs flex items-center gap-2 ${previewNoticeTone}`}
                          >
                            <PreviewNoticeIcon className="w-3.5 h-3.5 flex-shrink-0" />
                            <span>{ov.noticeBanner}</span>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/60 text-xs">
                          <div className="text-[11px] text-text-muted">
                            Default route: <span className="font-mono text-text-secondary">{entry.path}</span> · Read-only lock disables student posting/edits while Admins retain full access.
                          </div>
                          {isCustomized && (
                            <button
                              type="button"
                              onClick={() => clearPageOverride(entry.path)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-border bg-bg-card text-xs font-semibold text-text-secondary hover:text-danger hover:border-danger/40 transition-colors"
                            >
                              <X className="w-3.5 h-3.5" />
                              Clear override
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ═══════════════ SUB-VIEW D: MODULE POLICIES ═══════════════ */}
      {subView === "modules" && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Forum Policy */}
            <StudioSection
              title="Student Forum"
              subtitle="Controls anonymity, post length ceiling, and pinned guidelines on /dashboard/forum."
              badge={<MessageSquare className="w-4 h-4 text-accent" />}
            >
              <div className="space-y-3.5">
                <button
                  type="button"
                  role="switch"
                  aria-checked={config.modules.forum.allowAnonymous}
                  onClick={() =>
                    setConfig((prev) => ({
                      ...prev,
                      modules: {
                        ...prev.modules,
                        forum: {
                          ...prev.modules.forum,
                          allowAnonymous: !prev.modules.forum.allowAnonymous,
                        },
                      },
                    }))
                  }
                  className="w-full text-left p-3 rounded-xl border border-border/80 bg-bg-input/50 hover:border-border-hover transition-colors flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-xs font-bold text-text-primary">
                      Allow Anonymous Posts
                    </div>
                    <div className="text-[11px] text-text-muted">
                      Students can mask their name on sensitive advising/campus questions.
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                      config.modules.forum.allowAnonymous
                        ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                        : "bg-bg-card text-text-muted border border-border"
                    }`}
                  >
                    {config.modules.forum.allowAnonymous ? "ALLOWED" : "DISABLED"}
                  </span>
                </button>

                <div>
                  <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                    Max Post Length (200 – 10,000 chars)
                  </label>
                  <input
                    type="number"
                    min={200}
                    max={10000}
                    value={config.modules.forum.maxPostLength || ""}
                    onChange={(e) => {
                      const raw = Number.parseInt(e.target.value, 10);
                      setConfig((prev) => ({
                        ...prev,
                        modules: {
                          ...prev.modules,
                          forum: {
                            ...prev.modules.forum,
                            maxPostLength: Number.isFinite(raw) ? raw : 0,
                          },
                        },
                      }));
                    }}
                    onBlur={() =>
                      setConfig((prev) => ({
                        ...prev,
                        modules: {
                          ...prev.modules,
                          forum: {
                            ...prev.modules.forum,
                            maxPostLength: Math.max(
                              200,
                              Math.min(10000, prev.modules.forum.maxPostLength || 200)
                            ),
                          },
                        },
                      }))
                    }
                    className="studio-input w-full px-3 py-2 text-base sm:text-xs font-mono tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                    Forum Welcome Notice (optional)
                  </label>
                  <input
                    type="text"
                    maxLength={240}
                    value={config.modules.forum.welcomeNotice}
                    placeholder="e.g. Keep discussions constructive — tag your course code for faster peer replies."
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        modules: {
                          ...prev.modules,
                          forum: { ...prev.modules.forum, welcomeNotice: e.target.value },
                        },
                      }))
                    }
                    className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                  />
                </div>
              </div>
            </StudioSection>

            {/* Campus Mart Policy */}
            <StudioSection
              title="Campus Mart"
              subtitle="Per-student listing quota and safety disclaimer shown on /dashboard/mart."
              badge={<ShoppingBag className="w-4 h-4 text-accent" />}
            >
              <div className="space-y-3.5">
                <div>
                  <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                    Max Active Listings per Student (1 – 50)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={config.modules.mart.maxActiveListingsPerUser || ""}
                    onChange={(e) => {
                      const raw = Number.parseInt(e.target.value, 10);
                      setConfig((prev) => ({
                        ...prev,
                        modules: {
                          ...prev.modules,
                          mart: {
                            ...prev.modules.mart,
                            maxActiveListingsPerUser: Number.isFinite(raw) ? raw : 0,
                          },
                        },
                      }));
                    }}
                    onBlur={() =>
                      setConfig((prev) => ({
                        ...prev,
                        modules: {
                          ...prev.modules,
                          mart: {
                            ...prev.modules.mart,
                            maxActiveListingsPerUser: Math.max(
                              1,
                              Math.min(50, prev.modules.mart.maxActiveListingsPerUser || 1)
                            ),
                          },
                        },
                      }))
                    }
                    className="studio-input w-full px-3 py-2 text-base sm:text-xs font-mono tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                    Marketplace Safety Disclaimer Notice (optional)
                  </label>
                  <textarea
                    rows={3}
                    maxLength={240}
                    value={config.modules.mart.disclaimerNotice}
                    placeholder="e.g. Meet inside Tejgaon Permanent Campus lobby and inspect items before paying."
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        modules: {
                          ...prev.modules,
                          mart: { ...prev.modules.mart, disclaimerNotice: e.target.value },
                        },
                      }))
                    }
                    className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                  />
                </div>
              </div>
            </StudioSection>

            {/* Campus To-Let Policy */}
            <StudioSection
              title="Campus To-Let"
              subtitle="Housing listing quota, photo cap, pre-approval mode & safety notice on /dashboard/to-let."
              badge={<Home className="w-4 h-4 text-accent" />}
            >
              <div className="space-y-3.5">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                      Max Active Posts / Student (1 – 20)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={config.modules.toLet.maxActiveListingsPerUser || ""}
                      onChange={(e) => {
                        const raw = Number.parseInt(e.target.value, 10);
                        setConfig((prev) => ({
                          ...prev,
                          modules: {
                            ...prev.modules,
                            toLet: {
                              ...prev.modules.toLet,
                              maxActiveListingsPerUser: Number.isFinite(raw) ? raw : 0,
                            },
                          },
                        }));
                      }}
                      onBlur={() =>
                        setConfig((prev) => ({
                          ...prev,
                          modules: {
                            ...prev.modules,
                            toLet: {
                              ...prev.modules.toLet,
                              maxActiveListingsPerUser: Math.max(
                                1,
                                Math.min(20, prev.modules.toLet.maxActiveListingsPerUser || 1)
                              ),
                            },
                          },
                        }))
                      }
                      className="studio-input w-full px-3 py-2 text-base sm:text-xs font-mono tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                      Max Photos / Listing (1 – 4)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={4}
                      value={config.modules.toLet.maxPhotosPerListing || ""}
                      onChange={(e) => {
                        const raw = Number.parseInt(e.target.value, 10);
                        setConfig((prev) => ({
                          ...prev,
                          modules: {
                            ...prev.modules,
                            toLet: {
                              ...prev.modules.toLet,
                              maxPhotosPerListing: Number.isFinite(raw) ? raw : 0,
                            },
                          },
                        }));
                      }}
                      onBlur={() =>
                        setConfig((prev) => ({
                          ...prev,
                          modules: {
                            ...prev.modules,
                            toLet: {
                              ...prev.modules.toLet,
                              maxPhotosPerListing: Math.max(
                                1,
                                Math.min(4, prev.modules.toLet.maxPhotosPerListing || 1)
                              ),
                            },
                          },
                        }))
                      }
                      className="studio-input w-full px-3 py-2 text-base sm:text-xs font-mono tabular-nums"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={config.modules.toLet.requireApproval}
                  onClick={() =>
                    setConfig((prev) => ({
                      ...prev,
                      modules: {
                        ...prev.modules,
                        toLet: {
                          ...prev.modules.toLet,
                          requireApproval: !prev.modules.toLet.requireApproval,
                        },
                      },
                    }))
                  }
                  className="w-full text-left p-3 rounded-xl border border-border/80 bg-bg-input/50 hover:border-border-hover transition-colors flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-xs font-bold text-text-primary">
                      Require Admin Approval Before Going Live
                    </div>
                    <div className="text-[11px] text-text-muted">
                      Hold new student To-Let posts in the Moderation Queue until approved.
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                      config.modules.toLet.requireApproval
                        ? "bg-amber-500/20 text-amber-700 dark:text-amber-300"
                        : "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                    }`}
                  >
                    {config.modules.toLet.requireApproval ? "PRE-APPROVAL" : "INSTANT"}
                  </span>
                </button>

                <div>
                  <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                    Housing Safety Notice (optional)
                  </label>
                  <textarea
                    rows={3}
                    maxLength={240}
                    value={config.modules.toLet.safetyNotice}
                    placeholder="e.g. Visit rooms in person and verify NID/landlord agreement before paying any advance."
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        modules: {
                          ...prev.modules,
                          toLet: { ...prev.modules.toLet, safetyNotice: e.target.value },
                        },
                      }))
                    }
                    className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                  />
                </div>
              </div>
            </StudioSection>

            {/* Question Bank Policy */}
            <StudioSection
              title="Question Bank"
              subtitle="Attachment caps and upload guidelines shown on /dashboard/question-bank."
              badge={<FolderArchive className="w-4 h-4 text-accent" />}
            >
              <div className="space-y-3.5">
                <div>
                  <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                    Max Files per Submission (1 – 10)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={config.modules.questionBank.maxFilesPerSubmission || ""}
                    onChange={(e) => {
                      const raw = Number.parseInt(e.target.value, 10);
                      setConfig((prev) => ({
                        ...prev,
                        modules: {
                          ...prev.modules,
                          questionBank: {
                            ...prev.modules.questionBank,
                            maxFilesPerSubmission: Number.isFinite(raw) ? raw : 0,
                          },
                        },
                      }));
                    }}
                    onBlur={() =>
                      setConfig((prev) => ({
                        ...prev,
                        modules: {
                          ...prev.modules,
                          questionBank: {
                            ...prev.modules.questionBank,
                            maxFilesPerSubmission: Math.max(
                              1,
                              Math.min(10, prev.modules.questionBank.maxFilesPerSubmission || 1)
                            ),
                          },
                        },
                      }))
                    }
                    className="studio-input w-full px-3 py-2 text-base sm:text-xs font-mono tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                    Upload Guidelines Notice (optional)
                  </label>
                  <textarea
                    rows={3}
                    maxLength={240}
                    value={config.modules.questionBank.uploadNotice}
                    placeholder="e.g. Upload clear, legible scans with course code, semester, and midterm/final tag."
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        modules: {
                          ...prev.modules,
                          questionBank: {
                            ...prev.modules.questionBank,
                            uploadNotice: e.target.value,
                          },
                        },
                      }))
                    }
                    className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                  />
                </div>
              </div>
            </StudioSection>

            {/* Faculty Reviews Policy */}
            <StudioSection
              title="Faculty Reviews"
              subtitle="Anonymity toggle and review conduct guidance shown on /dashboard/faculty."
              badge={<Star className="w-4 h-4 text-accent" />}
            >
              <div className="space-y-3.5">
                <button
                  type="button"
                  role="switch"
                  aria-checked={config.modules.faculty.allowAnonymousReviews}
                  onClick={() =>
                    setConfig((prev) => ({
                      ...prev,
                      modules: {
                        ...prev.modules,
                        faculty: {
                          ...prev.modules.faculty,
                          allowAnonymousReviews:
                            !prev.modules.faculty.allowAnonymousReviews,
                        },
                      },
                    }))
                  }
                  className="w-full text-left p-3 rounded-xl border border-border/80 bg-bg-input/50 hover:border-border-hover transition-colors flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-xs font-bold text-text-primary">
                      Allow Anonymous Reviews
                    </div>
                    <div className="text-[11px] text-text-muted">
                      Lets students publish candid course reviews without showing their name.
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                      config.modules.faculty.allowAnonymousReviews
                        ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                        : "bg-bg-card text-text-muted border border-border"
                    }`}
                  >
                    {config.modules.faculty.allowAnonymousReviews ? "ALLOWED" : "DISABLED"}
                  </span>
                </button>

                <div>
                  <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                    Review Guideline Notice (optional)
                  </label>
                  <textarea
                    rows={3}
                    maxLength={240}
                    value={config.modules.faculty.reviewGuideline}
                    placeholder="e.g. Focus on teaching style, grading fairness, and exam prep — keep feedback respectful."
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        modules: {
                          ...prev.modules,
                          faculty: {
                            ...prev.modules.faculty,
                            reviewGuideline: e.target.value,
                          },
                        },
                      }))
                    }
                    className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                  />
                </div>
              </div>
            </StudioSection>
          </div>

          {/* Public Tools Hub (/tools) */}
          <StudioSection
            title="Public Tools Hub (/tools)"
            subtitle="Customize the public hub headline and show/hide individual tools from the /tools catalog."
            badge={
              <span className="studio-pill font-mono tabular-nums">
                {PUBLIC_TOOLS.length - config.modules.toolsHub.hiddenToolSlugs.length} /{" "}
                {PUBLIC_TOOLS.length} visible
              </span>
            }
            actions={
              config.modules.toolsHub.hiddenToolSlugs.length > 0 ? (
                <button
                  type="button"
                  onClick={() =>
                    setConfig((prev) => ({
                      ...prev,
                      modules: {
                        ...prev.modules,
                        toolsHub: { ...prev.modules.toolsHub, hiddenToolSlugs: [] },
                      },
                    }))
                  }
                  className="px-2.5 py-1 rounded-lg bg-bg-card border border-border hover:border-border-hover text-[11px] font-semibold text-text-secondary hover:text-text-primary transition-colors"
                >
                  Show All Tools
                </button>
              ) : (
                <Wrench className="w-4 h-4 text-accent" />
              )
            }
          >
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                    Custom Hub Title (optional)
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={config.modules.toolsHub.title}
                    placeholder="SEU Student Toolkit"
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        modules: {
                          ...prev.modules,
                          toolsHub: { ...prev.modules.toolsHub, title: e.target.value },
                        },
                      }))
                    }
                    className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                    Custom Hub Subtitle (optional)
                  </label>
                  <input
                    type="text"
                    maxLength={240}
                    value={config.modules.toolsHub.subtitle}
                    placeholder="Free instant calculators, academic references, and campus utilities."
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        modules: {
                          ...prev.modules,
                          toolsHub: {
                            ...prev.modules.toolsHub,
                            subtitle: e.target.value,
                          },
                        },
                      }))
                    }
                    className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-border/70">
                <div className="text-xs font-semibold text-text-primary">
                  Tool Visibility Controls (1-Click Show / Hide)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {PUBLIC_TOOLS.map((tool) => {
                    const isHidden = config.modules.toolsHub.hiddenToolSlugs.includes(
                      tool.slug
                    );
                    return (
                      <button
                        key={tool.slug}
                        type="button"
                        role="switch"
                        aria-checked={!isHidden}
                        onClick={() => toggleToolVisibility(tool.slug)}
                        className={`text-left p-3 rounded-xl border transition-colors flex items-center justify-between gap-2.5 ${
                          isHidden
                            ? "bg-rose-500/8 border-rose-500/30 opacity-85"
                            : "bg-bg-card border-border/80 hover:border-border-hover"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-text-primary truncate">
                            {tool.shortTitle}
                          </div>
                          <div className="text-[10px] font-mono text-text-muted truncate">
                            {tool.path} · {tool.category}
                          </div>
                        </div>
                        <span
                          className={`flex-shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            isHidden
                              ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                              : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          }`}
                        >
                          {isHidden ? (
                            <>
                              <EyeOff className="w-3 h-3" /> HIDDEN
                            </>
                          ) : (
                            <>
                              <Eye className="w-3 h-3" /> VISIBLE
                            </>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </StudioSection>
        </div>
      )}
    </div>
  );
}
