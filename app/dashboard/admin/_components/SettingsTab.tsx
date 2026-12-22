"use client";

import { useEffect, useState } from "react";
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

const FEATURE_LABELS: Array<{ key: FeatureFlagKey; label: string; desc: string }> = [
  { key: "registrations", label: "Student Registrations", desc: "Allow new students to sign up at /register" },
  { key: "paymentSubmissions", label: "Pass Payment Submissions", desc: "Allow bKash/Nagad pass verifications at /activate" },
  { key: "aiChat", label: "AI Study Assistant API", desc: "Enable /api/ai/chat & AI Study Studio replies" },
  { key: "floatingAiWidget", label: "Floating AI Widget", desc: "Show the bottom-right AI chat launcher sitewide" },
  { key: "questionBank", label: "Question Bank Uploads", desc: "Allow students to upload exam papers & notes" },
  { key: "uniChat", label: "UniChat Posting", desc: "Allow sending messages in live campus lounge rooms" },
  { key: "campusMart", label: "Campus Mart Listings", desc: "Allow creating new student marketplace listings" },
  { key: "forum", label: "Forum Posting", desc: "Allow publishing new student forum discussions" },
  { key: "resources", label: "Resource Submissions", desc: "Allow submitting external study resource links" },
  { key: "codeShare", label: "CodeShare Creation", desc: "Allow creating new temporary lab code snippets" },
  { key: "bloodDonors", label: "Blood Donor Signup", desc: "Allow students to register/update donor cards" },
  { key: "cpLeaderboard", label: "CP Leaderboard Linking", desc: "Allow linking new Codeforces handles" },
  { key: "busLiveTracking", label: "Bus Live Tracking Flag", desc: "Global live shuttle tracking availability" },
];

export function SettingsTab() {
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

  if (loading) {
    return (
      <div className="glass-card p-8 flex items-center justify-center gap-2 text-sm text-text-secondary">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading site settings...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold flex items-center gap-2">
            <Sliders className="w-5 h-5 text-accent" /> Global App Settings & Feature Controls
          </h2>
          <p className="text-xs text-text-secondary mt-0.5">
            Changes apply immediately across the live site. Admins always bypass Maintenance Mode and paused features.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {hasCustom && (
            <button
              type="button"
              disabled={saving}
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-bg-card text-xs font-semibold text-text-secondary hover:text-text-primary disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Defaults
            </button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold hover:opacity-95 disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Save All Settings
          </button>
        </div>
      </div>

      {/* Maintenance Mode */}
      <div className="glass-card p-5 space-y-4 border-amber-500/20">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Wrench className="w-4 h-4 text-amber-500" /> Maintenance Mode
            </h3>
            <p className="text-xs text-text-secondary">
              Shows a maintenance screen to students & guests while keeping Admin access fully unlocked.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.maintenanceMode}
            onClick={() =>
              setSettings((prev) => ({ ...prev, maintenanceMode: !prev.maintenanceMode }))
            }
            className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${
              settings.maintenanceMode
                ? "bg-red-500 text-white"
                : "bg-bg-input text-text-secondary border border-border"
            }`}
          >
            {settings.maintenanceMode ? "ON — Site Paused" : "OFF — Live"}
          </button>
        </div>
        <div>
          <label className="block text-xs font-semibold text-text-secondary mb-1">
            Maintenance Message
          </label>
          <textarea
            rows={2}
            value={settings.maintenanceMessage}
            onChange={(e) =>
              setSettings((prev) => ({ ...prev, maintenanceMessage: e.target.value }))
            }
            className="w-full rounded-xl bg-bg-input border border-border px-3 py-2 text-xs text-text-primary focus:outline-none focus:border-accent"
          />
        </div>
      </div>

      {/* Sitewide Banner */}
      <div className="glass-card p-5 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-accent" /> Sitewide Alert Banner
            </h3>
            <p className="text-xs text-text-secondary">
              Pin an urgent notice bar at the top of every page (exam routine release, registration dates, server update).
            </p>
          </div>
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
            className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${
              settings.banner.enabled
                ? "bg-emerald-500 text-white"
                : "bg-bg-input text-text-secondary border border-border"
            }`}
          >
            {settings.banner.enabled ? "Visible" : "Hidden"}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-text-secondary mb-1">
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
              className="w-full rounded-xl bg-bg-input border border-border px-3 py-2 text-xs text-text-primary"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1">Style</label>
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
              className="w-full rounded-xl bg-bg-input border border-border px-3 py-2 text-xs text-text-primary"
            >
              <option value="info">Info (Navy)</option>
              <option value="warning">Warning (Amber)</option>
              <option value="urgent">Urgent (Red)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1">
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
              className="w-full rounded-xl bg-bg-input border border-border px-3 py-2 text-xs text-text-primary"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1">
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
              className="w-full rounded-xl bg-bg-input border border-border px-3 py-2 text-xs text-text-primary"
            />
          </div>
        </div>

        {settings.banner.message.trim() && (
          <div className="space-y-1">
            <span className="text-[11px] text-text-muted font-semibold uppercase">Live Preview</span>
            <div
              className={`rounded-xl px-3 py-2 text-xs font-medium flex items-center justify-center gap-2 ${
                settings.banner.variant === "urgent"
                  ? "bg-red-600 text-white"
                  : settings.banner.variant === "warning"
                    ? "bg-amber-400 text-slate-950"
                    : "bg-primary text-white"
              }`}
            >
              {settings.banner.variant === "urgent" ? (
                <ShieldAlert className="w-3.5 h-3.5" />
              ) : settings.banner.variant === "warning" ? (
                <AlertTriangle className="w-3.5 h-3.5" />
              ) : (
                <Info className="w-3.5 h-3.5" />
              )}
              <span>{settings.banner.message}</span>
              {settings.banner.href && (
                <span className="underline font-bold">{settings.banner.ctaLabel || "Open"}</span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Feature Flags */}
      <div className="glass-card p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold flex items-center gap-2">
              <ToggleLeft className="w-4 h-4 text-accent" /> Feature Toggles (13 Modules)
            </h3>
            <p className="text-xs text-text-secondary mt-0.5">
              Pause any module instantly during exam peaks, spam waves, or maintenance.
            </p>
          </div>
        </div>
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
                className={`text-left p-3 rounded-xl border transition-colors flex items-start justify-between gap-3 ${
                  on
                    ? "bg-bg-card border-border hover:border-border-hover"
                    : "bg-red-500/5 border-red-500/30"
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-text-primary">{item.label}</div>
                  <div className="text-[11px] text-text-muted mt-0.5">{item.desc}</div>
                </div>
                <span
                  className={`flex-shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    on
                      ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                      : "bg-red-500/15 text-red-600 dark:text-red-400"
                  }`}
                >
                  {on ? "ON" : "PAUSED"}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* AI & Academic Overrides */}
      <div className="glass-card p-5 space-y-4">
        <h3 className="text-sm font-bold flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-accent" /> AI & Semester Overrides
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1">
              Current Semester Override
            </label>
            <input
              type="text"
              value={settings.currentSemesterOverride}
              placeholder="Auto (e.g. Fall 2026)"
              onChange={(e) =>
                setSettings((prev) => ({ ...prev, currentSemesterOverride: e.target.value }))
              }
              className="w-full rounded-xl bg-bg-input border border-border px-3 py-2 text-xs text-text-primary"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1">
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
              className="w-full rounded-xl bg-bg-input border border-border px-3 py-2 text-xs text-text-primary"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1">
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
              className="w-full rounded-xl bg-bg-input border border-border px-3 py-2 text-xs text-text-primary"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1">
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
              className="w-full rounded-xl bg-bg-input border border-border px-3 py-2 text-xs text-text-primary"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
