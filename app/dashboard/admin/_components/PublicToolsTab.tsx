"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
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
      <div className="glass-card p-8 flex items-center justify-center gap-2 text-xs text-text-secondary">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading public tool datasets...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Public Tools & Campus Datasets</h2>
          <p className="text-xs text-text-secondary mt-0.5">
            Tweak UniChat rooms & rules, Hackathons BD, Bus Routes & Stops, Campus Guide (Rooms/Clubs/FAQs), Blood Donors, and CP Leaderboard.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5 p-1 rounded-xl border border-border bg-bg-card">
          {(
            [
              { id: "unichat", label: `UniChat (${unichatConfig.rooms.length})`, icon: MessageSquareHeart },
              { id: "hackathons", label: `Hackathons (${hackathons.length})`, icon: Rocket },
              { id: "bus", label: `Bus Routes (${busRoutes.length})`, icon: Bus },
              { id: "campus", label: `Campus Guide (${campusGuide.places.length + campusGuide.clubs.length + campusGuide.faqs.length})`, icon: Compass },
              { id: "blood", label: `Blood Donors (${bloodDonors.length})`, icon: Droplets },
              { id: "cp", label: `CP Profiles (${cpProfiles.length})`, icon: Trophy },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSub(t.id)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold ${
                sub === t.id ? "bg-amber-400 text-slate-950" : "text-text-secondary hover:text-text-primary"
              }`}
            >
              <t.icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          ))}
        </div>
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
        <div className="space-y-3">
          <div className="flex justify-between items-center gap-2">
            <div className="text-xs text-text-secondary">
              {customFlags.hackathons ? "Serving Admin live override." : "Serving built-in Hackathons catalog."}
            </div>
            <div className="flex gap-2">
              {customFlags.hackathons && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleResetKey(SITE_CONFIG_KEYS.hackathons, "Hackathons BD")}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-border text-xs font-semibold"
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
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold"
              >
                <Plus className="w-3.5 h-3.5" /> Add Event
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {hackathons.map((ev, idx) => (
              <div key={ev.id} className="glass-card p-3.5 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap gap-1.5 text-[10px]">
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 font-bold">
                      {ev.category}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-bg-input border border-border font-semibold">
                      {ev.mode}
                    </span>
                    <span className="text-text-muted">{ev.dateStart}{ev.dateEnd ? ` – ${ev.dateEnd}` : ""}</span>
                  </div>
                  <div className="text-xs font-bold text-text-primary mt-1">{ev.title}</div>
                  <div className="text-[11px] text-text-secondary">{ev.organizer} · {ev.venue}</div>
                </div>
                <div className="flex gap-1 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => setEditHack({ idx, data: { ...ev }, tagsStr: ev.tags.join(", ") })}
                    className="p-1.5 rounded-lg border border-border hover:border-accent text-text-secondary"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void removeHackathon(idx)}
                    className="p-1.5 rounded-lg border border-red-500/20 text-red-500 hover:bg-red-500/10"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Bus Routes Editor + Past Alerts */}
      {sub === "bus" && (
        <div className="space-y-4">
          <div className="glass-card p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold">SEU Shuttle Routes & Pickup Stops (JSON)</h3>
                <p className="text-xs text-text-secondary">
                  Edit route names, return times, colors, or stop coordinates & pickup times. Validated before saving.
                </p>
              </div>
              <div className="flex gap-2">
                {customFlags.busRoutes && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleResetKey(SITE_CONFIG_KEYS.busRoutes, "Bus Routes")}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-border text-xs font-semibold"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Reset
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSaveBusRoutes}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold"
                >
                  <Save className="w-3.5 h-3.5" /> Save Bus Routes
                </button>
              </div>
            </div>
            <textarea
              rows={16}
              value={busJsonDraft}
              onChange={(e) => setBusJsonDraft(e.target.value)}
              className="w-full rounded-xl bg-bg-input border border-border p-3 font-mono text-[11px]"
            />
          </div>

          <div className="glass-card p-4 space-y-2.5">
            <h3 className="text-sm font-bold">Recent Route Alerts ({busUpdates.length})</h3>
            {busUpdates.length === 0 ? (
              <p className="text-xs text-text-muted">No bus alerts posted yet.</p>
            ) : (
              busUpdates.map((u) => (
                <div
                  key={u.id}
                  className="p-2.5 rounded-xl border border-border bg-bg-input/40 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold">{u.routeName}</div>
                    <div className="text-[11px] text-text-secondary">{u.message}</div>
                    <div className="text-[10px] text-text-muted">{u.author} · {u.createdAt}</div>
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
                    className="p-1.5 rounded-lg border border-red-500/20 text-red-500 hover:bg-red-500/10"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Campus Guide Places / Clubs / Policy FAQs */}
      {sub === "campus" && (
        <div className="glass-card p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold">Campus Rooms, Student Clubs & Policy FAQs (JSON)</h3>
              <p className="text-xs text-text-secondary">
                Edit Tejgaon rooms/offices ({campusGuide.places.length}), SEU clubs ({campusGuide.clubs.length}), and academic policy FAQs ({campusGuide.faqs.length}) shown on /tools/seu-hub.
              </p>
            </div>
            <div className="flex gap-2">
              {customFlags.campusGuide && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleResetKey(SITE_CONFIG_KEYS.campusGuide, "Campus Guide")}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-border text-xs font-semibold"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Reset
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={handleSaveCampusGuide}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold"
              >
                <Save className="w-3.5 h-3.5" /> Save Campus Guide
              </button>
            </div>
          </div>
          <textarea
            rows={18}
            value={campusJsonDraft}
            onChange={(e) => setCampusJsonDraft(e.target.value)}
            className="w-full rounded-xl bg-bg-input border border-border p-3 font-mono text-[11px]"
          />
        </div>
      )}

      {/* Blood Donors */}
      {sub === "blood" && (
        <div className="space-y-2">
          {bloodDonors.length === 0 ? (
            <div className="glass-card p-6 text-center text-xs text-text-muted">No registered blood donors yet.</div>
          ) : (
            bloodDonors.map((d) => (
              <div key={d.id} className="glass-card p-3.5 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-red-500/15 text-red-500 font-bold">{d.bloodGroup}</span>
                    <span>{d.name}</span>
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${d.isAvailable ? "bg-emerald-500/15 text-emerald-500" : "bg-slate-500/20 text-text-muted"}`}>
                      {d.isAvailable ? "AVAILABLE" : "PAUSED"}
                    </span>
                  </div>
                  <div className="text-[11px] text-text-muted mt-0.5">
                    {d.phone} · {d.department || "SEU"} {d.batch ? `Batch ${d.batch}` : ""}{" "}
                    {d.lastDonateDate ? `· Last donated ${d.lastDonateDate}` : ""}
                  </div>
                </div>
                <div className="flex gap-1.5">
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
                    className="px-2.5 py-1 rounded-lg border border-border text-xs font-semibold"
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
                    className="p-1.5 rounded-lg border border-red-500/20 text-red-500 hover:bg-red-500/10"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* CP Leaderboard Profiles */}
      {sub === "cp" && (
        <div className="space-y-2">
          {cpProfiles.length === 0 ? (
            <div className="glass-card p-6 text-center text-xs text-text-muted">No Codeforces profiles linked yet.</div>
          ) : (
            cpProfiles.map((p) => (
              <div key={p.id} className="glass-card p-3.5 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold flex items-center gap-2">
                    <span className="font-mono text-accent">{p.handle}</span>
                    <span>({p.userName})</span>
                    <span className="px-2 py-0.5 rounded bg-bg-input border border-border text-[10px] capitalize">
                      {p.cfRank}
                    </span>
                  </div>
                  <div className="text-[11px] text-text-muted mt-0.5">
                    Rating {p.rating} (Max {p.maxRating}) · {p.recentSolved} recent solves {p.batch ? `· Batch ${p.batch}` : ""}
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
                  className="p-1.5 rounded-lg border border-red-500/20 text-red-500 hover:bg-red-500/10"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* Hackathon Modal */}
      {editHack && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-card max-w-lg w-full p-5 space-y-3 max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">{editHack.idx !== null ? "Edit Event" : "Add Hackathon / Competition"}</h3>
              <button type="button" onClick={() => setEditHack(null)}><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <input
                type="text"
                placeholder="Event Title"
                value={editHack.data.title}
                onChange={(e) => setEditHack({ ...editHack, data: { ...editHack.data, title: e.target.value } })}
                className="col-span-2 rounded-xl bg-bg-input border border-border px-3 py-2"
              />
              <input
                type="text"
                placeholder="Organizer"
                value={editHack.data.organizer}
                onChange={(e) => setEditHack({ ...editHack, data: { ...editHack.data, organizer: e.target.value } })}
                className="rounded-xl bg-bg-input border border-border px-3 py-2"
              />
              <input
                type="text"
                placeholder="Venue"
                value={editHack.data.venue}
                onChange={(e) => setEditHack({ ...editHack, data: { ...editHack.data, venue: e.target.value } })}
                className="rounded-xl bg-bg-input border border-border px-3 py-2"
              />
              <input
                type="date"
                value={editHack.data.dateStart}
                onChange={(e) => setEditHack({ ...editHack, data: { ...editHack.data, dateStart: e.target.value } })}
                className="rounded-xl bg-bg-input border border-border px-3 py-2"
              />
              <input
                type="date"
                value={editHack.data.dateEnd || ""}
                onChange={(e) => setEditHack({ ...editHack, data: { ...editHack.data, dateEnd: e.target.value || undefined } })}
                className="rounded-xl bg-bg-input border border-border px-3 py-2"
              />
              <select
                value={editHack.data.category}
                onChange={(e) =>
                  setEditHack({
                    ...editHack,
                    data: { ...editHack.data, category: e.target.value as HackathonCategory },
                  })
                }
                className="rounded-xl bg-bg-input border border-border px-3 py-2"
              >
                <option value="Hackathon">Hackathon</option>
                <option value="ICPC / CP">ICPC / CP</option>
                <option value="AI / ML">AI / ML</option>
                <option value="Datathon">Datathon</option>
                <option value="CTF / Cyber">CTF / Cyber</option>
              </select>
              <select
                value={editHack.data.mode}
                onChange={(e) =>
                  setEditHack({
                    ...editHack,
                    data: { ...editHack.data, mode: e.target.value as HackathonMode },
                  })
                }
                className="rounded-xl bg-bg-input border border-border px-3 py-2"
              >
                <option value="In-Person">In-Person</option>
                <option value="Online">Online</option>
                <option value="Hybrid">Hybrid</option>
              </select>
              <input
                type="text"
                placeholder="Prize Pool (optional)"
                value={editHack.data.prizePool || ""}
                onChange={(e) => setEditHack({ ...editHack, data: { ...editHack.data, prizePool: e.target.value || undefined } })}
                className="rounded-xl bg-bg-input border border-border px-3 py-2"
              />
              <input
                type="url"
                placeholder="Registration https://... (optional)"
                value={editHack.data.registrationUrl || ""}
                onChange={(e) =>
                  setEditHack({ ...editHack, data: { ...editHack.data, registrationUrl: e.target.value || undefined } })
                }
                className="rounded-xl bg-bg-input border border-border px-3 py-2"
              />
              <input
                type="text"
                placeholder="Tags (comma separated)"
                value={editHack.tagsStr}
                onChange={(e) => setEditHack({ ...editHack, tagsStr: e.target.value })}
                className="col-span-2 rounded-xl bg-bg-input border border-border px-3 py-2"
              />
              <textarea
                rows={3}
                placeholder="Summary"
                value={editHack.data.summary}
                onChange={(e) => setEditHack({ ...editHack, data: { ...editHack.data, summary: e.target.value } })}
                className="col-span-2 rounded-xl bg-bg-input border border-border px-3 py-2"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditHack(null)} className="px-3 py-1.5 rounded-xl border border-border text-xs">Cancel</button>
              <button type="button" disabled={busy} onClick={saveHackathonItem} className="px-4 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold">Save</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
