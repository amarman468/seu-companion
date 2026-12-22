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
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <form onSubmit={handleSubmit} className="lg:col-span-5 glass-card p-5 space-y-3 h-fit">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-accent" />
            {editingId ? "Edit Announcement" : "Publish Announcement / Event"}
          </h3>
          {editingId && (
            <button type="button" onClick={resetForm} className="text-xs text-text-muted inline-flex items-center gap-1">
              <X className="w-3.5 h-3.5" /> Cancel Edit
            </button>
          )}
        </div>

        <input
          type="text"
          required
          placeholder="Announcement title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="w-full rounded-xl bg-bg-input border border-border px-3 py-2 text-xs"
        />

        <div className="grid grid-cols-2 gap-2.5">
          <select
            value={type}
            onChange={(e) => setType(e.target.value as "GENERAL" | "EVENT" | "URGENT")}
            className="rounded-xl bg-bg-input border border-border px-3 py-2 text-xs"
          >
            <option value="GENERAL">General Notice</option>
            <option value="EVENT">Campus Event</option>
            <option value="URGENT">Urgent Alert</option>
          </select>
          <input
            type="date"
            value={eventDate}
            onChange={(e) => setEventDate(e.target.value)}
            className="rounded-xl bg-bg-input border border-border px-3 py-2 text-xs"
          />
        </div>

        <textarea
          rows={5}
          required
          placeholder="Full announcement details..."
          value={content}
          onChange={(e) => setContent(e.target.value)}
          className="w-full rounded-xl bg-bg-input border border-border px-3 py-2 text-xs"
        />

        <button
          type="submit"
          disabled={busy}
          className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold disabled:opacity-50"
        >
          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
          {editingId ? "Save Changes" : "Broadcast Now"}
        </button>
      </form>

      <div className="lg:col-span-7 space-y-2.5">
        <h3 className="text-sm font-bold">Published Announcements ({items.length})</h3>
        {loading ? (
          <div className="glass-card p-6 flex items-center justify-center gap-2 text-xs text-text-secondary">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading announcements...
          </div>
        ) : items.length === 0 ? (
          <div className="glass-card p-6 text-center text-xs text-text-muted">No announcements yet.</div>
        ) : (
          items.map((a) => (
            <div key={a.id} className="glass-card p-4 flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      a.type === "URGENT"
                        ? "bg-red-500/15 text-red-500"
                        : a.type === "EVENT"
                          ? "bg-blue-500/15 text-blue-500"
                          : "bg-bg-input border border-border text-text-secondary"
                    }`}
                  >
                    {a.type}
                  </span>
                  <span className="text-[11px] text-text-muted">
                    {a.date} {a.eventDateIso ? `· Event ${a.eventDateIso}` : ""}
                  </span>
                </div>
                <div className="text-xs font-bold text-text-primary">{a.title}</div>
                <p className="text-xs text-text-secondary line-clamp-2">{a.content}</p>
              </div>
              <div className="flex gap-1 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(a.id);
                    setTitle(a.title);
                    setContent(a.content);
                    setType(a.type);
                    setEventDate(a.eventDateIso);
                  }}
                  className="p-1.5 rounded-lg border border-border hover:border-accent text-text-secondary"
                  aria-label="Edit announcement"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleDelete(a)}
                  className="p-1.5 rounded-lg border border-red-500/20 text-red-500 hover:bg-red-500/10"
                  aria-label="Delete announcement"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
