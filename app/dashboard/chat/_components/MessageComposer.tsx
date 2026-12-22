"use client";

import { useEffect, useRef, useState } from "react";
import { Send, Smile, X, Reply, Pencil, AtSign, Lock, Timer } from "lucide-react";
import { COMPOSER_QUICK_EMOJIS } from "@/lib/unichat-utils";
import type { ActiveMemberDto } from "../actions";
import type { RenderChatMessage } from "./MessageBubble";

export function MessageComposer({
  roomLabel,
  maxLength = 800,
  slowModeSeconds = 0,
  isReadOnlyForUser = false,
  readOnlyMessage,
  draft,
  onDraftChange,
  replyingTo,
  editingMsg,
  onCancelReplyOrEdit,
  activeMembers,
  onSubmit,
  onTypingActivity,
  textareaRef,
}: {
  roomLabel: string;
  maxLength?: number;
  slowModeSeconds?: number;
  isReadOnlyForUser?: boolean;
  readOnlyMessage?: string;
  draft: string;
  onDraftChange: (val: string) => void;
  replyingTo: RenderChatMessage | null;
  editingMsg: RenderChatMessage | null;
  onCancelReplyOrEdit: () => void;
  activeMembers: ActiveMemberDto[];
  onSubmit: () => void;
  onTypingActivity: (hasText: boolean) => void;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
}) {
  const [emojiOpen, setEmojiOpen] = useState(false);
  const emojiPopoverRef = useRef<HTMLDivElement | null>(null);

  // Auto-grow textarea cleanly up to 5 lines
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [draft, textareaRef]);

  // Close emoji popover on outside click
  useEffect(() => {
    if (!emojiOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (emojiPopoverRef.current && !emojiPopoverRef.current.contains(e.target as Node)) {
        setEmojiOpen(false);
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, [emojiOpen]);

  // Detect active @mention query at end of draft
  const mentionMatch = /(?:^|\s)@([A-Za-z0-9_.-]{0,20})$/.exec(draft);
  const mentionQuery = mentionMatch ? mentionMatch[1].toLowerCase() : null;
  const mentionCandidates =
    mentionQuery !== null
      ? activeMembers
          .filter((m) => {
            const first = m.name.split(" ")[0].toLowerCase();
            return (
              !mentionQuery ||
              m.name.toLowerCase().includes(mentionQuery) ||
              first.startsWith(mentionQuery)
            );
          })
          .slice(0, 5)
      : [];

  const insertMention = (memberName: string) => {
    const handle = memberName.trim().split(/\s+/)[0].replace(/[^A-Za-z0-9_.-]/g, "");
    if (!handle || !mentionMatch) return;
    const prefix = draft.slice(0, draft.length - mentionMatch[1].length - 1);
    onDraftChange(`${prefix}@${handle} `);
    textareaRef.current?.focus();
  };

  const insertEmoji = (emoji: string) => {
    onDraftChange(`${draft}${emoji}`);
    onTypingActivity(true);
    setEmojiOpen(false);
    textareaRef.current?.focus();
  };

  const hasText = draft.trim().length > 0;

  if (isReadOnlyForUser) {
    return (
      <div className="border-t border-border/80 bg-bg-sidebar/75 backdrop-blur-md px-4 py-3 flex items-center justify-center gap-2 text-xs text-text-muted flex-shrink-0">
        <Lock className="w-3.5 h-3.5 text-amber-500 flex-shrink-0" />
        <span>
          {readOnlyMessage || (
            <>
              <strong>#{roomLabel}</strong> is set to read-only (Admin announcements only).
            </>
          )}
        </span>
      </div>
    );
  }

  return (
    <div className="relative border-t border-border/80 bg-bg-sidebar/75 backdrop-blur-md flex-shrink-0">
      {/* @Mention Autocomplete Popover */}
      {mentionCandidates.length > 0 && (
        <div className="absolute bottom-full left-3 right-3 sm:left-4 sm:right-auto sm:w-72 mb-2 rounded-2xl bg-bg-card border border-border shadow-xl p-1.5 z-30">
          <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-text-muted flex items-center gap-1">
            <AtSign className="w-3 h-3 text-accent" /> Mention Student
          </div>
          {mentionCandidates.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => insertMention(m.name)}
              className="w-full text-left px-2.5 py-1.5 rounded-xl hover:bg-bg-input flex items-center justify-between gap-2 text-xs"
            >
              <span className="font-semibold text-text-primary truncate">{m.name}</span>
              {m.dept && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-primary/15 text-primary dark:text-accent font-semibold">
                  {m.dept}
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      {/* Reply or Edit Context Strip */}
      {(replyingTo || editingMsg) && (
        <div className="px-3.5 py-2 border-b border-border/60 bg-bg-card/70 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-1 h-7 rounded-full bg-accent flex-shrink-0" />
            <div className="min-w-0">
              <div className="text-[11px] font-bold text-accent flex items-center gap-1">
                {editingMsg ? (
                  <>
                    <Pencil className="w-3 h-3" /> Editing message
                  </>
                ) : (
                  <>
                    <Reply className="w-3 h-3" /> Replying to {replyingTo?.authorName}
                  </>
                )}
              </div>
              <p className="text-xs text-text-secondary truncate">
                {editingMsg ? editingMsg.content : replyingTo?.content}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancelReplyOrEdit}
            aria-label="Cancel reply or edit"
            className="p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-input flex-shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Input Row */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
        className="px-2.5 sm:px-4 py-2.5 flex items-end gap-2"
      >
        {/* Emoji Picker Button */}
        <div ref={emojiPopoverRef} className="relative flex-shrink-0">
          <button
            type="button"
            onClick={() => setEmojiOpen((o) => !o)}
            aria-label="Insert emoji"
            className="w-10 h-10 rounded-full flex items-center justify-center text-text-muted hover:text-accent hover:bg-bg-card transition-colors"
          >
            <Smile className="w-5 h-5" />
          </button>
          {emojiOpen && (
            <div className="absolute bottom-full left-0 mb-2 p-2.5 rounded-2xl bg-bg-card border border-border shadow-xl grid grid-cols-5 gap-1 w-56 z-30 origin-bottom-left">
              {COMPOSER_QUICK_EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => insertEmoji(em)}
                  className="h-9 rounded-xl hover:bg-bg-input flex items-center justify-center text-lg transition-transform active:scale-90"
                >
                  {em}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Auto-growing Pill Input (16px on mobile to prevent iOS zoom) */}
        <div className="flex-1 min-w-0 relative bg-bg-card border border-border focus-within:border-accent rounded-2xl transition-colors">
          <textarea
            ref={textareaRef}
            rows={1}
            maxLength={maxLength}
            enterKeyHint="send"
            value={draft}
            onChange={(e) => {
              onDraftChange(e.target.value);
              onTypingActivity(e.target.value.trim().length > 0);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape" && (replyingTo || editingMsg)) {
                e.preventDefault();
                onCancelReplyOrEdit();
                return;
              }
              if (
                e.key === "Tab" &&
                mentionCandidates.length > 0
              ) {
                e.preventDefault();
                insertMention(mentionCandidates[0].name);
                return;
              }
              if (e.key === "Enter" && !e.shiftKey) {
                // On coarse touch pointers, let Return insert newline or trigger send cleanly;
                // on desktop keyboards, Enter sends immediately like Discord/WhatsApp Web.
                const isCoarse =
                  typeof window !== "undefined" &&
                  window.matchMedia?.("(pointer: coarse)").matches;
                if (!isCoarse) {
                  e.preventDefault();
                  onSubmit();
                }
              }
            }}
            placeholder={
              editingMsg
                ? "Edit your message..."
                : `Message #${roomLabel}...`
            }
            className="w-full bg-transparent px-3.5 py-2.5 pr-16 text-base sm:text-sm text-text-primary placeholder:text-text-muted focus:outline-none resize-none max-h-32 leading-snug"
          />
          {slowModeSeconds > 0 && draft.length <= maxLength - 200 && (
            <span className="absolute right-3 bottom-2.5 text-[10px] font-mono text-amber-500 inline-flex items-center gap-0.5 pointer-events-none">
              <Timer className="w-2.5 h-2.5" />
              {slowModeSeconds}s
            </span>
          )}
          {draft.length > Math.max(60, maxLength - 200) && (
            <span
              className={`absolute right-3 bottom-2 text-[10px] font-mono tabular-nums ${
                draft.length >= maxLength - 40 ? "text-danger font-bold" : "text-text-muted"
              }`}
            >
              {maxLength - draft.length}
            </span>
          )}
        </div>

        {/* Circular Send Button */}
        <button
          type="submit"
          disabled={!hasText}
          aria-label={editingMsg ? "Save edited message" : "Send message"}
          className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 transition-[transform,opacity] active:scale-95 ${
            hasText
              ? "bg-gradient-to-br from-amber-400 to-amber-500 text-slate-950 shadow-md shadow-amber-500/20 hover:opacity-95"
              : "bg-bg-card border border-border text-text-muted opacity-50 cursor-not-allowed"
          }`}
        >
          <Send className="w-4 h-4 translate-x-[0.5px]" />
        </button>
      </form>
    </div>
  );
}
