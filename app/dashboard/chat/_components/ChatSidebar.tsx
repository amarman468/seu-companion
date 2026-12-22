"use client";

import { useState } from "react";
import { Hash, Search, Users, MessageSquareHeart, ShieldCheck, Lock, EyeOff } from "lucide-react";
import { formatRelativePreviewTime } from "@/lib/unichat-utils";
import type { UniChatRoomConfig } from "@/lib/site-config-types";
import type { ActiveMemberDto, RoomSummaryDto } from "../actions";

export function ChatSidebar({
  title = "UniChat",
  subtitle = "SEU Campus Channels",
  rooms,
  activeRoom,
  roomSummaries,
  activeMembers,
  activeCount,
  onSelectRoom,
  onMentionMember,
}: {
  title?: string;
  subtitle?: string;
  rooms: UniChatRoomConfig[];
  activeRoom: string;
  roomSummaries: RoomSummaryDto[];
  activeMembers: ActiveMemberDto[];
  activeCount: number;
  onSelectRoom: (room: string) => void;
  onMentionMember: (name: string) => void;
}) {
  const [filter, setFilter] = useState("");
  const [failedAvatars, setFailedAvatars] = useState<Set<string>>(() => new Set());
  const q = filter.trim().toLowerCase();

  const summaryMap = new Map(roomSummaries.map((s) => [s.id, s]));
  const filteredRooms = rooms.filter(
    (r) =>
      !q ||
      r.label.toLowerCase().includes(q) ||
      r.desc.toLowerCase().includes(q)
  );

  const onlineMembers = activeMembers.filter((m) => m.isOnline);

  return (
    <aside className="w-full lg:w-[296px] xl:w-[320px] flex-shrink-0 border-r border-border/80 bg-bg-sidebar/50 flex flex-col min-h-0 h-full">
      {/* Messenger Rail Top */}
      <div className="p-3.5 border-b border-border/70 space-y-2.5 flex-shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-400 to-amber-500 text-slate-950 flex items-center justify-center shadow-sm flex-shrink-0">
              <MessageSquareHeart className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm font-bold text-text-primary leading-tight truncate">{title}</h1>
              <p className="text-[11px] text-text-muted truncate">{subtitle}</p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold flex-shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            {activeCount} online
          </span>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            enterKeyHint="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter rooms..."
            className="w-full rounded-xl bg-bg-input/80 border border-border/80 pl-8 pr-3 py-1.5 text-base sm:text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
          />
        </div>
      </div>

      {/* Channels List */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-2 space-y-1">
        <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-text-muted">
          Campus Rooms ({filteredRooms.length})
        </div>

        {filteredRooms.map((room) => {
          const isActive = room.id === activeRoom;
          const summary = summaryMap.get(room.id);
          const unread = summary?.unreadCount ?? 0;
          const timeAgo = formatRelativePreviewTime(summary?.lastMessageAtIso ?? null);
          const preview = summary?.lastMessageText
            ? `${summary.lastMessageAuthor?.split(" ")[0] || "Student"}: ${summary.lastMessageText}`
            : room.shortDesc;

          return (
            <button
              key={room.id}
              type="button"
              onClick={() => onSelectRoom(room.id)}
              className={`w-full text-left p-2.5 rounded-xl flex items-center gap-3 transition-colors ${
                isActive
                  ? "bg-primary/15 border border-primary/35 shadow-sm"
                  : "border border-transparent hover:bg-bg-card/80"
              }`}
            >
              <div
                className={`w-10 h-10 rounded-2xl bg-gradient-to-br ${room.accent} text-slate-950 flex items-center justify-center flex-shrink-0 shadow-sm relative`}
              >
                <Hash className="w-4 h-4 stroke-[2.5]" />
                {unread > 0 && !isActive && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-danger text-white text-[10px] font-bold flex items-center justify-center shadow">
                    {unread > 99 ? "99+" : unread}
                  </span>
                )}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-xs font-bold truncate flex items-center gap-1 ${
                      isActive ? "text-primary dark:text-accent" : "text-text-primary"
                    }`}
                  >
                    <span className="truncate">{room.label}</span>
                    {room.isReadOnly && (
                      <Lock className="w-3 h-3 text-amber-500 flex-shrink-0" aria-label="Read-only" />
                    )}
                    {room.isHidden && (
                      <EyeOff className="w-3 h-3 text-text-muted flex-shrink-0" aria-label="Hidden from students" />
                    )}
                  </span>
                  {timeAgo ? (
                    <span className="text-[10px] text-text-muted font-mono flex-shrink-0">
                      {timeAgo}
                    </span>
                  ) : (
                    <span className="text-[10px] text-text-muted font-mono flex-shrink-0">
                      {summary?.messageCount ?? 0}
                    </span>
                  )}
                </div>
                <p
                  className={`text-[11px] truncate mt-0.5 ${
                    unread > 0 && !isActive
                      ? "text-text-primary font-semibold"
                      : "text-text-muted"
                  }`}
                >
                  {preview}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Online Now Footer Strip */}
      <div className="p-3 border-t border-border/70 bg-bg-dark/30 flex-shrink-0 space-y-2">
        <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-text-muted">
          <span className="inline-flex items-center gap-1">
            <Users className="w-3 h-3 text-emerald-500" /> Active Now
          </span>
          <span>{onlineMembers.length}</span>
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar pb-0.5">
          {onlineMembers.slice(0, 12).map((m) => (
            <button
              key={m.id}
              type="button"
              title={`Mention ${m.name}${m.dept ? ` (${m.dept})` : ""}`}
              onClick={() => onMentionMember(m.name)}
              className="flex-shrink-0 flex items-center gap-1.5 pl-1 pr-2 py-1 rounded-full bg-bg-card border border-border hover:border-accent/50 transition-colors"
            >
              <div className="relative w-5 h-5 rounded-full bg-primary text-white text-[10px] font-bold flex items-center justify-center overflow-hidden flex-shrink-0">
                {m.avatarUrl && !failedAvatars.has(m.id) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={m.avatarUrl}
                    alt=""
                    onError={() =>
                      setFailedAvatars((prev) => {
                        const next = new Set(prev);
                        next.add(m.id);
                        return next;
                      })
                    }
                    className="w-full h-full object-cover"
                  />
                ) : (
                  m.name[0]?.toUpperCase() || "S"
                )}
                <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-500 ring-1 ring-bg-card" />
              </div>
              <span className="text-[11px] font-medium text-text-secondary max-w-[78px] truncate">
                {m.name.split(" ")[0]}
              </span>
              {m.isAdmin && <ShieldCheck className="w-3 h-3 text-amber-500 flex-shrink-0" />}
            </button>
          ))}
        </div>
      </div>
    </aside>
  );
}
