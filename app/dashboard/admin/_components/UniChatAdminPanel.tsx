"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { acquireBodyScrollLock } from "@/lib/scroll-lock";
import {
  Hash,
  Plus,
  Trash2,
  Save,
  RotateCcw,
  Lock,
  Unlock,
  Eye,
  EyeOff,
  ArrowUp,
  ArrowDown,
  Send,
  Eraser,
  Pencil,
  X,
  Sliders,
} from "lucide-react";
import {
  broadcastAdminUniChatMessage,
  clearAdminUniChatRoom,
  saveAdminUniChatConfig,
} from "../actions/public-tools";
import { resetSiteConfigKey } from "../actions/settings";
import {
  SITE_CONFIG_KEYS,
  UNICHAT_ACCENT_PRESETS,
  type UniChatAccentPreset,
  type UniChatConfig,
  type UniChatRoomConfig,
} from "@/lib/site-config-types";

export function UniChatAdminPanel({
  initialConfig,
  hasCustom,
  onReload,
}: {
  initialConfig: UniChatConfig;
  hasCustom: boolean;
  onReload: () => Promise<void>;
}) {
  const [config, setConfig] = useState<UniChatConfig>(initialConfig);
  const [reactionsInput, setReactionsInput] = useState(initialConfig.allowedReactions.join(" "));
  const [blockedWordsInput, setBlockedWordsInput] = useState(initialConfig.blockedWords.join(", "));
  const [busy, setBusy] = useState(false);

  // Room create/edit modal
  const [editingRoom, setEditingRoom] = useState<{
    idx: number | null;
    data: UniChatRoomConfig;
  } | null>(null);

  const hasOpenModal = Boolean(editingRoom);

  useEffect(() => {
    if (!hasOpenModal) return;
    const releaseLock = acquireBodyScrollLock();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setEditingRoom(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      releaseLock();
    };
  }, [hasOpenModal]);

  // Admin broadcast into any room
  const [broadcastRoom, setBroadcastRoom] = useState(initialConfig.rooms[0]?.id || "general");
  const [broadcastText, setBroadcastText] = useState("");
  const [broadcastPin, setBroadcastPin] = useState(false);

  const handleSaveConfig = async () => {
    const parsedReactions = reactionsInput
      .split(/[\s,]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 10);
    const parsedBlocked = blockedWordsInput
      .split(",")
      .map((w) => w.trim().toLowerCase())
      .filter((w) => w.length >= 2)
      .slice(0, 100);

    const payload: UniChatConfig = {
      ...config,
      allowedReactions: parsedReactions.length > 0 ? parsedReactions : config.allowedReactions,
      blockedWords: Array.from(new Set(parsedBlocked)),
    };

    setBusy(true);
    const res = await saveAdminUniChatConfig(payload);
    if (res.success && res.data) {
      setConfig(res.data);
      setReactionsInput(res.data.allowedReactions.join(" "));
      setBlockedWordsInput(res.data.blockedWords.join(", "));
      toast.success("UniChat settings & channels saved live.");
      await onReload();
    } else {
      toast.error(res.error || "Failed to save UniChat settings");
    }
    setBusy(false);
  };

  const handleReset = async () => {
    if (!window.confirm("Reset UniChat rooms, Slow Mode, reactions, and rules back to defaults?")) {
      return;
    }
    setBusy(true);
    const res = await resetSiteConfigKey(SITE_CONFIG_KEYS.unichatConfig);
    if (res.success) {
      toast.success("UniChat reset to default 5 channels & policy.");
      await onReload();
    } else {
      toast.error(res.error || "Reset failed");
    }
    setBusy(false);
  };

  const moveRoom = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= config.rooms.length) return;
    const copy = [...config.rooms];
    [copy[idx], copy[nextIdx]] = [copy[nextIdx], copy[idx]];
    setConfig((p) => ({ ...p, rooms: copy }));
  };

  const toggleRoomFlag = (idx: number, flag: "isReadOnly" | "isHidden") => {
    setConfig((p) => ({
      ...p,
      rooms: p.rooms.map((r, i) => (i === idx ? { ...r, [flag]: !r[flag] } : r)),
    }));
  };

  const removeRoom = (idx: number) => {
    if (config.rooms.length <= 1) {
      toast.error("Keep at least one room.");
      return;
    }
    if (!window.confirm(`Remove channel #${config.rooms[idx].label} from UniChat?`)) return;
    setConfig((p) => ({ ...p, rooms: p.rooms.filter((_, i) => i !== idx) }));
  };

  const commitRoomModal = () => {
    if (!editingRoom) return;
    const cleanId = editingRoom.data.id
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+|-+$/g, "");
    if (cleanId.length < 2) {
      toast.error("Room slug ID must be at least 2 lowercase letters/numbers.");
      return;
    }
    const item: UniChatRoomConfig = {
      ...editingRoom.data,
      id: cleanId,
      label: editingRoom.data.label.trim(),
      shortDesc: editingRoom.data.shortDesc.trim() || editingRoom.data.desc.trim().slice(0, 60),
      desc: editingRoom.data.desc.trim(),
    };
    if (!item.label || !item.desc) {
      toast.error("Enter both a channel name and description.");
      return;
    }

    const duplicate = config.rooms.some(
      (r, idx) => r.id === item.id && idx !== editingRoom.idx
    );
    if (duplicate) {
      toast.error(`Channel ID "${item.id}" already exists.`);
      return;
    }

    setConfig((prev) => ({
      ...prev,
      rooms:
        editingRoom.idx !== null
          ? prev.rooms.map((r, i) => (i === editingRoom.idx ? item : r))
          : [...prev.rooms, item],
    }));
    setEditingRoom(null);
  };

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!broadcastText.trim()) return;
    setBusy(true);
    const res = await broadcastAdminUniChatMessage({
      roomId: broadcastRoom,
      content: broadcastText,
      pin: broadcastPin,
    });
    if (res.success) {
      toast.success(`Sent official message to #${broadcastRoom}${broadcastPin ? " & pinned" : ""}.`);
      setBroadcastText("");
      setBroadcastPin(false);
    } else {
      toast.error(res.error || "Broadcast failed");
    }
    setBusy(false);
  };

  const handleClearRoom = async (roomId: string) => {
    if (!window.confirm(`Clear (soft-delete) ALL messages inside #${roomId}?`)) return;
    setBusy(true);
    const res = await clearAdminUniChatRoom(roomId);
    if (res.success) {
      toast.success(`Cleared ${res.count ?? 0} messages from #${roomId}.`);
    } else {
      toast.error(res.error || "Clear failed");
    }
    setBusy(false);
  };

  return (
    <div className="space-y-5">
      {/* Top Save / Reset Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-text-secondary">
          {hasCustom
            ? "Serving live Admin UniChat overrides (channels, Slow Mode, word filters & emojis)."
            : "Using default 5 UniChat rooms & standard limits. Save below to apply custom tweaks live."}
        </div>
        <div className="flex items-center gap-2">
          {hasCustom && (
            <button
              type="button"
              disabled={busy}
              onClick={handleReset}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-border text-xs font-semibold"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Defaults
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={handleSaveConfig}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold hover:opacity-95 disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" /> Save UniChat Tweaks
          </button>
        </div>
      </div>

      {/* Channels List Manager */}
      <div className="studio-card p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              <Hash className="w-4 h-4 text-accent" /> UniChat Channels ({config.rooms.length})
            </h3>
            <p className="text-xs text-text-secondary">
              Add custom rooms, reorder them, freeze a room to Read-Only (Admin-only), or hide from students. Click Save above when done.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              setEditingRoom({
                idx: null,
                data: {
                  id: "",
                  label: "",
                  shortDesc: "",
                  desc: "",
                  accent: UNICHAT_ACCENT_PRESETS[config.rooms.length % UNICHAT_ACCENT_PRESETS.length],
                  isReadOnly: false,
                  isHidden: false,
                },
              })
            }
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" /> Add Room
          </button>
        </div>

        <div className="space-y-2">
          {config.rooms.map((room, idx) => (
            <div
              key={room.id}
              className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                room.isHidden
                  ? "bg-bg-input/30 border-border/60 opacity-75"
                  : "bg-bg-card border-border"
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-9 h-9 rounded-xl bg-gradient-to-br ${room.accent} text-slate-950 flex items-center justify-center flex-shrink-0`}
                >
                  <Hash className="w-4 h-4 stroke-[2.5]" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-bold text-text-primary">{room.label}</span>
                    <span className="font-mono text-[10px] text-text-muted">#{room.id}</span>
                    {room.isReadOnly && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-bold">
                        READ-ONLY
                      </span>
                    )}
                    {room.isHidden && (
                      <span className="px-1.5 py-0.5 rounded bg-red-500/15 text-red-700 dark:text-red-300 text-[10px] font-bold">
                        HIDDEN
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-text-secondary truncate">{room.desc}</div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1 flex-shrink-0">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveRoom(idx, -1)}
                  title="Move up"
                  aria-label={`Move ${room.label} up`}
                  className="p-1.5 rounded-lg border border-border text-text-secondary disabled:opacity-30"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === config.rooms.length - 1}
                  onClick={() => moveRoom(idx, 1)}
                  title="Move down"
                  aria-label={`Move ${room.label} down`}
                  className="p-1.5 rounded-lg border border-border text-text-secondary disabled:opacity-30"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => toggleRoomFlag(idx, "isReadOnly")}
                  title={room.isReadOnly ? "Unlock room for students" : "Lock room read-only"}
                  className={`px-2 py-1 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 ${
                    room.isReadOnly
                      ? "bg-amber-500/15 border-amber-500/40 text-amber-600 dark:text-amber-400"
                      : "border-border text-text-secondary"
                  }`}
                >
                  {room.isReadOnly ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                  {room.isReadOnly ? "Unlock" : "Lock"}
                </button>
                <button
                  type="button"
                  onClick={() => toggleRoomFlag(idx, "isHidden")}
                  title={room.isHidden ? "Show to students" : "Hide from students"}
                  className="px-2 py-1 rounded-lg border border-border text-[11px] font-semibold text-text-secondary inline-flex items-center gap-1"
                >
                  {room.isHidden ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                  {room.isHidden ? "Show" : "Hide"}
                </button>
                <button
                  type="button"
                  onClick={() => setEditingRoom({ idx, data: { ...room } })}
                  title="Edit channel"
                  aria-label={`Edit ${room.label} channel`}
                  className="p-1.5 rounded-lg border border-border text-text-secondary hover:border-accent"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleClearRoom(room.id)}
                  title="Clear all messages in room"
                  aria-label={`Clear all messages in ${room.label}`}
                  className="p-1.5 rounded-lg border border-amber-500/30 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10"
                >
                  <Eraser className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => removeRoom(idx)}
                  title="Remove channel"
                  aria-label={`Remove ${room.label} channel`}
                  className="p-1.5 rounded-lg border border-red-500/20 text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Messenger Policy, Limits, Emojis & Blocked Words */}
      <div className="studio-card p-4 space-y-4">
        <h3 className="text-sm font-bold flex items-center gap-1.5">
          <Sliders className="w-4 h-4 text-accent" /> Live Messenger Policy, Slow Mode & Word Filter
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block text-[11px] text-text-secondary mb-1">
              Slow Mode Cooldown (sec)
            </label>
            <input
              type="number"
              min={0}
              max={300}
              value={config.slowModeSeconds}
              onChange={(e) => {
                const n = Number.parseInt(e.target.value, 10);
                setConfig((p) => ({ ...p, slowModeSeconds: Number.isNaN(n) ? 0 : n }));
              }}
              onBlur={() =>
                setConfig((p) => ({
                  ...p,
                  slowModeSeconds: Math.max(0, Math.min(300, p.slowModeSeconds || 0)),
                }))
              }
              className="studio-input w-full px-3 py-2 text-base sm:text-xs font-mono tabular-nums"
            />
            <span className="text-[10px] text-text-muted">0 = Off · Admin bypasses</span>
          </div>

          <div>
            <label className="block text-[11px] text-text-secondary mb-1">
              Max Message Length (chars)
            </label>
            <input
              type="number"
              min={100}
              max={2000}
              value={config.maxMessageLength}
              onChange={(e) => {
                const n = Number.parseInt(e.target.value, 10);
                setConfig((p) => ({ ...p, maxMessageLength: Number.isNaN(n) ? 0 : n }));
              }}
              onBlur={() =>
                setConfig((p) => ({
                  ...p,
                  maxMessageLength: Math.max(100, Math.min(2000, p.maxMessageLength || 800)),
                }))
              }
              className="studio-input w-full px-3 py-2 text-base sm:text-xs font-mono tabular-nums"
            />
          </div>

          <div>
            <label className="block text-[11px] text-text-secondary mb-1">
              Student Edit Window (min)
            </label>
            <input
              type="number"
              min={0}
              max={1440}
              value={config.editWindowMinutes}
              onChange={(e) => {
                const n = Number.parseInt(e.target.value, 10);
                setConfig((p) => ({ ...p, editWindowMinutes: Number.isNaN(n) ? 0 : n }));
              }}
              onBlur={() =>
                setConfig((p) => ({
                  ...p,
                  editWindowMinutes: Math.max(0, Math.min(1440, p.editWindowMinutes || 0)),
                }))
              }
              className="studio-input w-full px-3 py-2 text-base sm:text-xs font-mono tabular-nums"
            />
            <span className="text-[10px] text-text-muted">0 = Disable student edits</span>
          </div>

          <div>
            <label className="block text-[11px] text-text-secondary mb-1">
              Auto-Sync Poll Interval (sec)
            </label>
            <input
              type="number"
              min={2}
              max={30}
              value={config.pollIntervalSeconds}
              onChange={(e) => {
                const n = Number.parseInt(e.target.value, 10);
                setConfig((p) => ({ ...p, pollIntervalSeconds: Number.isNaN(n) ? 0 : n }));
              }}
              onBlur={() =>
                setConfig((p) => ({
                  ...p,
                  pollIntervalSeconds: Math.max(2, Math.min(30, p.pollIntervalSeconds || 3)),
                }))
              }
              className="studio-input w-full px-3 py-2 text-base sm:text-xs font-mono tabular-nums"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block text-[11px] text-text-secondary mb-1">
              Allowed Reaction Emojis (space or comma separated, max 10)
            </label>
            <input
              type="text"
              value={reactionsInput}
              onChange={(e) => setReactionsInput(e.target.value)}
              placeholder="❤️ 👍 😂 🔥 👀 🎉"
              className="w-full rounded-xl bg-bg-input border border-border px-3 py-2"
            />
          </div>

          <div>
            <label className="block text-[11px] text-text-secondary mb-1">
              Global Welcome / Rules Banner (optional)
            </label>
            <input
              type="text"
              maxLength={240}
              value={config.welcomeNotice}
              onChange={(e) => setConfig((p) => ({ ...p, welcomeNotice: e.target.value }))}
              placeholder="e.g. Keep UniChat respectful — no spam, exam leaks, or personal attacks."
              className="w-full rounded-xl bg-bg-input border border-border px-3 py-2"
            />
          </div>

          <div className="lg:col-span-2">
            <label className="block text-[11px] text-text-secondary mb-1">
              Blocked Words Filter (comma-separated, enforced server-side only; never exposed to students)
            </label>
            <input
              type="text"
              value={blockedWordsInput}
              onChange={(e) => setBlockedWordsInput(e.target.value)}
              placeholder="e.g. spamword1, scamlink, badword"
              className="w-full rounded-xl bg-bg-input border border-border px-3 py-2"
            />
          </div>
        </div>
      </div>

      {/* Official Admin Channel Broadcast */}
      <form onSubmit={handleBroadcast} className="studio-card p-4 space-y-3 text-xs">
        <h3 className="text-sm font-bold flex items-center gap-1.5">
          <Send className="w-4 h-4 text-accent" /> Send Official Admin Message to Channel
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <select
            value={broadcastRoom}
            onChange={(e) => setBroadcastRoom(e.target.value)}
            className="studio-input px-3 py-2 text-base sm:text-xs"
          >
            {initialConfig.rooms.map((r) => (
              <option key={r.id} value={r.id}>
                #{r.label} ({r.id})
              </option>
            ))}
          </select>
          <input
            type="text"
            required
            placeholder="Write an official message to drop directly into this room..."
            value={broadcastText}
            onChange={(e) => setBroadcastText(e.target.value)}
            className="sm:col-span-2 studio-input px-3 py-2 text-base sm:text-xs"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex items-center gap-2 text-text-secondary">
            <input
              type="checkbox"
              checked={broadcastPin}
              onChange={(e) => setBroadcastPin(e.target.checked)}
            />
            Pin this message at the top of the channel
          </label>
          <button
            type="submit"
            disabled={busy || !broadcastText.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-primary text-white font-bold disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" /> Broadcast to #{broadcastRoom}
          </button>
        </div>
      </form>

      {/* Room Add / Edit Modal */}
      {editingRoom && (
        <div
          className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm flex items-center justify-center modal-safe"
          onClick={() => setEditingRoom(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={editingRoom.idx !== null ? "Edit UniChat Channel" : "Add UniChat Channel"}
            className="modal-surface max-w-md w-full max-h-[90dvh] overflow-y-auto p-5 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">
                {editingRoom.idx !== null ? "Edit UniChat Channel" : "Add UniChat Channel"}
              </h3>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setEditingRoom(null)}
                className="p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-card-hover transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2.5 text-xs">
              <input
                type="text"
                placeholder="Slug ID (e.g. freshers, sports, cse-labs)"
                value={editingRoom.data.id}
                onChange={(e) =>
                  setEditingRoom({
                    ...editingRoom,
                    data: { ...editingRoom.data, id: e.target.value.toLowerCase() },
                  })
                }
                className="w-full rounded-xl bg-bg-input border border-border px-3 py-2 font-mono"
              />
              <input
                type="text"
                placeholder="Display Name (e.g. Freshers Hub)"
                value={editingRoom.data.label}
                onChange={(e) =>
                  setEditingRoom({
                    ...editingRoom,
                    data: { ...editingRoom.data, label: e.target.value },
                  })
                }
                className="w-full rounded-xl bg-bg-input border border-border px-3 py-2"
              />
              <input
                type="text"
                placeholder="Short subtitle (sidebar preview)"
                value={editingRoom.data.shortDesc}
                onChange={(e) =>
                  setEditingRoom({
                    ...editingRoom,
                    data: { ...editingRoom.data, shortDesc: e.target.value },
                  })
                }
                className="w-full rounded-xl bg-bg-input border border-border px-3 py-2"
              />
              <input
                type="text"
                placeholder="Full channel topic description"
                value={editingRoom.data.desc}
                onChange={(e) =>
                  setEditingRoom({
                    ...editingRoom,
                    data: { ...editingRoom.data, desc: e.target.value },
                  })
                }
                className="w-full rounded-xl bg-bg-input border border-border px-3 py-2"
              />
              <div>
                <label className="block text-[11px] text-text-secondary mb-1">Channel Color</label>
                <div className="flex flex-wrap gap-2">
                  {UNICHAT_ACCENT_PRESETS.map((preset: UniChatAccentPreset) => (
                    <button
                      key={preset}
                      type="button"
                      aria-label={`Select channel color ${preset}`}
                      aria-pressed={editingRoom.data.accent === preset}
                      onClick={() =>
                        setEditingRoom({
                          ...editingRoom,
                          data: { ...editingRoom.data, accent: preset },
                        })
                      }
                      className={`w-7 h-7 rounded-xl bg-gradient-to-br ${preset} ${
                        editingRoom.data.accent === preset
                          ? "ring-2 ring-offset-2 ring-accent ring-offset-bg-dark"
                          : "opacity-75 hover:opacity-100"
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingRoom(null)}
                className="px-3 py-1.5 rounded-xl border border-border text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={commitRoomModal}
                className="px-4 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold"
              >
                Apply (Then Click Save)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
