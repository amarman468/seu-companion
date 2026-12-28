"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Wallet,
  Save,
  RotateCcw,
  CalendarPlus,
  Loader2,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import {
  getAdminSiteConfig,
  resetSiteConfigKey,
  updateMembershipConfig,
} from "../actions/settings";
import { bulkExtendActiveSemesterPasses } from "../actions/users-and-ops";
import {
  SITE_CONFIG_KEYS,
  getDefaultMembershipConfig,
  type MembershipConfig,
} from "@/lib/site-config-types";

export function PricingConfigPanel({ onBulkExtended }: { onBulkExtended?: () => void }) {
  const [open, setOpen] = useState(false);
  const [config, setConfig] = useState<MembershipConfig>(getDefaultMembershipConfig());
  const [hasCustom, setHasCustom] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [extendDays, setExtendDays] = useState(7);
  const [extending, setExtending] = useState(false);

  useEffect(() => {
    if (!open || loaded) return;
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    getAdminSiteConfig()
      .then((res) => {
        if (cancelled) return;
        if (res.success && res.data) {
          setConfig(res.data.membershipConfig);
          setHasCustom(res.data.customKeys.includes(SITE_CONFIG_KEYS.membershipConfig));
          setLoaded(true);
        } else {
          toast.error(res.error || "Could not load pricing config");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, loaded]);

  const handleSave = async () => {
    const sanitized: MembershipConfig = {
      ...config,
      semesterPriceBdt: Math.max(
        1,
        Math.min(100_000, Math.round(config.semesterPriceBdt || 1))
      ),
      semesterDurationDays: Math.max(
        1,
        Math.min(1095, Math.round(config.semesterDurationDays || 120))
      ),
      lifetimePriceBdt: Math.max(
        1,
        Math.min(100_000, Math.round(config.lifetimePriceBdt || 1))
      ),
    };
    setConfig(sanitized);
    setSaving(true);
    const res = await updateMembershipConfig(sanitized);
    if (res.success && res.data) {
      setConfig(res.data);
      setHasCustom(true);
      toast.success("Pricing & payment channels updated live across /activate.");
    } else {
      toast.error(res.error || "Failed to save pricing config");
    }
    setSaving(false);
  };

  const handleReset = async () => {
    if (!window.confirm("Reset pass prices and bKash/Nagad channels back to env defaults?")) return;
    setSaving(true);
    const res = await resetSiteConfigKey(SITE_CONFIG_KEYS.membershipConfig);
    if (res.success) {
      setConfig(getDefaultMembershipConfig());
      setHasCustom(false);
      toast.success("Pricing reset to defaults.");
    } else {
      toast.error(res.error || "Failed to reset pricing");
    }
    setSaving(false);
  };

  const handleBulkExtend = async () => {
    if (
      !window.confirm(
        `Extend ALL currently active Semester Passes by +${extendDays} days? (Lifetime passes are unaffected.)`
      )
    ) {
      return;
    }
    setExtending(true);
    const res = await bulkExtendActiveSemesterPasses(extendDays);
    if (res.success) {
      toast.success(`Extended ${res.count ?? 0} active Semester passes by +${extendDays} days.`);
      onBulkExtended?.();
    } else {
      toast.error(res.error || "Bulk extension failed");
    }
    setExtending(false);
  };

  return (
    <section className="studio-card overflow-hidden">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="w-full px-4 py-3.5 sm:px-5 bg-bg-sidebar/40 hover:bg-bg-sidebar/70 transition-colors flex items-center justify-between gap-3 text-left"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400 to-amber-500 text-slate-950 flex items-center justify-center flex-shrink-0 shadow-sm">
            <Wallet className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-text-primary leading-tight">
                Live Plan Pricing, bKash / Nagad Numbers & Bulk Pass Extension
              </h3>
              {hasCustom && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold uppercase tracking-wider">
                  Live Override
                </span>
              )}
              {loaded && (
                <span className="studio-pill font-mono tabular-nums">
                  ৳{config.semesterPriceBdt.toLocaleString()} / ৳{config.lifetimePriceBdt.toLocaleString()}
                </span>
              )}
            </div>
            <p className="text-xs text-text-muted mt-0.5">
              Edit Semester & Lifetime prices, durations, payment numbers, support contacts, or extend active passes.
            </p>
          </div>
        </div>
        {open ? (
          <ChevronUp className="w-4 h-4 text-text-muted flex-shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-text-muted flex-shrink-0" />
        )}
      </button>

      {open && (
        <div className="p-4 sm:p-5 border-t border-border/80">
          {loading ? (
            <div className="py-6 flex items-center justify-center gap-2 text-xs text-text-secondary">
              <Loader2 className="w-4 h-4 animate-spin text-accent" />
              <span>Loading pricing config...</span>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Semester Plan */}
                <div className="rounded-2xl border border-border/80 bg-bg-sidebar/40 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-text-primary">Semester Pass</span>
                    <span className="studio-pill font-mono tabular-nums">
                      ৳{config.semesterPriceBdt.toLocaleString()} · {config.semesterDurationDays}d
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                        Price (BDT)
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={config.semesterPriceBdt}
                        onChange={(e) =>
                          setConfig((p) => ({
                            ...p,
                            semesterPriceBdt: Math.max(1, Number.parseInt(e.target.value, 10) || 1),
                          }))
                        }
                        className="studio-input w-full px-3 py-2 text-base sm:text-xs font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                        Duration (Days)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={1095}
                        value={config.semesterDurationDays}
                        onChange={(e) => {
                          const n = Number.parseInt(e.target.value, 10);
                          setConfig((p) => ({
                            ...p,
                            semesterDurationDays: Number.isNaN(n) ? 0 : n,
                          }));
                        }}
                        onBlur={() =>
                          setConfig((p) => ({
                            ...p,
                            semesterDurationDays: Math.max(1, Math.min(1095, p.semesterDurationDays || 120)),
                          }))
                        }
                        className="studio-input w-full px-3 py-2 text-base sm:text-xs font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                        Plan Title
                      </label>
                      <input
                        type="text"
                        value={config.semesterName}
                        onChange={(e) => setConfig((p) => ({ ...p, semesterName: e.target.value }))}
                        className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                        Badge
                      </label>
                      <input
                        type="text"
                        value={config.semesterBadge}
                        onChange={(e) => setConfig((p) => ({ ...p, semesterBadge: e.target.value }))}
                        className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                      Description
                    </label>
                    <input
                      type="text"
                      value={config.semesterDescription}
                      onChange={(e) =>
                        setConfig((p) => ({ ...p, semesterDescription: e.target.value }))
                      }
                      className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                    />
                  </div>
                  <div className="pt-2 border-t border-border/70 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-text-primary">
                        Free 1st Semester for New Students (id@seu.edu.bd)
                      </p>
                      <p className="text-[11px] text-text-muted leading-snug">
                        New sign-ups receive 1 free semester ({config.semesterDurationDays}d) once;
                        renewal required after expiry.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={config.freeFirstSemesterEnabled}
                      onClick={() =>
                        setConfig((p) => ({
                          ...p,
                          freeFirstSemesterEnabled: !p.freeFirstSemesterEnabled,
                        }))
                      }
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border flex-shrink-0 transition-colors ${
                        config.freeFirstSemesterEnabled
                          ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300"
                          : "bg-bg-card border-border text-text-muted hover:text-text-primary"
                      }`}
                    >
                      {config.freeFirstSemesterEnabled ? "ON · 1st Sem Free" : "OFF · Paid Upfront"}
                    </button>
                  </div>
                </div>

                {/* Lifetime Plan */}
                <div className="rounded-2xl border border-border/80 bg-bg-sidebar/40 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-text-primary">Lifetime Pass</span>
                    <span className="studio-pill font-mono tabular-nums">
                      ৳{config.lifetimePriceBdt.toLocaleString()} · Forever
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                        Price (BDT)
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={config.lifetimePriceBdt}
                        onChange={(e) => {
                          const n = Number.parseInt(e.target.value, 10);
                          setConfig((p) => ({
                            ...p,
                            lifetimePriceBdt: Number.isNaN(n) ? 0 : n,
                          }));
                        }}
                        onBlur={() =>
                          setConfig((p) => ({
                            ...p,
                            lifetimePriceBdt: Math.max(1, p.lifetimePriceBdt || 1),
                          }))
                        }
                        className="studio-input w-full px-3 py-2 text-base sm:text-xs font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                        Badge
                      </label>
                      <input
                        type="text"
                        value={config.lifetimeBadge}
                        onChange={(e) => setConfig((p) => ({ ...p, lifetimeBadge: e.target.value }))}
                        className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                        Plan Title
                      </label>
                      <input
                        type="text"
                        value={config.lifetimeName}
                        onChange={(e) => setConfig((p) => ({ ...p, lifetimeName: e.target.value }))}
                        className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                      Description
                    </label>
                    <input
                      type="text"
                      value={config.lifetimeDescription}
                      onChange={(e) =>
                        setConfig((p) => ({ ...p, lifetimeDescription: e.target.value }))
                      }
                      className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Payment Channels */}
              <div className="rounded-2xl border border-border/80 bg-bg-sidebar/30 p-4 space-y-3">
                <div className="text-xs font-bold text-text-primary">
                  Payment Channels & Support Contacts
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                      bKash Number
                    </label>
                    <input
                      type="text"
                      value={config.bkashNumber}
                      placeholder="01XXXXXXXXX (blank disables bKash)"
                      onChange={(e) => setConfig((p) => ({ ...p, bkashNumber: e.target.value }))}
                      className="studio-input w-full px-3 py-2 text-base sm:text-xs font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                      bKash Account Type
                    </label>
                    <input
                      type="text"
                      value={config.bkashType}
                      placeholder="Personal / Merchant"
                      onChange={(e) => setConfig((p) => ({ ...p, bkashType: e.target.value }))}
                      className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                      Nagad Number
                    </label>
                    <input
                      type="text"
                      value={config.nagadNumber}
                      placeholder="01XXXXXXXXX (blank disables Nagad)"
                      onChange={(e) => setConfig((p) => ({ ...p, nagadNumber: e.target.value }))}
                      className="studio-input w-full px-3 py-2 text-base sm:text-xs font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                      Nagad Account Type
                    </label>
                    <input
                      type="text"
                      value={config.nagadType}
                      placeholder="Personal / Merchant"
                      onChange={(e) => setConfig((p) => ({ ...p, nagadType: e.target.value }))}
                      className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                      Support WhatsApp
                    </label>
                    <input
                      type="text"
                      value={config.supportWhatsapp}
                      placeholder="+8801XXXXXXXXX"
                      onChange={(e) => setConfig((p) => ({ ...p, supportWhatsapp: e.target.value }))}
                      className="studio-input w-full px-3 py-2 text-base sm:text-xs font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                      Support Email
                    </label>
                    <input
                      type="email"
                      value={config.supportEmail}
                      placeholder="support@example.com"
                      onChange={(e) => setConfig((p) => ({ ...p, supportEmail: e.target.value }))}
                      className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border/80">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-text-secondary flex items-center gap-1.5">
                    <CalendarPlus className="w-3.5 h-3.5 text-accent" /> Bulk-extend active Semester Passes:
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={180}
                    value={extendDays}
                    onChange={(e) => setExtendDays(Math.max(1, Number.parseInt(e.target.value, 10) || 1))}
                    className="studio-input w-20 px-2.5 py-1.5 text-base sm:text-xs font-mono tabular-nums"
                  />
                  <button
                    type="button"
                    disabled={extending}
                    onClick={handleBulkExtend}
                    className="px-3 py-1.5 rounded-xl bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-primary font-mono tabular-nums transition-colors disabled:opacity-50"
                  >
                    {extending ? "Extending..." : `+${extendDays}d to All`}
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  {hasCustom && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleReset}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors disabled:opacity-50"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Reset
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSave}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold shadow-sm hover:opacity-95 transition-colors disabled:opacity-50"
                  >
                    {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    Save Pricing & Channels
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
