"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Sliders,
  Wrench,
  Megaphone,
  ToggleLeft,
  Sparkles,
  RotateCcw,
  Save,
  AlertTriangle,
  Info,
  ShieldAlert,
  Loader2,
} from "lucide-react";
import {
  getAdminSiteConfig,
  resetSiteConfigKey,
  updateAppSettings,
} from "../actions/settings";
import {
  DEFAULT_APP_SETTINGS,
  SITE_CONFIG_KEYS,
  type AppSettings,
  type FeatureFlagKey,
} from "@/lib/site-config-types";
import { StudioSection } from "@/components/studio/StudioUI";

const FEATURE_LABELS: Array<{ key: FeatureFlagKey; label: string; desc: string }> = [
  { key: "registrations", label: "Student Registrations", desc: "Allow new students to sign up at /register" },
  { key: "paymentSubmissions", label: "Pass Payment Submissions", desc: "Allow bKash/Nagad pass verifications at /activate" },
  { key: "aiChat", label: "AI Study Assistant API", desc: "Enable /api/ai/chat & AI Study Studio replies" },
  { key: "floatingAiWidget", label: "Floating AI Widget", desc: "Show the bottom-right AI chat launcher sitewide" },
  { key: "questionBank", label: "Question Bank Uploads", desc: "Allow students to upload exam papers & notes" },
  { key: "uniChat", label: "UniChat Posting", desc: "Allow sending messages in live campus lounge rooms" },
  { key: "campusMart", label: "Campus Mart Listings", desc: "Allow creating new student marketplace listings" },
  { key: "toLet", label: "Campus To-Let Listings", desc: "Allow posting student seats, rooms, flats & roommate requests" },
  { key: "forum", label: "Forum Posting", desc: "Allow publishing new student forum discussions" },
  { key: "resources", label: "Resource Submissions", desc: "Allow submitting external study resource links" },
  { key: "codeShare", label: "CodeShare Creation", desc: "Allow creating new temporary lab code snippets" },
  { key: "bloodDonors", label: "Blood Donor Signup", desc: "Allow students to register/update donor cards" },
  { key: "cpLeaderboard", label: "CP Leaderboard Linking", desc: "Allow linking new Codeforces handles" },
  { key: "busLiveTracking", label: "Bus Live Tracking Flag", desc: "Global live shuttle tracking availability" },
  { key: "umsSync", label: "UMS 1-Click Sync", desc: "Allow zero-password UMS extension & web sync at /dashboard/ums-sync" },
];

export function SettingsTab() {
  const router = useRouter();
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [hasCustom, setHasCustom] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    const res = await getAdminSiteConfig();
    if (res.success && res.data) {
      setSettings(res.data.appSettings);
      setHasCustom(res.data.customKeys.includes(SITE_CONFIG_KEYS.appSettings));
    } else {
      toast.error(res.error || "Failed to load settings");
    }
    setLoading(false);
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    const res = await updateAppSettings(settings);
    if (res.success && res.data) {
      setSettings(res.data);
      setHasCustom(true);
      toast.success("Site settings saved & applied live.");
      router.refresh();
    } else {
      toast.error(res.error || "Failed to save settings");
    }
    setSaving(false);
  };

  const handleReset = async () => {
    if (!window.confirm("Reset global site settings, banner, and feature flags back to defaults?")) {
      return;
    }
    setSaving(true);
    const res = await resetSiteConfigKey(SITE_CONFIG_KEYS.appSettings);
    if (res.success) {
      setSettings(DEFAULT_APP_SETTINGS);
      setHasCustom(false);
      toast.success("App settings reset to defaults.");
      router.refresh();
    } else {
      toast.error(res.error || "Reset failed");
    }
    setSaving(false);
  };

  const toggleFeature = (key: FeatureFlagKey) => {
    setSettings((prev) => ({
      ...prev,
      features: { ...prev.features, [key]: !prev.features[key] },
    }));
  };

  const enabledFeaturesCount = FEATURE_LABELS.filter((item) => settings.features[item.key]).length;

  if (loading) {
    return (
      <div className="studio-card p-10 flex items-center justify-center gap-2.5 text-sm text-text-secondary">
        <Loader2 className="w-4 h-4 animate-spin text-accent" />
        <span>Loading site settings...</span>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Studio Control Bar */}
      <div className="studio-surface p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400 to-amber-500 text-slate-950 flex items-center justify-center flex-shrink-0 shadow-sm">
            <Sliders className="w-4 h-4" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm sm:text-base font-bold text-text-primary tracking-tight">
                Global App Settings & Feature Controls
              </h2>
              <span className="studio-pill font-mono tabular-nums">
                {enabledFeaturesCount} / {FEATURE_LABELS.length} active
              </span>
              {hasCustom && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold uppercase tracking-wider">
                  Live Override
                </span>
              )}
              {settings.maintenanceMode && (
                <span className="px-2 py-0.5 rounded-full bg-red-500/15 border border-red-500/30 text-red-700 dark:text-red-300 text-[10px] font-bold uppercase tracking-wider">
                  Maintenance ON
                </span>
              )}
            </div>
            <p className="text-xs text-text-muted">
              Changes apply immediately across the live site. Admins always bypass Maintenance Mode and paused features.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
          {hasCustom && (
            <button
              type="button"
              disabled={saving}
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Defaults
            </button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold shadow-sm hover:opacity-95 transition-colors disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Save All Settings
          </button>
        </div>
      </div>

      {/* Maintenance Mode */}
      <StudioSection
        className={settings.maintenanceMode ? "border-red-500/35" : "border-amber-500/25"}
        title="Maintenance Mode"
        subtitle="Shows a maintenance screen to students & guests while keeping Admin access fully unlocked."
        badge={
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
              settings.maintenanceMode
                ? "bg-red-500/15 border-red-500/30 text-red-700 dark:text-red-300"
                : "bg-emerald-500/15 border-emerald-500/25 text-emerald-700 dark:text-emerald-300"
            }`}
          >
            <Wrench className="w-3 h-3" />
            {settings.maintenanceMode ? "PAUSED" : "LIVE"}
          </span>
        }
        actions={
          <button
            type="button"
            role="switch"
            aria-checked={settings.maintenanceMode}
            onClick={() =>
              setSettings((prev) => ({ ...prev, maintenanceMode: !prev.maintenanceMode }))
            }
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors border ${
              settings.maintenanceMode
                ? "bg-red-600 border-red-600 text-white hover:bg-red-700"
                : "bg-bg-card border-border text-text-secondary hover:border-border-hover hover:text-text-primary"
            }`}
          >
            {settings.maintenanceMode ? "ON — Site Paused" : "OFF — Live"}
          </button>
        }
      >
        <div>
          <label className="block text-[11px] font-semibold text-text-secondary mb-1.5">
            Maintenance Message
          </label>
          <textarea
            rows={2}
            value={settings.maintenanceMessage}
            onChange={(e) =>
              setSettings((prev) => ({ ...prev, maintenanceMessage: e.target.value }))
            }
            className="studio-input w-full px-3.5 py-2.5 text-base sm:text-xs"
          />
        </div>
      </StudioSection>

      {/* Sitewide Banner */}
      <StudioSection
        title="Sitewide Alert Banner"
        subtitle="Pin an urgent notice bar at the top of every page (exam routine release, registration dates, server update)."
        badge={
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
              settings.banner.enabled
                ? "bg-emerald-500/15 border-emerald-500/25 text-emerald-700 dark:text-emerald-300"
                : "bg-bg-input border-border text-text-muted"
            }`}
          >
            <Megaphone className="w-3 h-3" />
            {settings.banner.enabled ? "Visible" : "Hidden"}
          </span>
        }
        actions={
          <button
            type="button"
            role="switch"
            aria-checked={settings.banner.enabled}
            onClick={() =>
              setSettings((prev) => ({
                ...prev,
                banner: { ...prev.banner, enabled: !prev.banner.enabled },
              }))
            }
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors border ${
              settings.banner.enabled
                ? "bg-emerald-600 border-emerald-600 text-white hover:bg-emerald-700"
                : "bg-bg-card border-border text-text-secondary hover:border-border-hover hover:text-text-primary"
            }`}
          >
            {settings.banner.enabled ? "Visible" : "Hidden"}
          </button>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            <div className="md:col-span-2">
              <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                Banner Message
              </label>
              <input
                type="text"
                value={settings.banner.message}
                placeholder="e.g. Fall 2026 Final Exam Routine is now live — check clashes in Exam Studio!"
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    banner: { ...prev.banner, message: e.target.value },
                  }))
                }
                className="studio-input w-full px-3 py-2 text-base sm:text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                Style
              </label>
              <select
                value={settings.banner.variant}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    banner: {
                      ...prev.banner,
                      variant: e.target.value as "info" | "warning" | "urgent",
                    },
                  }))
                }
                className="studio-input w-full px-3 py-2 text-base sm:text-xs"
              >
                <option value="info">Info (Navy)</option>
                <option value="warning">Warning (Amber)</option>
                <option value="urgent">Urgent (Red)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                Optional Link (/path or https://)
              </label>
              <input
                type="text"
                value={settings.banner.href || ""}
                placeholder="/tools/seu-hub"
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    banner: { ...prev.banner, href: e.target.value },
                  }))
                }
                className="studio-input w-full px-3 py-2 text-base sm:text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                Link Button Text
              </label>
              <input
                type="text"
                value={settings.banner.ctaLabel || ""}
                placeholder="Open Hub"
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    banner: { ...prev.banner, ctaLabel: e.target.value },
                  }))
                }
                className="studio-input w-full px-3 py-2 text-base sm:text-xs"
              />
            </div>
          </div>

          {settings.banner.message.trim() && (
            <div className="space-y-1.5 pt-2 border-t border-border/70">
              <span className="text-[10px] text-text-muted font-bold uppercase tracking-wider">
                Live Preview
              </span>
              <div
                className={`rounded-xl px-3.5 py-2.5 text-xs font-semibold flex items-center justify-center gap-2 ${
                  settings.banner.variant === "urgent"
                    ? "bg-red-600 text-white"
                    : settings.banner.variant === "warning"
                      ? "bg-amber-400 text-slate-950"
                      : "bg-primary text-white"
                }`}
              >
                {settings.banner.variant === "urgent" ? (
                  <ShieldAlert className="w-3.5 h-3.5 flex-shrink-0" />
                ) : settings.banner.variant === "warning" ? (
                  <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                ) : (
                  <Info className="w-3.5 h-3.5 flex-shrink-0" />
                )}
                <span>{settings.banner.message}</span>
                {settings.banner.href && (
                  <span className="underline font-bold">{settings.banner.ctaLabel || "Open"}</span>
                )}
              </div>
            </div>
          )}
        </div>
      </StudioSection>

      {/* Feature Flags */}
      <StudioSection
        title={`Feature Toggles (${FEATURE_LABELS.length} Modules)`}
        subtitle="Pause any module instantly during exam peaks, spam waves, or maintenance."
        badge={
          <span className="studio-pill font-mono tabular-nums">
            <ToggleLeft className="w-3 h-3 text-accent" />
            {enabledFeaturesCount} / {FEATURE_LABELS.length} ON
          </span>
        }
      >
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
          {FEATURE_LABELS.map((item) => {
            const on = settings.features[item.key];
            return (
              <button
                key={item.key}
                type="button"
                role="switch"
                aria-checked={on}
                onClick={() => toggleFeature(item.key)}
                className={`text-left p-3.5 rounded-xl border transition-colors flex items-start justify-between gap-3 ${
                  on
                    ? "bg-bg-card border-border/80 hover:border-border-hover"
                    : "bg-red-500/8 border-red-500/30 hover:border-red-500/45"
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-text-primary">{item.label}</div>
                  <div className="text-[11px] text-text-muted mt-0.5 leading-snug">{item.desc}</div>
                </div>
                <span
                  className={`flex-shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                    on
                      ? "bg-emerald-500/15 border-emerald-500/25 text-emerald-700 dark:text-emerald-300"
                      : "bg-red-500/15 border-red-500/30 text-red-700 dark:text-red-300"
                  }`}
                >
                  {on ? "ON" : "PAUSED"}
                </span>
              </button>
            );
          })}
        </div>
      </StudioSection>

      {/* AI & Academic Overrides */}
      <StudioSection
        title="AI & Semester Overrides"
        subtitle="Override active semester label, LLM routing models, and per-user daily AI chat quota."
        badge={
          <span className="studio-pill">
            <Sparkles className="w-3 h-3 text-accent" />
            Runtime
          </span>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div>
            <label className="block text-[11px] font-semibold text-text-secondary mb-1">
              Current Semester Override
            </label>
            <input
              type="text"
              value={settings.currentSemesterOverride}
              placeholder="Auto (e.g. Fall 2026)"
              onChange={(e) =>
                setSettings((prev) => ({ ...prev, currentSemesterOverride: e.target.value }))
              }
              className="studio-input w-full px-3 py-2 text-base sm:text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-text-secondary mb-1">
              Gemini Model Override
            </label>
            <input
              type="text"
              value={settings.ai.geminiModelOverride}
              placeholder="Default (env / gemini-3.5-flash-lite)"
              onChange={(e) =>
                setSettings((prev) => ({
                  ...prev,
                  ai: { ...prev.ai, geminiModelOverride: e.target.value },
                }))
              }
              className="studio-input w-full px-3 py-2 text-base sm:text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-text-secondary mb-1">
              OpenAI Fallback Model
            </label>
            <input
              type="text"
              value={settings.ai.openAiModelOverride}
              placeholder="Default (gpt-4.1-mini)"
              onChange={(e) =>
                setSettings((prev) => ({
                  ...prev,
                  ai: { ...prev.ai, openAiModelOverride: e.target.value },
                }))
              }
              className="studio-input w-full px-3 py-2 text-base sm:text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-text-secondary mb-1">
              AI Chat Daily Cap / User
            </label>
            <input
              type="number"
              min={1}
              max={1000}
              value={settings.ai.chatDailyLimitOverride ?? ""}
              placeholder="Default (20/min)"
              onChange={(e) => {
                const v = e.target.value.trim();
                const n = v ? Number.parseInt(v, 10) : null;
                setSettings((prev) => ({
                  ...prev,
                  ai: {
                    ...prev.ai,
                    chatDailyLimitOverride: n && Number.isFinite(n) ? n : null,
                  },
                }));
              }}
              className="studio-input w-full px-3 py-2 text-base sm:text-xs font-mono tabular-nums"
            />
          </div>
        </div>
      </StudioSection>
    </div>
  );
}
