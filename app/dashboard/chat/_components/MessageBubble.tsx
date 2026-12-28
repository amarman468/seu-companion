"use client";

import { useState } from "react";
import {
  Reply,
  Pencil,
  Trash2,
  Pin,
  Copy,
  Check,
  CheckCheck,
  Clock,
  AlertCircle,
  ShieldCheck,
  RotateCw,
  SmilePlus,
  MoreHorizontal,
} from "lucide-react";
import {
  ALLOWED_CHAT_REACTIONS,
  tokenizeChatContent,
  type MessageGroupFlags,
} from "@/lib/unichat-utils";
import type { ChatMessageDto } from "../actions";

export interface RenderChatMessage extends ChatMessageDto {
  deliveryStatus?: "sending" | "sent" | "failed";
  tempClientId?: string;
}

function getBubbleRadius(isMine: boolean, flags: MessageGroupFlags): string {
  const { isGroupStart, isGroupEnd } = flags;
  if (isMine) {
    if (isGroupStart && isGroupEnd) return "rounded-2xl rounded-br-sm";
    if (isGroupStart) return "rounded-2xl rounded-br-md";
    if (isGroupEnd) return "rounded-2xl rounded-tr-md rounded-br-sm";
    return "rounded-2xl rounded-r-md";
  }
  if (isGroupStart && isGroupEnd) return "rounded-2xl rounded-bl-sm";
  if (isGroupStart) return "rounded-2xl rounded-bl-md";
  if (isGroupEnd) return "rounded-2xl rounded-tl-md rounded-bl-sm";
  return "rounded-2xl rounded-l-md";
}

export function MessageBubble({
  msg,
  flags,
  allowedReactions = ALLOWED_CHAT_REACTIONS,
  isReadOnlyForUser = false,
  isHighlighted,
  isActionsOpen,
  onToggleActions,
  onReply,
  onEdit,
  onReact,
  onPin,
  onDelete,
  onRetry,
  onJumpToMessage,
}: {
  msg: RenderChatMessage;
  flags: MessageGroupFlags;
  allowedReactions?: readonly string[];
  isReadOnlyForUser?: boolean;
  isHighlighted: boolean;
  isActionsOpen: boolean;
  onToggleActions: (id: string) => void;
  onReply: (msg: RenderChatMessage) => void;
  onEdit: (msg: RenderChatMessage) => void;
  onReact: (messageId: string, emoji: string) => void;
  onPin: (messageId: string) => void;
  onDelete: (messageId: string) => void;
  onRetry: (msg: RenderChatMessage) => void;
  onJumpToMessage: (messageId: string) => void;
}) {
  const [copied, setCopied] = useState(false);
  const [avatarError, setAvatarError] = useState(false);

  const isOptimistic = msg.deliveryStatus === "sending" || msg.deliveryStatus === "failed";
  const segments = tokenizeChatContent(msg.content);
  const bubbleRadius = getBubbleRadius(msg.isMine, flags);

  const handleCopy = () => {
    navigator.clipboard?.writeText(msg.content).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div
      id={`chat-msg-${msg.id}`}
      className={`group relative transition-colors duration-300 rounded-2xl px-1.5 -mx-1.5 ${
        flags.isGroupStart ? "mt-2.5" : "mt-0.5"
      } ${isHighlighted ? "bg-amber-400/15 ring-1 ring-amber-400/40 py-1" : ""}`}
    >
      <div className={`flex items-end gap-2 ${msg.isMine ? "flex-row-reverse" : ""}`}>
        {/* Avatar slot for non-mine messages (shown only on group end like Telegram/iMessage) */}
        {!msg.isMine && (
          <div className="w-8 flex-shrink-0 flex justify-center">
            {flags.isGroupEnd ? (
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold overflow-hidden shadow-sm ${
                  msg.isAdmin
                    ? "bg-amber-400 text-slate-950"
                    : "bg-primary text-white"
                }`}
              >
                {msg.authorAvatarUrl && !avatarError ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={msg.authorAvatarUrl}
                    alt=""
                    onError={() => setAvatarError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  msg.authorName[0]?.toUpperCase() || "S"
                )}
              </div>
            ) : (
              <span className="w-8" />
            )}
          </div>
        )}

        {/* Message column */}
        <div
          className={`max-w-[85%] sm:max-w-[72%] min-w-0 flex flex-col ${
            msg.isMine ? "items-end" : "items-start"
          }`}
        >
          {/* Sender header only on first bubble in a group */}
          {flags.isGroupStart && !msg.isMine && (
            <div className="flex flex-wrap items-center gap-1.5 mb-1 px-1 text-[11px]">
              <span className="font-bold text-text-primary">{msg.authorName}</span>
              {msg.isAdmin && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-amber-500/20 text-amber-600 dark:text-amber-400 text-[10px] font-bold">
                  <ShieldCheck className="w-2.5 h-2.5" />
                  Admin
                </span>
              )}
              {msg.authorDept && (
                <span className="px-1.5 py-0.5 rounded-md bg-primary/15 text-primary dark:text-accent text-[10px] font-semibold">
                  {msg.authorDept}
                </span>
              )}
              {msg.authorBatch && (
                <span className="text-[10px] text-text-muted">B{msg.authorBatch}</span>
              )}
            </div>
          )}

          {/* Bubble + quick hover trigger */}
          <div
            className={`relative flex items-center gap-1.5 max-w-full ${
              msg.isMine ? "flex-row-reverse" : ""
            }`}
          >
            <div
              onClick={() => {
                if (isOptimistic) return;
                if (typeof window !== "undefined" && window.getSelection()?.toString()) return;
                onToggleActions(msg.id);
              }}
              className={`relative px-3.5 py-2 text-[14px] leading-relaxed break-words border shadow-xs cursor-pointer sm:cursor-auto select-text ${bubbleRadius} ${
                msg.isMine
                  ? "bg-primary text-white border-primary/80 dark:bg-primary/90"
                  : "bg-bg-card border-border/90 text-text-primary"
              } ${msg.deliveryStatus === "sending" ? "opacity-75" : ""} ${
                msg.deliveryStatus === "failed" ? "border-danger/60 opacity-90" : ""
              }`}
            >
              {/* Pinned indicator inside bubble */}
              {msg.isPinned && (
                <div
                  className={`flex items-center gap-1 text-[10px] font-bold mb-1 ${
                    msg.isMine ? "text-amber-200" : "text-amber-600 dark:text-amber-400"
                  }`}
                >
                  <Pin className="w-2.5 h-2.5" /> Pinned in channel
                </div>
              )}

              {/* Reply quote block */}
              {msg.replyTo && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!msg.replyTo?.isDeleted) onJumpToMessage(msg.replyTo!.id);
                  }}
                  className={`w-full text-left mb-2 pl-2.5 pr-2 py-1 rounded-lg border-l-2 text-xs transition-colors ${
                    msg.isMine
                      ? "bg-white/10 border-amber-300 text-white/90 hover:bg-white/15"
                      : "bg-bg-dark/40 border-accent text-text-secondary hover:bg-bg-dark/60"
                  }`}
                >
                  <div className="font-bold text-[11px] truncate">{msg.replyTo.authorName}</div>
                  <div className="line-clamp-1 opacity-85 text-[11px]">
                    {msg.replyTo.content}
                  </div>
                </button>
              )}

              {/* Formatted message body */}
              <div className="whitespace-pre-wrap break-words">
                {segments.map((seg, i) => {
                  if (seg.type === "codeblock") {
                    return (
                      <pre
                        key={i}
                        className={`my-1.5 p-2.5 rounded-xl font-mono text-xs overflow-x-auto ${
                          msg.isMine
                            ? "bg-slate-950/60 text-amber-100"
                            : "bg-bg-dark text-text-primary border border-border/60"
                        }`}
                      >
                        <code>{seg.value}</code>
                      </pre>
                    );
                  }
                  if (seg.type === "code") {
                    return (
                      <code
                        key={i}
                        className={`px-1.5 py-0.5 rounded font-mono text-[12px] ${
                          msg.isMine
                            ? "bg-white/15 text-amber-100"
                            : "bg-bg-dark/70 text-accent"
                        }`}
                      >
                        {seg.value}
                      </code>
                    );
                  }
                  if (seg.type === "link") {
                    return (
                      <a
                        key={i}
                        href={seg.value}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className={`underline underline-offset-2 break-all ${
                          msg.isMine ? "text-amber-200 hover:text-white" : "text-accent hover:opacity-80"
                        }`}
                      >
                        {seg.value}
                      </a>
                    );
                  }
                  if (seg.type === "mention") {
                    return (
                      <span
                        key={i}
                        className={`font-bold px-1 rounded ${
                          msg.isMine
                            ? "bg-amber-300/20 text-amber-200"
                            : "bg-accent/15 text-accent"
                        }`}
                      >
                        {seg.value}
                      </span>
                    );
                  }
                  return <span key={i}>{seg.value}</span>;
                })}
              </div>

              {/* Meta footer inside bubble (time + edited + delivery ticks) */}
              <div
                className={`flex items-center justify-end gap-1 mt-1 text-[10px] leading-none select-none ${
                  msg.isMine ? "text-white/75" : "text-text-muted"
                }`}
              >
                {msg.editedAtIso && <span className="italic">edited</span>}
                <span className="font-mono tabular-nums">{msg.timeLabel}</span>
                {msg.isMine && (
                  <>
                    {msg.deliveryStatus === "sending" ? (
                      <Clock className="w-3 h-3 opacity-80" aria-label="Sending" />
                    ) : msg.deliveryStatus === "failed" ? (
                      <AlertCircle className="w-3 h-3 text-red-300" aria-label="Failed" />
                    ) : (
                      <CheckCheck className="w-3 h-3 text-amber-300" aria-label="Sent" />
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Keyboard-focusable quick action trigger (visible on focus, hover, or when open) */}
            {!isOptimistic && (
              <div
                className={`flex items-center gap-0.5 transition-opacity flex-shrink-0 ${
                  isActionsOpen
                    ? "opacity-100"
                    : "opacity-60 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100"
                }`}
              >
                <button
                  type="button"
                  onClick={() => onToggleActions(msg.id)}
                  title={isReadOnlyForUser ? "Message actions" : "React & message actions"}
                  aria-label={
                    isActionsOpen
                      ? "Hide message actions"
                      : isReadOnlyForUser
                        ? "Open message actions"
                        : "React or open message actions"
                  }
                  aria-expanded={isActionsOpen}
                  className="p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-card border border-transparent hover:border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  {isReadOnlyForUser ? (
                    <MoreHorizontal className="w-3.5 h-3.5" />
                  ) : (
                    <SmilePlus className="w-3.5 h-3.5" />
                  )}
                </button>
                {!isReadOnlyForUser && (
                  <button
                    type="button"
                    onClick={() => onReply(msg)}
                    title="Reply"
                    aria-label="Reply to message"
                    className="hidden sm:inline-flex p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-card border border-transparent hover:border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    <Reply className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Retry strip for failed optimistic message */}
          {msg.deliveryStatus === "failed" && (
            <button
              type="button"
              onClick={() => onRetry(msg)}
              className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-danger hover:underline"
            >
              <RotateCw className="w-3 h-3" /> Failed to send · Tap to retry
            </button>
          )}

          {/* Active Multi-Emoji Reaction Chips */}
          {msg.reactions.length > 0 && (
            <div
              className={`flex flex-wrap items-center gap-1 mt-1 ${
                msg.isMine ? "justify-end" : "justify-start"
              }`}
            >
              {msg.reactions.map((r) => (
                <button
                  key={r.emoji}
                  type="button"
                  disabled={isOptimistic || isReadOnlyForUser}
                  onClick={() => {
                    if (!isReadOnlyForUser) onReact(msg.id, r.emoji);
                  }}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border transition-transform active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed ${
                    r.reactedByMe
                      ? "bg-amber-400/20 border-amber-400/50 text-text-primary"
                      : "bg-bg-card border-border/80 text-text-secondary hover:border-border-hover"
                  }`}
                >
                  <span>{r.emoji}</span>
                  <span className="tabular-nums text-[10px]">{r.count}</span>
                </button>
              ))}
            </div>
          )}

          {/* Contextual Action Tray (opens on tap on mobile OR smile button on desktop) */}
          {isActionsOpen && !isOptimistic && (
            <div
              className={`mt-1.5 p-1.5 rounded-2xl bg-bg-card border border-border shadow-lg flex flex-wrap items-center gap-1 z-20 ${
                msg.isMine ? "self-end" : "self-start"
              }`}
            >
              {!isReadOnlyForUser && (
                <>
                  <div className="flex items-center gap-0.5 pr-1.5 border-r border-border/70">
                    {allowedReactions.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => {
                          onReact(msg.id, emoji);
                          onToggleActions(msg.id);
                        }}
                        className="w-7 h-7 rounded-full hover:bg-bg-input flex items-center justify-center text-sm transition-transform active:scale-90"
                        aria-label={`React with ${emoji}`}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onReply(msg);
                      onToggleActions(msg.id);
                    }}
                    className="px-2 py-1 rounded-lg text-[11px] font-semibold text-text-secondary hover:text-text-primary hover:bg-bg-input inline-flex items-center gap-1"
                  >
                    <Reply className="w-3 h-3" /> Reply
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={handleCopy}
                className="px-2 py-1 rounded-lg text-[11px] font-semibold text-text-secondary hover:text-text-primary hover:bg-bg-input inline-flex items-center gap-1"
              >
                {copied ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                {copied ? "Copied" : "Copy"}
              </button>
              {msg.canEdit && !isReadOnlyForUser && (
                <button
                  type="button"
                  onClick={() => {
                    onEdit(msg);
                    onToggleActions(msg.id);
                  }}
                  className="px-2 py-1 rounded-lg text-[11px] font-semibold text-text-secondary hover:text-text-primary hover:bg-bg-input inline-flex items-center gap-1"
                >
                  <Pencil className="w-3 h-3" /> Edit
                </button>
              )}
              {msg.canPin && (
                <button
                  type="button"
                  onClick={() => {
                    onPin(msg.id);
                    onToggleActions(msg.id);
                  }}
                  className="px-2 py-1 rounded-lg text-[11px] font-semibold text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 inline-flex items-center gap-1"
                >
                  <Pin className="w-3 h-3" /> {msg.isPinned ? "Unpin" : "Pin"}
                </button>
              )}
              {msg.canDelete && !isReadOnlyForUser && (
                <button
                  type="button"
                  onClick={() => {
                    onToggleActions(msg.id);
                    onDelete(msg.id);
                  }}
                  className="px-2 py-1 rounded-lg text-[11px] font-semibold text-danger hover:bg-danger/10 inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" /> Delete
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
