"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Megaphone, Pencil, Trash2, Send, Loader2, X } from "lucide-react";
import { createAnnouncement } from "../actions";
import {
  deleteAnnouncement,
  getAdminAnnouncementsDetailed,
  updateAnnouncement,
} from "../actions/users-and-ops";
import { StudioEmptyState, StudioSection } from "@/components/studio/StudioUI";

interface AnnouncementRow {
  id: string;
  title: string;
  content: string;
  type: "GENERAL" | "EVENT" | "URGENT";
  eventDateIso: string;
  date: string;
}

export function AnnouncementsManagerTab() {
  const [items, setItems] = useState<AnnouncementRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [type, setType] = useState<"GENERAL" | "EVENT" | "URGENT">("GENERAL");
  const [eventDate, setEventDate] = useState("");

  const load = async () => {
    setLoading(true);
    const res = await getAdminAnnouncementsDetailed();
    if (res.success && res.data) setItems(res.data);
    else toast.error(res.error || "Failed to load announcements");
    setLoading(false);
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setTitle("");
    setContent("");
    setType("GENERAL");
    setEventDate("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    setBusy(true);
    const res = editingId
      ? await updateAnnouncement(editingId, { title, content, type, eventDate: eventDate || undefined })
      : await createAnnouncement(title, content, type, eventDate || undefined);

    if (res.success) {
      toast.success(editingId ? "Announcement updated." : "Announcement published.");
      resetForm();
      await load();
    } else {
      toast.error(res.error || "Action failed");
    }
    setBusy(false);
  };

  const handleDelete = async (row: AnnouncementRow) => {
    if (!window.confirm(`Delete announcement "${row.title}"?`)) return;
    setBusy(true);
    const res = await deleteAnnouncement(row.id);
    if (res.success) {
      toast.success("Announcement deleted.");
      if (editingId === row.id) resetForm();
      await load();
    } else {
      toast.error(res.error || "Delete failed");
    }
    setBusy(false);
  };

  return (
    <div className="space-y-5">
      {/* Top Studio Header Bar */}
      <div className="studio-surface p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400 to-amber-500 text-slate-950 flex items-center justify-center flex-shrink-0 shadow-sm">
            <Megaphone className="w-4 h-4" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm sm:text-base font-bold text-text-primary tracking-tight">
                Campus Announcements & Events
              </h2>
              <span className="studio-pill font-mono tabular-nums">
                {items.length} published
              </span>
              {editingId && (
                <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[10px] font-bold uppercase tracking-wider">
                  Editing
                </span>
              )}
            </div>
            <p className="text-xs text-text-muted">
              Broadcast general notices, campus events, and urgent alerts directly to student dashboards.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <StudioSection
          className="lg:col-span-5"
          title={editingId ? "Edit Announcement" : "Publish Announcement / Event"}
          subtitle={
            editingId
              ? "Updating an existing broadcast in-place."
              : "Compose a new notice for all SEU students."
          }
          actions={
            editingId ? (
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-bg-card border border-border hover:border-border-hover text-[11px] font-semibold text-text-secondary hover:text-text-primary transition-colors"
              >
                <X className="w-3.5 h-3.5" /> Cancel Edit
              </button>
            ) : undefined
          }
        >
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                Announcement Title
              </label>
              <input
                type="text"
                required
                placeholder="Announcement title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="studio-input w-full px-3 py-2 text-base sm:text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Notice Type
                </label>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as "GENERAL" | "EVENT" | "URGENT")}
                  className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                >
                  <option value="GENERAL">General Notice</option>
                  <option value="EVENT">Campus Event</option>
                  <option value="URGENT">Urgent Alert</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Event Date (optional)
                </label>
                <input
                  type="date"
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  className="studio-input w-full px-3 py-2 text-base sm:text-xs font-mono tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                Details
              </label>
              <textarea
                rows={5}
                required
                placeholder="Full announcement details..."
                value={content}
                onChange={(e) => setContent(e.target.value)}
                className="studio-input w-full px-3 py-2 text-base sm:text-xs leading-relaxed"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold shadow-sm hover:opacity-95 transition-colors disabled:opacity-50"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              {editingId ? "Save Changes" : "Broadcast Now"}
            </button>
          </form>
        </StudioSection>

        <StudioSection
          className="lg:col-span-7"
          title="Published Announcements"
          subtitle="Active notices ordered by latest broadcast."
          badge={
            <span className="studio-pill font-mono tabular-nums">
              {items.length}
            </span>
          }
        >
          {loading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs text-text-secondary">
              <Loader2 className="w-4 h-4 animate-spin text-accent" />
              <span>Loading announcements...</span>
            </div>
          ) : items.length === 0 ? (
            <StudioEmptyState
              className="border-0 shadow-none"
              icon={<Megaphone className="w-6 h-6" />}
              title="No announcements yet"
              description="Publish your first campus announcement or event using the composer."
            />
          ) : (
            <div className="space-y-2.5">
              {items.map((a) => {
                const isEditing = editingId === a.id;
                return (
                  <div
                    key={a.id}
                    className={`rounded-xl border p-3.5 sm:p-4 transition-colors flex items-start justify-between gap-3 ${
                      isEditing
                        ? "bg-accent/8 border-accent/50"
                        : "bg-bg-card border-border/80 hover:border-border-hover"
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            a.type === "URGENT"
                              ? "bg-red-500/15 border-red-500/30 text-red-700 dark:text-red-300"
                              : a.type === "EVENT"
                                ? "bg-blue-500/15 border-blue-500/25 text-blue-700 dark:text-blue-300"
                                : "bg-bg-input border border-border text-text-secondary"
                          }`}
                        >
                          {a.type}
                        </span>
                        <span className="text-[11px] font-mono tabular-nums text-text-muted">
                          {a.date} {a.eventDateIso ? `· Event ${a.eventDateIso}` : ""}
                        </span>
                      </div>
                      <div className="text-xs sm:text-[13px] font-bold text-text-primary leading-snug">
                        {a.title}
                      </div>
                      <p className="text-xs text-text-secondary line-clamp-2 leading-relaxed">
                        {a.content}
                      </p>
                    </div>
                    <div className="flex gap-1.5 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(a.id);
                          setTitle(a.title);
                          setContent(a.content);
                          setType(a.type);
                          setEventDate(a.eventDateIso);
                        }}
                        className="p-1.5 rounded-lg bg-bg-card border border-border hover:border-accent text-text-secondary hover:text-text-primary transition-colors"
                        aria-label="Edit announcement"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDelete(a)}
                        className="p-1.5 rounded-lg border border-red-500/25 text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors disabled:opacity-50"
                        aria-label="Delete announcement"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </StudioSection>
      </div>
    </div>
  );
}
