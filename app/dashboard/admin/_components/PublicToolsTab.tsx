"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { acquireBodyScrollLock } from "@/lib/scroll-lock";
import {
  Bus,
  Rocket,
  Compass,
  Droplets,
  Trophy,
  MessageSquareHeart,
  Plus,
  Trash2,
  Save,
  RotateCcw,
  Loader2,
  Pencil,
  X,
} from "lucide-react";
import {
  deleteAdminBloodDonor,
  deleteAdminBusUpdate,
  deleteAdminCpProfile,
  getAdminPublicToolsData,
  saveAdminBusRoutes,
  saveAdminCampusGuide,
  saveAdminHackathons,
  updateAdminBloodDonor,
} from "../actions/public-tools";
import { resetSiteConfigKey } from "../actions/settings";
import {
  DEFAULT_UNICHAT_CONFIG,
  SITE_CONFIG_KEYS,
  type CampusGuideConfig,
  type UniChatConfig,
} from "@/lib/site-config-types";
import { UniChatAdminPanel } from "./UniChatAdminPanel";
import type { BusRoute } from "@/lib/bus-schedules";
import type { HackathonCategory, HackathonEvent, HackathonMode } from "@/lib/hackathons-data";
import {
  StudioEmptyState,
  StudioSection,
  StudioToolbar,
} from "@/components/studio/StudioUI";

type PublicSub = "unichat" | "bus" | "hackathons" | "campus" | "blood" | "cp";

export function PublicToolsTab() {
  const [sub, setSub] = useState<PublicSub>("unichat");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [unichatConfig, setUnichatConfig] = useState<UniChatConfig>(DEFAULT_UNICHAT_CONFIG);
  const [busRoutes, setBusRoutes] = useState<BusRoute[]>([]);
  const [busJsonDraft, setBusJsonDraft] = useState("");
  const [busUpdates, setBusUpdates] = useState<
    Array<{ id: string; routeName: string; status: string; message: string; author: string; createdAt: string }>
  >([]);
  const [hackathons, setHackathons] = useState<HackathonEvent[]>([]);
  const [campusGuide, setCampusGuide] = useState<CampusGuideConfig>({ places: [], clubs: [], faqs: [] });
  const [campusJsonDraft, setCampusJsonDraft] = useState("");
  const [bloodDonors, setBloodDonors] = useState<
    Array<{
      id: string;
      name: string;
      bloodGroup: string;
      phone: string;
      department: string | null;
      batch: string | null;
      isAvailable: boolean;
      lastDonateDate: string | null;
    }>
  >([]);
  const [cpProfiles, setCpProfiles] = useState<
    Array<{
      id: string;
      handle: string;
      displayName: string | null;
      batch: string | null;
      rating: number;
      maxRating: number;
      cfRank: string;
      recentSolved: number;
      userName: string;
    }>
  >([]);
  const [customFlags, setCustomFlags] = useState({
    busRoutes: false,
    hackathons: false,
    campusGuide: false,
    unichatConfig: false,
  });

  // Hackathon modal
  const [editHack, setEditHack] = useState<{
    idx: number | null;
    data: HackathonEvent;
    tagsStr: string;
  } | null>(null);

  const hasOpenModal = Boolean(editHack);

  useEffect(() => {
    if (!hasOpenModal) return;
    const releaseLock = acquireBodyScrollLock();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setEditHack(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      releaseLock();
    };
  }, [hasOpenModal]);

  const load = async () => {
    setLoading(true);
    const res = await getAdminPublicToolsData();
    if (res.success && res.data) {
      setUnichatConfig(res.data.unichatConfig);
      setBusRoutes(res.data.busRoutes);
      setBusJsonDraft(JSON.stringify(res.data.busRoutes, null, 2));
      setBusUpdates(res.data.busUpdates);
      setHackathons(res.data.hackathons);
      setCampusGuide(res.data.campusGuide);
      setCampusJsonDraft(JSON.stringify(res.data.campusGuide, null, 2));
      setBloodDonors(res.data.bloodDonors);
      setCpProfiles(res.data.cpProfiles);
      setCustomFlags(res.data.customFlags);
    } else {
      toast.error(res.error || "Failed to load public tools data");
    }
    setLoading(false);
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, []);

  const handleSaveBusRoutes = async () => {
    try {
      const parsed = JSON.parse(busJsonDraft);
      setBusy(true);
      const res = await saveAdminBusRoutes(parsed);
      if (res.success && res.data) {
        setBusRoutes(res.data);
        setCustomFlags((p) => ({ ...p, busRoutes: true }));
        toast.success(`Saved ${res.data.length} bus routes live to /tools/bus.`);
      } else {
        toast.error(res.error || "Bus routes validation failed");
      }
      setBusy(false);
    } catch {
      toast.error("Invalid JSON syntax for bus routes.");
    }
  };

  const handleSaveCampusGuide = async () => {
    try {
      const parsed = JSON.parse(campusJsonDraft);
      setBusy(true);
      const res = await saveAdminCampusGuide(parsed);
      if (res.success && res.data) {
        setCampusGuide(res.data);
        setCustomFlags((p) => ({ ...p, campusGuide: true }));
        toast.success("Saved Campus Guide (Places, Clubs & FAQs) live to /tools/seu-hub.");
      } else {
        toast.error(res.error || "Campus guide validation failed");
      }
      setBusy(false);
    } catch {
      toast.error("Invalid JSON syntax for campus guide.");
    }
  };

  const handleResetKey = async (key: typeof SITE_CONFIG_KEYS[keyof typeof SITE_CONFIG_KEYS], label: string) => {
    if (!window.confirm(`Reset ${label} back to default built-in data?`)) return;
    setBusy(true);
    const res = await resetSiteConfigKey(key);
    if (res.success) {
      toast.success(`${label} reset to defaults.`);
      await load();
    } else {
      toast.error(res.error || "Reset failed");
    }
    setBusy(false);
  };

  const saveHackathonItem = async () => {
    if (!editHack) return;
    const item: HackathonEvent = {
      ...editHack.data,
      id:
        editHack.data.id.trim() ||
        editHack.data.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .slice(0, 60) ||
        `hack-${Date.now()}`,
      tags: editHack.tagsStr
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 10),
    };
    const next =
      editHack.idx !== null
        ? hackathons.map((h, i) => (i === editHack.idx ? item : h))
        : [item, ...hackathons];

    setBusy(true);
    const res = await saveAdminHackathons(next);
    if (res.success && res.data) {
      setHackathons(res.data);
      setCustomFlags((p) => ({ ...p, hackathons: true }));
      setEditHack(null);
      toast.success("Hackathons BD updated live.");
    } else {
      toast.error(res.error || "Validation failed");
    }
    setBusy(false);
  };

  const removeHackathon = async (idx: number) => {
    if (!window.confirm("Remove this hackathon listing?")) return;
    const next = hackathons.filter((_, i) => i !== idx);
    setBusy(true);
    const res = await saveAdminHackathons(next);
    if (res.success && res.data) {
      setHackathons(res.data);
      toast.success("Hackathon removed.");
    } else {
      toast.error(res.error || "Delete failed");
    }
    setBusy(false);
  };

  if (loading) {
    return (
      <div className="studio-card p-10 flex items-center justify-center gap-2.5 text-sm text-text-secondary">
        <Loader2 className="w-4 h-4 animate-spin text-accent" />
        <span>Loading public tool datasets...</span>
      </div>
    );
  }

  const activeOverridesCount = Object.values(customFlags).filter(Boolean).length;

  return (
    <div className="space-y-5">
      {/* Top Studio Header Bar */}
      <div className="studio-surface p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-400 to-teal-500 text-slate-950 flex items-center justify-center flex-shrink-0 shadow-sm">
            <Compass className="w-4 h-4" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm sm:text-base font-bold text-text-primary tracking-tight">
                Public Tools & Campus Datasets
              </h2>
              <span className="studio-pill font-mono tabular-nums">
                {activeOverridesCount} / 4 overrides live
              </span>
            </div>
            <p className="text-xs text-text-muted">
              Tweak UniChat rooms & rules, Hackathons BD, Bus Routes & Stops, Campus Guide (Rooms/Clubs/FAQs), Blood Donors, and CP Leaderboard.
            </p>
          </div>
        </div>
      </div>

      {/* Segmented Sub-Tab Bar */}
      <div
        role="tablist"
        aria-label="Public Tools Datasets"
        className="p-1.5 rounded-2xl bg-bg-sidebar/70 border border-border/80 flex items-center gap-1 overflow-x-auto hide-scrollbar"
      >
        {(
          [
            { id: "unichat", label: "UniChat", count: unichatConfig.rooms.length, icon: MessageSquareHeart, custom: customFlags.unichatConfig },
            { id: "hackathons", label: "Hackathons", count: hackathons.length, icon: Rocket, custom: customFlags.hackathons },
            { id: "bus", label: "Bus Routes", count: busRoutes.length, icon: Bus, custom: customFlags.busRoutes },
            { id: "campus", label: "Campus Guide", count: campusGuide.places.length + campusGuide.clubs.length + campusGuide.faqs.length, icon: Compass, custom: customFlags.campusGuide },
            { id: "blood", label: "Blood Donors", count: bloodDonors.length, icon: Droplets, custom: false },
            { id: "cp", label: "CP Profiles", count: cpProfiles.length, icon: Trophy, custom: false },
          ] as const
        ).map((t) => {
          const active = sub === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSub(t.id)}
              className={`flex-shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                active
                  ? "bg-bg-card text-text-primary border border-accent/40 shadow-sm"
                  : "text-text-secondary hover:text-text-primary hover:bg-bg-card/50 border border-transparent"
              }`}
            >
              <t.icon className={`w-3.5 h-3.5 ${active ? "text-accent" : ""}`} />
              <span>{t.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded-full font-mono text-[10px] font-bold tabular-nums ${
                  active ? "bg-accent/15 text-accent" : "bg-bg-input text-text-muted"
                }`}
              >
                {t.count}
              </span>
              {t.custom && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" title="Custom override active" />}
            </button>
          );
        })}
      </div>

      {/* UniChat Channels, Slow Mode, Word Filter & Broadcast */}
      {sub === "unichat" && (
        <UniChatAdminPanel
          key={JSON.stringify(unichatConfig)}
          initialConfig={unichatConfig}
          hasCustom={customFlags.unichatConfig}
          onReload={load}
        />
      )}

      {/* Hackathons CRUD */}
      {sub === "hackathons" && (
        <div className="space-y-4">
          <StudioToolbar className="justify-between">
            <div className="flex flex-wrap items-center gap-2 text-xs text-text-secondary">
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                  customFlags.hackathons
                    ? "bg-emerald-500/15 border-emerald-500/25 text-emerald-700 dark:text-emerald-300"
                    : "bg-bg-input border-border text-text-muted"
                }`}
              >
                {customFlags.hackathons ? "Live Override" : "Built-in Catalog"}
              </span>
              <span>
                {customFlags.hackathons ? "Serving Admin live override." : "Serving built-in Hackathons catalog."}
              </span>
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
              {customFlags.hackathons && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleResetKey(SITE_CONFIG_KEYS.hackathons, "Hackathons BD")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors disabled:opacity-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Reset
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  setEditHack({
                    idx: null,
                    data: {
                      id: "",
                      title: "",
                      organizer: "",
                      dateStart: new Date().toISOString().slice(0, 10),
                      venue: "Dhaka, Bangladesh",
                      mode: "In-Person",
                      category: "Hackathon",
                      prizePool: "",
                      registrationUrl: "",
                      summary: "",
                      tags: [],
                    },
                    tagsStr: "Dhaka, University",
                  })
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold shadow-sm hover:opacity-95 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" /> Add Event
              </button>
            </div>
          </StudioToolbar>

          {hackathons.length === 0 ? (
            <StudioEmptyState
              icon={<Rocket className="w-6 h-6" />}
              title="No hackathons listed"
              description="Add an upcoming Bangladesh hackathon, ICPC contest, or datathon."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {hackathons.map((ev, idx) => (
                <div
                  key={ev.id}
                  className="studio-card p-4 hover:border-border-hover transition-colors flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/25 text-amber-700 dark:text-amber-300 font-bold">
                        {ev.category}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-bg-input border border-border font-semibold text-text-secondary">
                        {ev.mode}
                      </span>
                      <span className="font-mono tabular-nums text-text-muted">
                        {ev.dateStart}{ev.dateEnd ? ` – ${ev.dateEnd}` : ""}
                      </span>
                    </div>
                    <div className="text-xs sm:text-[13px] font-bold text-text-primary leading-snug">
                      {ev.title}
                    </div>
                    <div className="text-[11px] text-text-secondary">
                      {ev.organizer} · {ev.venue}
                    </div>
                  </div>
                  <div className="flex gap-1.5 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => setEditHack({ idx, data: { ...ev }, tagsStr: ev.tags.join(", ") })}
                      className="p-1.5 rounded-lg bg-bg-card border border-border hover:border-accent text-text-secondary hover:text-text-primary transition-colors"
                      aria-label="Edit hackathon"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void removeHackathon(idx)}
                      className="p-1.5 rounded-lg border border-red-500/25 text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors disabled:opacity-50"
                      aria-label="Delete hackathon"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Bus Routes Editor + Past Alerts */}
      {sub === "bus" && (
        <div className="space-y-4">
          <StudioSection
            title="SEU Shuttle Routes & Pickup Stops (JSON)"
            subtitle="Edit route names, return times, colors, or stop coordinates & pickup times. Validated before saving."
            badge={
              <span className="studio-pill font-mono tabular-nums">
                {busRoutes.length} routes
              </span>
            }
            actions={
              <div className="flex items-center gap-2">
                {customFlags.busRoutes && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleResetKey(SITE_CONFIG_KEYS.busRoutes, "Bus Routes")}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors disabled:opacity-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Reset
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSaveBusRoutes}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold shadow-sm hover:opacity-95 transition-colors disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" /> Save Bus Routes
                </button>
              </div>
            }
          >
            <textarea
              rows={16}
              value={busJsonDraft}
              onChange={(e) => setBusJsonDraft(e.target.value)}
              className="studio-input w-full p-3.5 font-mono text-base sm:text-xs leading-relaxed"
            />
          </StudioSection>

          <StudioSection
            title="Recent Route Alerts"
            subtitle="Live shuttle delay or route change alerts posted by drivers and admins."
            badge={
              <span className="studio-pill font-mono tabular-nums">
                {busUpdates.length} alerts
              </span>
            }
          >
            {busUpdates.length === 0 ? (
              <p className="text-xs text-text-muted py-2">No bus alerts posted yet.</p>
            ) : (
              <div className="space-y-2">
                {busUpdates.map((u) => (
                  <div
                    key={u.id}
                    className="p-3 rounded-xl border border-border/80 bg-bg-sidebar/40 hover:border-border-hover transition-colors flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-xs font-bold text-text-primary">{u.routeName}</div>
                      <div className="text-[11px] text-text-secondary">{u.message}</div>
                      <div className="text-[10px] font-mono tabular-nums text-text-muted">
                        {u.author} · {u.createdAt}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        const res = await deleteAdminBusUpdate(u.id);
                        if (res.success) {
                          toast.success("Bus alert deleted.");
                          await load();
                        } else toast.error(res.error || "Delete failed");
                        setBusy(false);
                      }}
                      className="p-1.5 rounded-lg border border-red-500/25 text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors disabled:opacity-50"
                      aria-label="Delete bus alert"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </StudioSection>
        </div>
      )}

      {/* Campus Guide Places / Clubs / Policy FAQs */}
      {sub === "campus" && (
        <StudioSection
          title="Campus Rooms, Student Clubs & Policy FAQs (JSON)"
          subtitle={`Edit Tejgaon rooms/offices (${campusGuide.places.length}), SEU clubs (${campusGuide.clubs.length}), and academic policy FAQs (${campusGuide.faqs.length}) shown on /tools/seu-hub.`}
          badge={
            <span className="studio-pill font-mono tabular-nums">
              {campusGuide.places.length} places · {campusGuide.clubs.length} clubs · {campusGuide.faqs.length} FAQs
            </span>
          }
          actions={
            <div className="flex items-center gap-2">
              {customFlags.campusGuide && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleResetKey(SITE_CONFIG_KEYS.campusGuide, "Campus Guide")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors disabled:opacity-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Reset
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={handleSaveCampusGuide}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold shadow-sm hover:opacity-95 transition-colors disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" /> Save Campus Guide
              </button>
            </div>
          }
        >
          <textarea
            rows={18}
            value={campusJsonDraft}
            onChange={(e) => setCampusJsonDraft(e.target.value)}
            className="studio-input w-full p-3.5 font-mono text-base sm:text-xs leading-relaxed"
          />
        </StudioSection>
      )}

      {/* Blood Donors */}
      {sub === "blood" && (
        bloodDonors.length === 0 ? (
          <StudioEmptyState
            icon={<Droplets className="w-6 h-6" />}
            iconAccent="from-rose-400 to-red-500"
            title="No registered blood donors yet"
            description="Student donor cards added via the Blood Bank tool will appear here for moderation."
          />
        ) : (
          <div className="space-y-2.5">
            {bloodDonors.map((d) => (
              <div
                key={d.id}
                className="studio-card p-3.5 sm:p-4 hover:border-border-hover transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="text-xs sm:text-[13px] font-bold text-text-primary flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-red-500/15 border border-red-500/25 text-red-700 dark:text-red-300 font-mono font-bold text-[11px]">
                      {d.bloodGroup}
                    </span>
                    <span>{d.name}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        d.isAvailable
                          ? "bg-emerald-500/15 border-emerald-500/25 text-emerald-700 dark:text-emerald-300"
                          : "bg-bg-input border-border text-text-muted"
                      }`}
                    >
                      {d.isAvailable ? "AVAILABLE" : "PAUSED"}
                    </span>
                  </div>
                  <div className="text-[11px] text-text-muted flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="font-mono tabular-nums text-text-secondary">{d.phone}</span>
                    <span>· {d.department || "SEU"}</span>
                    {d.batch && <span className="font-mono tabular-nums">Batch {d.batch}</span>}
                    {d.lastDonateDate && (
                      <span className="font-mono tabular-nums">· Last donated {d.lastDonateDate}</span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      const res = await updateAdminBloodDonor(d.id, { isAvailable: !d.isAvailable });
                      if (res.success) {
                        toast.success("Donor availability updated.");
                        await load();
                      } else toast.error(res.error || "Update failed");
                      setBusy(false);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors disabled:opacity-50"
                  >
                    {d.isAvailable ? "Pause" : "Activate"}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      if (!window.confirm(`Remove blood donor ${d.name}?`)) return;
                      setBusy(true);
                      const res = await deleteAdminBloodDonor(d.id);
                      if (res.success) {
                        toast.success("Donor removed.");
                        await load();
                      } else toast.error(res.error || "Remove failed");
                      setBusy(false);
                    }}
                    className="p-1.5 rounded-lg border border-red-500/25 text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors disabled:opacity-50"
                    aria-label="Remove blood donor"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {/* CP Leaderboard Profiles */}
      {sub === "cp" && (
        cpProfiles.length === 0 ? (
          <StudioEmptyState
            icon={<Trophy className="w-6 h-6" />}
            title="No Codeforces profiles linked yet"
            description="Student handles synced on the Competitive Programming leaderboard will appear here."
          />
        ) : (
          <div className="space-y-2.5">
            {cpProfiles.map((p) => (
              <div
                key={p.id}
                className="studio-card p-3.5 sm:p-4 hover:border-border-hover transition-colors flex items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="text-xs sm:text-[13px] font-bold text-text-primary flex flex-wrap items-center gap-2">
                    <span className="font-mono text-accent">{p.handle}</span>
                    <span className="text-text-secondary font-medium">({p.userName})</span>
                    <span className="px-2 py-0.5 rounded-full bg-bg-input border border-border text-[10px] font-semibold capitalize text-text-secondary">
                      {p.cfRank}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-text-muted">
                    Rating {p.rating} (Max {p.maxRating}) · {p.recentSolved} recent solves
                    {p.batch ? ` · Batch ${p.batch}` : ""}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    if (!window.confirm(`Remove Codeforces handle "${p.handle}" from leaderboard?`)) return;
                    setBusy(true);
                    const res = await deleteAdminCpProfile(p.id);
                    if (res.success) {
                      toast.success("CP profile removed.");
                      await load();
                    } else toast.error(res.error || "Remove failed");
                    setBusy(false);
                  }}
                  className="p-1.5 rounded-lg border border-red-500/25 text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors disabled:opacity-50"
                  aria-label="Remove Codeforces profile"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )
      )}

      {/* Hackathon Modal */}
      {editHack && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center modal-safe"
          onClick={() => setEditHack(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={editHack.idx !== null ? "Edit Event" : "Add Hackathon / Competition"}
            className="modal-surface max-w-lg w-full overflow-hidden max-h-[90dvh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-border/80 bg-bg-sidebar/50 flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-text-primary">
                {editHack.idx !== null ? "Edit Event" : "Add Hackathon / Competition"}
              </h3>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setEditHack(null)}
                className="p-1 rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-card transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 grid grid-cols-2 gap-3 overflow-y-auto">
              <div className="col-span-2">
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Event Title
                </label>
                <input
                  type="text"
                  placeholder="Event Title"
                  value={editHack.data.title}
                  onChange={(e) => setEditHack({ ...editHack, data: { ...editHack.data, title: e.target.value } })}
                  className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Organizer
                </label>
                <input
                  type="text"
                  placeholder="Organizer"
                  value={editHack.data.organizer}
                  onChange={(e) => setEditHack({ ...editHack, data: { ...editHack.data, organizer: e.target.value } })}
                  className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Venue
                </label>
                <input
                  type="text"
                  placeholder="Venue"
                  value={editHack.data.venue}
                  onChange={(e) => setEditHack({ ...editHack, data: { ...editHack.data, venue: e.target.value } })}
                  className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Start Date
                </label>
                <input
                  type="date"
                  value={editHack.data.dateStart}
                  onChange={(e) => setEditHack({ ...editHack, data: { ...editHack.data, dateStart: e.target.value } })}
                  className="studio-input w-full px-3 py-2 text-base sm:text-xs font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  End Date (optional)
                </label>
                <input
                  type="date"
                  value={editHack.data.dateEnd || ""}
                  onChange={(e) => setEditHack({ ...editHack, data: { ...editHack.data, dateEnd: e.target.value || undefined } })}
                  className="studio-input w-full px-3 py-2 text-base sm:text-xs font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Category
                </label>
                <select
                  value={editHack.data.category}
                  onChange={(e) =>
                    setEditHack({
                      ...editHack,
                      data: { ...editHack.data, category: e.target.value as HackathonCategory },
                    })
                  }
                  className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                >
                  <option value="Hackathon">Hackathon</option>
                  <option value="ICPC / CP">ICPC / CP</option>
                  <option value="AI / ML">AI / ML</option>
                  <option value="Datathon">Datathon</option>
                  <option value="CTF / Cyber">CTF / Cyber</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Mode
                </label>
                <select
                  value={editHack.data.mode}
                  onChange={(e) =>
                    setEditHack({
                      ...editHack,
                      data: { ...editHack.data, mode: e.target.value as HackathonMode },
                    })
                  }
                  className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                >
                  <option value="In-Person">In-Person</option>
                  <option value="Online">Online</option>
                  <option value="Hybrid">Hybrid</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Prize Pool (optional)
                </label>
                <input
                  type="text"
                  placeholder="Prize Pool"
                  value={editHack.data.prizePool || ""}
                  onChange={(e) => setEditHack({ ...editHack, data: { ...editHack.data, prizePool: e.target.value || undefined } })}
                  className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Registration URL (optional)
                </label>
                <input
                  type="url"
                  placeholder="https://..."
                  value={editHack.data.registrationUrl || ""}
                  onChange={(e) =>
                    setEditHack({ ...editHack, data: { ...editHack.data, registrationUrl: e.target.value || undefined } })
                  }
                  className="studio-input w-full px-3 py-2 text-base sm:text-xs font-mono"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Tags (comma separated)
                </label>
                <input
                  type="text"
                  placeholder="Dhaka, University, AI"
                  value={editHack.tagsStr}
                  onChange={(e) => setEditHack({ ...editHack, tagsStr: e.target.value })}
                  className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Summary
                </label>
                <textarea
                  rows={3}
                  placeholder="Summary"
                  value={editHack.data.summary}
                  onChange={(e) => setEditHack({ ...editHack, data: { ...editHack.data, summary: e.target.value } })}
                  className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-border/80 bg-bg-sidebar/30 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditHack(null)}
                className="px-3.5 py-2 rounded-xl bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={saveHackathonItem}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold shadow-sm hover:opacity-95 transition-colors disabled:opacity-50"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
