"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Bell,
  Calendar,
  Coins,
  Plus,
  Pencil,
  Trash2,
  RefreshCw,
  RotateCcw,
  Upload,
  Download,
  Loader2,
  Search,
  X,
} from "lucide-react";
import {
  deleteSeuCalendarEvent,
  deleteSeuNotice,
  deleteSeuTuitionProgram,
  getAdminSeuSnapshots,
  importSeuSnapshotJson,
  resetSeuSnapshotToBundled,
  updateSeuAdmissionFeesAndWaivers,
  upsertSeuCalendarEvent,
  upsertSeuNotice,
  upsertSeuTuitionProgram,
} from "../actions/seu-data";
import { syncOfficialSeuDirectory } from "../actions";
import type {
  OfficialAdmissionFeeItem,
  OfficialCalendarItem,
  OfficialProgramTuition,
  OfficialSeuCalendarPayload,
  OfficialSeuNotice,
  OfficialSeuNoticesPayload,
  OfficialSeuTuitionPayload,
  OfficialWaiverSlab,
} from "@/lib/seu-live-sync";

type Section = "notices" | "calendar" | "tuition";

export function SeuDataTab() {
  const [section, setSection] = useState<Section>("notices");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [search, setSearch] = useState("");
  const [calSystem, setCalSystem] = useState<"ALL" | "Trimester" | "Bi-Semester">("ALL");

  const [notices, setNotices] = useState<OfficialSeuNoticesPayload | null>(null);
  const [calendar, setCalendar] = useState<OfficialSeuCalendarPayload | null>(null);
  const [tuition, setTuition] = useState<OfficialSeuTuitionPayload | null>(null);
  const [dbOverrides, setDbOverrides] = useState({
    notices: false,
    calendar: false,
    tuition: false,
  });

  // Notice editor
  const [editingNotice, setEditingNotice] = useState<{
    id?: string;
    title: string;
    url: string;
    category: "Notice" | "News & Events";
    publishedAt: string;
    excerpt: string;
    imageUrl: string;
  } | null>(null);

  // Calendar editor
  const [editingCal, setEditingCal] = useState<{
    id?: string;
    title: string;
    dateLabel: string;
    isoDate: string;
    isoEndDate: string;
    semesterLabel: string;
    semester: "Spring" | "Summer" | "Fall";
    year: number;
    system: "Trimester" | "Bi-Semester";
    category: "Academic" | "Payment" | "Exam" | "Holiday";
    critical: boolean;
  } | null>(null);

  // Tuition program editor
  const [editingProg, setEditingProg] = useState<OfficialProgramTuition | null>(null);
  const [feesJsonModal, setFeesJsonModal] = useState(false);
  const [feesDraft, setFeesDraft] = useState("");

  // Generic JSON import modal
  const [importModal, setImportModal] = useState(false);
  const [importText, setImportText] = useState("");

  const load = async () => {
    setLoading(true);
    const res = await getAdminSeuSnapshots();
    if (res.success && res.data) {
      setNotices(res.data.notices);
      setCalendar(res.data.calendar);
      setTuition(res.data.tuition);
      setDbOverrides(res.data.dbOverrides);
    } else {
      toast.error(res.error || "Failed to load official SEU data");
    }
    setLoading(false);
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, []);

  const handleAutoSync = async () => {
    setSyncing(true);
    const res = await syncOfficialSeuDirectory();
    if (res.success && res.data) {
      toast.success(
        `Sync ran: +${res.data.facultyAdded} faculty, ${res.data.coursesUpserted} courses.` +
          (res.data.warnings.length > 0 ? ` (${res.data.warnings.length} upstream warnings)` : "")
      );
      await load();
    } else {
      toast.error(res.error || "Official sync failed");
    }
    setSyncing(false);
  };

  const handleResetSection = async () => {
    if (!window.confirm(`Reset SEU ${section} back to the bundled snapshot file?`)) return;
    setBusy(true);
    const res = await resetSeuSnapshotToBundled(section);
    if (res.success) {
      toast.success(`Reset SEU ${section} to bundled baseline.`);
      await load();
    } else {
      toast.error(res.error || "Reset failed");
    }
    setBusy(false);
  };

  const handleExportJson = () => {
    const payload = section === "notices" ? notices : section === "calendar" ? calendar : tuition;
    if (!payload) return;
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `seu-${section}-snapshot.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async () => {
    setBusy(true);
    const res = await importSeuSnapshotJson(section, importText);
    if (res.success) {
      toast.success(`Imported SEU ${section} JSON snapshot live.`);
      setImportModal(false);
      setImportText("");
      await load();
    } else {
      toast.error(res.error || "Import failed");
    }
    setBusy(false);
  };

  const saveNotice = async () => {
    if (!editingNotice) return;
    setBusy(true);
    const res = await upsertSeuNotice({
      id: editingNotice.id,
      title: editingNotice.title,
      url: editingNotice.url || undefined,
      category: editingNotice.category,
      publishedAt: editingNotice.publishedAt,
      excerpt: editingNotice.excerpt,
      imageUrl: editingNotice.imageUrl || null,
    });
    if (res.success && res.data) {
      setNotices(res.data);
      setDbOverrides((p) => ({ ...p, notices: true }));
      setEditingNotice(null);
      toast.success("SEU Notice saved live to /tools/seu-hub.");
    } else {
      toast.error(res.error || "Failed to save notice");
    }
    setBusy(false);
  };

  const removeNotice = async (id: string) => {
    if (!window.confirm("Delete this notice from the live snapshot?")) return;
    setBusy(true);
    const res = await deleteSeuNotice(id);
    if (res.success && res.data) {
      setNotices(res.data);
      toast.success("Notice deleted.");
    } else {
      toast.error(res.error || "Delete failed");
    }
    setBusy(false);
  };

  const saveCalEvent = async () => {
    if (!editingCal) return;
    setBusy(true);
    const res = await upsertSeuCalendarEvent({
      id: editingCal.id,
      title: editingCal.title,
      dateLabel: editingCal.dateLabel,
      isoDate: editingCal.isoDate || null,
      isoEndDate: editingCal.isoEndDate || null,
      semesterLabel: editingCal.semesterLabel,
      semester: editingCal.semester,
      year: editingCal.year,
      system: editingCal.system,
      category: editingCal.category,
      critical: editingCal.critical,
    });
    if (res.success && res.data) {
      setCalendar(res.data);
      setDbOverrides((p) => ({ ...p, calendar: true }));
      setEditingCal(null);
      toast.success("Calendar event saved live.");
    } else {
      toast.error(res.error || "Failed to save calendar event");
    }
    setBusy(false);
  };

  const removeCalEvent = async (id: string) => {
    if (!window.confirm("Delete this calendar event?")) return;
    setBusy(true);
    const res = await deleteSeuCalendarEvent(id);
    if (res.success && res.data) {
      setCalendar(res.data);
      toast.success("Calendar event deleted.");
    } else {
      toast.error(res.error || "Delete failed");
    }
    setBusy(false);
  };

  const saveTuitionProg = async () => {
    if (!editingProg) return;
    setBusy(true);
    const res = await upsertSeuTuitionProgram(editingProg);
    if (res.success && res.data) {
      setTuition(res.data);
      setDbOverrides((p) => ({ ...p, tuition: true }));
      setEditingProg(null);
      toast.success("Tuition program saved live to /tools/tuition.");
    } else {
      toast.error(res.error || "Failed to save tuition program");
    }
    setBusy(false);
  };

  const removeTuitionProg = async (id: string) => {
    if (!window.confirm(`Delete tuition program "${id}"?`)) return;
    setBusy(true);
    const res = await deleteSeuTuitionProgram(id);
    if (res.success && res.data) {
      setTuition(res.data);
      toast.success("Program deleted.");
    } else {
      toast.error(res.error || "Delete failed");
    }
    setBusy(false);
  };

  const saveFeesAndWaivers = async () => {
    try {
      const parsed = JSON.parse(feesDraft) as {
        admissionFees: OfficialAdmissionFeeItem[];
        waiverSlabs: OfficialWaiverSlab[];
      };
      setBusy(true);
      const res = await updateSeuAdmissionFeesAndWaivers(parsed);
      if (res.success && res.data) {
        setTuition(res.data);
        setDbOverrides((p) => ({ ...p, tuition: true }));
        setFeesJsonModal(false);
        toast.success("Admission fees & waiver slabs updated live.");
      } else {
        toast.error(res.error || "Validation failed");
      }
      setBusy(false);
    } catch {
      toast.error("Invalid JSON syntax.");
    }
  };

  if (loading) {
    return (
      <div className="glass-card p-8 flex items-center justify-center gap-2 text-sm text-text-secondary">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading Official SEU Snapshots...
      </div>
    );
  }

  const q = search.trim().toLowerCase();
  const filteredNotices = (notices?.items ?? []).filter(
    (n) => !q || n.title.toLowerCase().includes(q) || n.excerpt.toLowerCase().includes(q)
  );
  const filteredCalendar = (calendar?.items ?? []).filter((c) => {
    if (calSystem !== "ALL" && c.system !== calSystem) return false;
    if (!q) return true;
    return (
      c.title.toLowerCase().includes(q) ||
      c.dateLabel.toLowerCase().includes(q) ||
      c.semesterLabel.toLowerCase().includes(q)
    );
  });
  const filteredPrograms = (tuition?.programs ?? []).filter(
    (p) =>
      !q ||
      p.programName.toLowerCase().includes(q) ||
      p.shortLabel.toLowerCase().includes(q) ||
      p.school.toLowerCase().includes(q)
  );

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Official SEU Data Studio (Notices, Calendar & Tuition)</h2>
          <p className="text-xs text-text-secondary mt-0.5">
            Manually publish or edit notices, deadlines, and tuition fees anytime—even when seu.edu.bd enables Cloudflare challenges.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={syncing}
            onClick={handleAutoSync}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-bg-card text-xs font-semibold hover:border-accent disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} /> Try Auto-Sync
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-bg-card text-xs font-semibold hover:border-accent"
          >
            <Download className="w-3.5 h-3.5" /> Export JSON
          </button>
          <button
            type="button"
            onClick={() => {
              setImportText("");
              setImportModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-bg-card text-xs font-semibold hover:border-accent"
          >
            <Upload className="w-3.5 h-3.5" /> Import JSON
          </button>
          {dbOverrides[section] && (
            <button
              type="button"
              disabled={busy}
              onClick={handleResetSection}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400 text-xs font-semibold"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset to Bundled
            </button>
          )}
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5 p-1 rounded-xl border border-border bg-bg-card">
          {(
            [
              { id: "notices", label: `Notices (${notices?.items.length ?? 0})`, icon: Bell, custom: dbOverrides.notices },
              { id: "calendar", label: `Calendar (${calendar?.items.length ?? 0})`, icon: Calendar, custom: dbOverrides.calendar },
              { id: "tuition", label: `Tuition (${tuition?.programs.length ?? 0})`, icon: Coins, custom: dbOverrides.tuition },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setSection(t.id);
                setSearch("");
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                section === t.id
                  ? "bg-amber-400 text-slate-950"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              <t.icon className="w-3.5 h-3.5" />
              {t.label}
              {t.custom && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 flex-1 sm:flex-initial justify-end">
          <div className="relative flex-1 sm:w-60">
            <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${section}...`}
              className="w-full rounded-xl bg-bg-input border border-border pl-8 pr-3 py-1.5 text-xs"
            />
          </div>
          {section === "notices" && (
            <button
              type="button"
              onClick={() =>
                setEditingNotice({
                  title: "",
                  url: "",
                  category: "Notice",
                  publishedAt: new Date().toISOString().slice(0, 10),
                  excerpt: "",
                  imageUrl: "",
                })
              }
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" /> Add Notice
            </button>
          )}
          {section === "calendar" && (
            <button
              type="button"
              onClick={() =>
                setEditingCal({
                  title: "",
                  dateLabel: "",
                  isoDate: new Date().toISOString().slice(0, 10),
                  isoEndDate: "",
                  semesterLabel: "Fall - 2026",
                  semester: "Fall",
                  year: 2026,
                  system: "Trimester",
                  category: "Academic",
                  critical: false,
                })
              }
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" /> Add Event
            </button>
          )}
          {section === "tuition" && (
            <>
              <button
                type="button"
                onClick={() => {
                  setFeesDraft(
                    JSON.stringify(
                      {
                        admissionFees: tuition?.admissionFees ?? [],
                        waiverSlabs: tuition?.waiverSlabs ?? [],
                      },
                      null,
                      2
                    )
                  );
                  setFeesJsonModal(true);
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-border bg-bg-card text-xs font-semibold whitespace-nowrap"
              >
                Fees & Waivers
              </button>
              <button
                type="button"
                onClick={() =>
                  setEditingProg({
                    id: "",
                    programName: "",
                    shortLabel: "",
                    school: "School of Engineering (SE)",
                    level: "Undergraduate",
                    totalCredits: 140,
                    perCreditFee: 4500,
                    totalTuition: 630000,
                    activityFee: 4000,
                    labFee: 3000,
                    otherFee: 0,
                    approxTotalCost: 700000,
                    suggestedSemesterLab: 3000,
                  })
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" /> Add Program
              </button>
            </>
          )}
        </div>
      </div>

      {/* Notices List */}
      {section === "notices" && (
        <div className="space-y-2">
          {filteredNotices.slice(0, 60).map((n: OfficialSeuNotice) => (
            <div
              key={n.id}
              className="glass-card p-3.5 flex items-start justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-text-muted">
                  <span className="px-2 py-0.5 rounded-full bg-bg-input border border-border font-semibold text-text-secondary">
                    {n.category}
                  </span>
                  <span>{n.publishedAt.slice(0, 10)}</span>
                </div>
                <div className="text-xs font-bold text-text-primary mt-1">{n.title}</div>
                {n.excerpt && (
                  <div className="text-[11px] text-text-secondary line-clamp-1 mt-0.5">{n.excerpt}</div>
                )}
              </div>
              <div className="flex items-center gap-1 flex-shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setEditingNotice({
                      id: n.id,
                      title: n.title,
                      url: n.url,
                      category: n.category,
                      publishedAt: n.publishedAt.slice(0, 10),
                      excerpt: n.excerpt,
                      imageUrl: n.imageUrl || "",
                    })
                  }
                  className="p-1.5 rounded-lg border border-border hover:border-accent text-text-secondary"
                  aria-label="Edit notice"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => removeNotice(n.id)}
                  className="p-1.5 rounded-lg border border-red-500/20 text-red-500 hover:bg-red-500/10"
                  aria-label="Delete notice"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Calendar List */}
      {section === "calendar" && (
        <div className="space-y-3">
          <div className="flex gap-1.5">
            {(["ALL", "Trimester", "Bi-Semester"] as const).map((sys) => (
              <button
                key={sys}
                type="button"
                onClick={() => setCalSystem(sys)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold border ${
                  calSystem === sys
                    ? "bg-primary text-white border-primary"
                    : "bg-bg-card border-border text-text-secondary"
                }`}
              >
                {sys}
              </button>
            ))}
          </div>
          <div className="space-y-2">
            {filteredCalendar.slice(0, 80).map((c: OfficialCalendarItem) => (
              <div
                key={c.id}
                className="glass-card p-3.5 flex items-start justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 font-semibold">
                      {c.system}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-bg-input border border-border text-text-secondary font-semibold">
                      {c.category}
                    </span>
                    <span className="text-text-muted">{c.semesterLabel} · {c.dateLabel}</span>
                    {c.critical && (
                      <span className="px-1.5 py-0.5 rounded bg-red-500/15 text-red-500 font-bold text-[10px]">
                        CRITICAL
                      </span>
                    )}
                  </div>
                  <div className="text-xs font-bold text-text-primary mt-1">{c.title}</div>
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setEditingCal({
                        id: c.id,
                        title: c.title,
                        dateLabel: c.dateLabel,
                        isoDate: c.isoDate || "",
                        isoEndDate: c.isoEndDate || "",
                        semesterLabel: c.semesterLabel,
                        semester: c.semester,
                        year: c.year,
                        system: c.system,
                        category: c.category,
                        critical: Boolean(c.critical),
                      })
                    }
                    className="p-1.5 rounded-lg border border-border hover:border-accent text-text-secondary"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => removeCalEvent(c.id)}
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

      {/* Tuition List */}
      {section === "tuition" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filteredPrograms.map((p) => (
            <div key={p.id} className="glass-card p-3.5 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-text-primary">{p.shortLabel}</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-bg-input border border-border text-text-secondary">
                    {p.level}
                  </span>
                </div>
                <div className="text-[11px] text-text-secondary truncate">{p.programName}</div>
                <div className="text-[11px] text-text-muted mt-1">
                  ৳{p.perCreditFee.toLocaleString()}/cr · {p.totalCredits} cr · Total ~৳{p.approxTotalCost.toLocaleString()}
                </div>
              </div>
              <div className="flex items-center gap-1 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => setEditingProg({ ...p })}
                  className="p-1.5 rounded-lg border border-border hover:border-accent text-text-secondary"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => removeTuitionProg(p.id)}
                  className="p-1.5 rounded-lg border border-red-500/20 text-red-500 hover:bg-red-500/10"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Notice Editor Modal */}
      {editingNotice && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-card max-w-lg w-full p-5 space-y-3 max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">{editingNotice.id ? "Edit SEU Notice" : "Add SEU Notice"}</h3>
              <button type="button" onClick={() => setEditingNotice(null)} className="p-1 text-text-muted">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2.5 text-xs">
              <input
                type="text"
                placeholder="Notice title"
                value={editingNotice.title}
                onChange={(e) => setEditingNotice({ ...editingNotice, title: e.target.value })}
                className="w-full rounded-xl bg-bg-input border border-border px-3 py-2"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={editingNotice.category}
                  onChange={(e) =>
                    setEditingNotice({
                      ...editingNotice,
                      category: e.target.value as "Notice" | "News & Events",
                    })
                  }
                  className="rounded-xl bg-bg-input border border-border px-3 py-2"
                >
                  <option value="Notice">Notice</option>
                  <option value="News & Events">News & Events</option>
                </select>
                <input
                  type="date"
                  value={editingNotice.publishedAt}
                  onChange={(e) => setEditingNotice({ ...editingNotice, publishedAt: e.target.value })}
                  className="rounded-xl bg-bg-input border border-border px-3 py-2"
                />
              </div>
              <input
                type="url"
                placeholder="Official https://seu.edu.bd/... URL (optional)"
                value={editingNotice.url}
                onChange={(e) => setEditingNotice({ ...editingNotice, url: e.target.value })}
                className="w-full rounded-xl bg-bg-input border border-border px-3 py-2"
              />
              <textarea
                rows={3}
                placeholder="Short summary / excerpt"
                value={editingNotice.excerpt}
                onChange={(e) => setEditingNotice({ ...editingNotice, excerpt: e.target.value })}
                className="w-full rounded-xl bg-bg-input border border-border px-3 py-2"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingNotice(null)}
                className="px-3 py-1.5 rounded-xl border border-border text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={saveNotice}
                className="px-4 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold disabled:opacity-50"
              >
                {busy ? "Saving..." : "Save Notice"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Calendar Editor Modal */}
      {editingCal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-card max-w-lg w-full p-5 space-y-3 max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">
                {editingCal.id ? "Edit Calendar Event" : "Add Calendar Event"}
              </h3>
              <button type="button" onClick={() => setEditingCal(null)} className="p-1 text-text-muted">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2.5 text-xs">
              <input
                type="text"
                placeholder="Event title (e.g. Final Exam Starts)"
                value={editingCal.title}
                onChange={(e) => setEditingCal({ ...editingCal, title: e.target.value })}
                className="w-full rounded-xl bg-bg-input border border-border px-3 py-2"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  placeholder="Date Label (e.g. Dec 14 - 22)"
                  value={editingCal.dateLabel}
                  onChange={(e) => setEditingCal({ ...editingCal, dateLabel: e.target.value })}
                  className="rounded-xl bg-bg-input border border-border px-3 py-2"
                />
                <input
                  type="text"
                  placeholder="Semester Label (e.g. Fall - 2026)"
                  value={editingCal.semesterLabel}
                  onChange={(e) => setEditingCal({ ...editingCal, semesterLabel: e.target.value })}
                  className="rounded-xl bg-bg-input border border-border px-3 py-2"
                />
                <input
                  type="date"
                  value={editingCal.isoDate}
                  onChange={(e) => setEditingCal({ ...editingCal, isoDate: e.target.value })}
                  className="rounded-xl bg-bg-input border border-border px-3 py-2"
                />
                <input
                  type="date"
                  value={editingCal.isoEndDate}
                  onChange={(e) => setEditingCal({ ...editingCal, isoEndDate: e.target.value })}
                  className="rounded-xl bg-bg-input border border-border px-3 py-2"
                />
                <select
                  value={editingCal.system}
                  onChange={(e) =>
                    setEditingCal({ ...editingCal, system: e.target.value as "Trimester" | "Bi-Semester" })
                  }
                  className="rounded-xl bg-bg-input border border-border px-3 py-2"
                >
                  <option value="Trimester">Trimester</option>
                  <option value="Bi-Semester">Bi-Semester</option>
                </select>
                <select
                  value={editingCal.category}
                  onChange={(e) =>
                    setEditingCal({
                      ...editingCal,
                      category: e.target.value as "Academic" | "Payment" | "Exam" | "Holiday",
                    })
                  }
                  className="rounded-xl bg-bg-input border border-border px-3 py-2"
                >
                  <option value="Academic">Academic</option>
                  <option value="Exam">Exam</option>
                  <option value="Payment">Payment</option>
                  <option value="Holiday">Holiday</option>
                </select>
                <select
                  value={editingCal.semester}
                  onChange={(e) =>
                    setEditingCal({ ...editingCal, semester: e.target.value as "Spring" | "Summer" | "Fall" })
                  }
                  className="rounded-xl bg-bg-input border border-border px-3 py-2"
                >
                  <option value="Spring">Spring</option>
                  <option value="Summer">Summer</option>
                  <option value="Fall">Fall</option>
                </select>
                <input
                  type="number"
                  value={editingCal.year}
                  onChange={(e) =>
                    setEditingCal({ ...editingCal, year: Number.parseInt(e.target.value, 10) || 2026 })
                  }
                  className="rounded-xl bg-bg-input border border-border px-3 py-2"
                />
              </div>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={editingCal.critical}
                  onChange={(e) => setEditingCal({ ...editingCal, critical: e.target.checked })}
                />
                <span>Mark as critical deadline</span>
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingCal(null)}
                className="px-3 py-1.5 rounded-xl border border-border text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={saveCalEvent}
                className="px-4 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold disabled:opacity-50"
              >
                {busy ? "Saving..." : "Save Event"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tuition Program Modal */}
      {editingProg && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-card max-w-lg w-full p-5 space-y-3 max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Edit Tuition Program</h3>
              <button type="button" onClick={() => setEditingProg(null)} className="p-1 text-text-muted">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <input
                type="text"
                placeholder="ID (e.g. cse)"
                value={editingProg.id}
                onChange={(e) => setEditingProg({ ...editingProg, id: e.target.value })}
                className="rounded-xl bg-bg-input border border-border px-3 py-2"
              />
              <input
                type="text"
                placeholder="Short Label (e.g. B.Sc. CSE)"
                value={editingProg.shortLabel}
                onChange={(e) => setEditingProg({ ...editingProg, shortLabel: e.target.value })}
                className="rounded-xl bg-bg-input border border-border px-3 py-2"
              />
              <input
                type="text"
                placeholder="Full Program Name"
                value={editingProg.programName}
                onChange={(e) => setEditingProg({ ...editingProg, programName: e.target.value })}
                className="col-span-2 rounded-xl bg-bg-input border border-border px-3 py-2"
              />
              <input
                type="text"
                placeholder="School"
                value={editingProg.school}
                onChange={(e) => setEditingProg({ ...editingProg, school: e.target.value })}
                className="rounded-xl bg-bg-input border border-border px-3 py-2"
              />
              <select
                value={editingProg.level}
                onChange={(e) =>
                  setEditingProg({ ...editingProg, level: e.target.value as "Undergraduate" | "Graduate" })
                }
                className="rounded-xl bg-bg-input border border-border px-3 py-2"
              >
                <option value="Undergraduate">Undergraduate</option>
                <option value="Graduate">Graduate</option>
              </select>
              <div>
                <label className="text-[11px] text-text-muted">Total Credits</label>
                <input
                  type="number"
                  value={editingProg.totalCredits}
                  onChange={(e) =>
                    setEditingProg({ ...editingProg, totalCredits: Number(e.target.value) || 0 })
                  }
                  className="w-full rounded-xl bg-bg-input border border-border px-3 py-1.5 mt-0.5"
                />
              </div>
              <div>
                <label className="text-[11px] text-text-muted">Per-Credit Fee (BDT)</label>
                <input
                  type="number"
                  value={editingProg.perCreditFee}
                  onChange={(e) =>
                    setEditingProg({ ...editingProg, perCreditFee: Number(e.target.value) || 0 })
                  }
                  className="w-full rounded-xl bg-bg-input border border-border px-3 py-1.5 mt-0.5"
                />
              </div>
              <div>
                <label className="text-[11px] text-text-muted">Total Tuition</label>
                <input
                  type="number"
                  value={editingProg.totalTuition}
                  onChange={(e) =>
                    setEditingProg({ ...editingProg, totalTuition: Number(e.target.value) || 0 })
                  }
                  className="w-full rounded-xl bg-bg-input border border-border px-3 py-1.5 mt-0.5"
                />
              </div>
              <div>
                <label className="text-[11px] text-text-muted">Approx Total Cost</label>
                <input
                  type="number"
                  value={editingProg.approxTotalCost}
                  onChange={(e) =>
                    setEditingProg({ ...editingProg, approxTotalCost: Number(e.target.value) || 0 })
                  }
                  className="w-full rounded-xl bg-bg-input border border-border px-3 py-1.5 mt-0.5"
                />
              </div>
              <div>
                <label className="text-[11px] text-text-muted">Activity Fee</label>
                <input
                  type="number"
                  value={editingProg.activityFee}
                  onChange={(e) =>
                    setEditingProg({ ...editingProg, activityFee: Number(e.target.value) || 0 })
                  }
                  className="w-full rounded-xl bg-bg-input border border-border px-3 py-1.5 mt-0.5"
                />
              </div>
              <div>
                <label className="text-[11px] text-text-muted">Lab Fee</label>
                <input
                  type="number"
                  value={editingProg.labFee}
                  onChange={(e) =>
                    setEditingProg({ ...editingProg, labFee: Number(e.target.value) || 0 })
                  }
                  className="w-full rounded-xl bg-bg-input border border-border px-3 py-1.5 mt-0.5"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingProg(null)}
                className="px-3 py-1.5 rounded-xl border border-border text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={saveTuitionProg}
                className="px-4 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold disabled:opacity-50"
              >
                {busy ? "Saving..." : "Save Program"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fees & Waivers JSON Modal */}
      {feesJsonModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-card max-w-2xl w-full p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Edit Admission Fees & Merit Waiver Slabs (JSON)</h3>
              <button type="button" onClick={() => setFeesJsonModal(false)} className="p-1 text-text-muted">
                <X className="w-4 h-4" />
              </button>
            </div>
            <textarea
              rows={16}
              value={feesDraft}
              onChange={(e) => setFeesDraft(e.target.value)}
              className="w-full rounded-xl bg-bg-input border border-border p-3 font-mono text-[11px]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFeesJsonModal(false)}
                className="px-3 py-1.5 rounded-xl border border-border text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={saveFeesAndWaivers}
                className="px-4 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold"
              >
                Save Fees & Waivers
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Generic Snapshot JSON Import Modal */}
      {importModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-card max-w-2xl w-full p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Import SEU {section} JSON Snapshot</h3>
              <button type="button" onClick={() => setImportModal(false)} className="p-1 text-text-muted">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-text-secondary">
              Paste a previously exported JSON object (or array of items for notices/calendar). Schema is strictly validated before saving.
            </p>
            <textarea
              rows={14}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder='{"items": [...]}'
              className="w-full rounded-xl bg-bg-input border border-border p-3 font-mono text-[11px]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setImportModal(false)}
                className="px-3 py-1.5 rounded-xl border border-border text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy || !importText.trim()}
                onClick={handleImportJson}
                className="px-4 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold disabled:opacity-50"
              >
                {busy ? "Importing..." : "Validate & Import"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
