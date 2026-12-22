"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  MessageSquare,
  Star,
  FolderArchive,
  ShoppingBag,
  BookOpen,
  MessageSquareHeart,
  Code2,
  Search,
  Trash2,
  Eye,
  EyeOff,
  CheckCircle2,
  Loader2,
  Sparkles,
  Pin,
  Pencil,
} from "lucide-react";
import {
  deleteAdminCodeSnippet,
  deleteAdminMartItem,
  deleteAdminPost,
  deleteAdminQuestionPaper,
  deleteAdminResource,
  deleteAdminReview,
  editAdminChatMessage,
  getAdminCommunityContent,
  purgeDeletedChatMessages,
  purgeExpiredCodeSnippets,
  toggleDeleteChatMessage,
  togglePinAdminChatMessage,
  updateAdminMartItem,
  updateAdminPost,
  updateAdminQuestionPaper,
  updateAdminResource,
  updateAdminReview,
  type AdminContentKind,
} from "../actions/content";

const CONTENT_TABS: Array<{ id: AdminContentKind; label: string; icon: typeof MessageSquare }> = [
  { id: "posts", label: "Forum Posts", icon: MessageSquare },
  { id: "reviews", label: "Faculty Reviews", icon: Star },
  { id: "questions", label: "Question Bank", icon: FolderArchive },
  { id: "mart", label: "Campus Mart", icon: ShoppingBag },
  { id: "resources", label: "Resources", icon: BookOpen },
  { id: "chat", label: "UniChat", icon: MessageSquareHeart },
  { id: "codeshare", label: "CodeShare", icon: Code2 },
];

export function ContentBrowserTab() {
  const [kind, setKind] = useState<AdminContentKind>("posts");
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    const res = await getAdminCommunityContent(kind, search);
    if (res.success && res.data) {
      setRows(res.data);
      setTotal(res.total ?? res.data.length);
    } else {
      toast.error(res.error || "Failed to load content");
    }
    setLoading(false);
  };

  useEffect(() => {
    const t = window.setTimeout(() => {
      void load();
    }, 180);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, search]);

  const runAction = async (id: string, fn: () => Promise<{ success: boolean; error?: string }>, okMsg: string) => {
    setBusyId(id);
    const res = await fn();
    if (res.success) {
      toast.success(okMsg);
      await load();
    } else {
      toast.error(res.error || "Action failed");
    }
    setBusyId(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-bold">All Live Community Content</h3>
          <p className="text-xs text-text-secondary">
            Search, hide/approve, mark sold, or delete any live item across the entire platform.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {kind === "chat" && (
            <button
              type="button"
              onClick={() =>
                void runAction(
                  "purge-chat",
                  () => purgeDeletedChatMessages(),
                  "Purged soft-deleted UniChat messages."
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400 text-xs font-semibold"
            >
              <Sparkles className="w-3.5 h-3.5" /> Purge Deleted Chat
            </button>
          )}
          {kind === "codeshare" && (
            <button
              type="button"
              onClick={() =>
                void runAction(
                  "purge-code",
                  () => purgeExpiredCodeSnippets(),
                  "Purged expired CodeShare snippets."
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400 text-xs font-semibold"
            >
              <Sparkles className="w-3.5 h-3.5" /> Purge Expired Snippets
            </button>
          )}
        </div>
      </div>

      {/* Category Switcher + Search */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap gap-1.5 p-1 rounded-xl border border-border bg-bg-card">
          {CONTENT_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setKind(t.id);
                setSearch("");
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold ${
                kind === t.id
                  ? "bg-amber-400 text-slate-950"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              <t.icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${kind} (${total})...`}
            className="w-full rounded-xl bg-bg-input border border-border pl-8 pr-3 py-1.5 text-xs"
          />
        </div>
      </div>

      {loading ? (
        <div className="glass-card p-8 flex items-center justify-center gap-2 text-xs text-text-secondary">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading {kind}...
        </div>
      ) : rows.length === 0 ? (
        <div className="glass-card p-8 text-center text-xs text-text-muted">
          No {kind} matched your filter.
        </div>
      ) : (
        <div className="space-y-2">
          {rows.map((row) => {
            const id = String(row.id);
            const busy = busyId === id;
            const isApproved = Boolean(row.isApproved);
            return (
              <div
                key={id}
                className="glass-card p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-0.5">
                  {kind === "posts" && (
                    <>
                      <div className="text-xs font-bold text-text-primary flex items-center gap-2">
                        <span className="truncate">{String(row.title)}</span>
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${isApproved ? "bg-emerald-500/15 text-emerald-500" : "bg-amber-500/15 text-amber-500"}`}>
                          {isApproved ? "LIVE" : "HIDDEN"}
                        </span>
                      </div>
                      <div className="text-[11px] text-text-secondary line-clamp-1">{String(row.content)}</div>
                      <div className="text-[11px] text-text-muted">
                        By {String(row.author)} · {String(row.createdAt)} · {String(row.upvotes)} votes · {String(row.commentsCount)} replies
                      </div>
                    </>
                  )}

                  {kind === "reviews" && (
                    <>
                      <div className="text-xs font-bold text-text-primary flex flex-wrap items-center gap-2">
                        <span>{String(row.facultyName)}</span>
                        {Boolean(row.courseCode) && (
                          <span className="font-mono text-[11px] text-accent">{String(row.courseCode)}</span>
                        )}
                        <span className="text-amber-500">★ {String(row.rating)}</span>
                        {Boolean(row.isFlagged) && (
                          <span className="px-1.5 py-0.5 rounded bg-red-500/15 text-red-500 text-[10px] font-bold">FLAGGED</span>
                        )}
                        {!isApproved && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500 text-[10px] font-bold">HIDDEN</span>
                        )}
                      </div>
                      <div className="text-[11px] text-text-secondary line-clamp-2">{String(row.reviewText)}</div>
                      <div className="text-[11px] text-text-muted">By {String(row.author)} · {String(row.createdAt)}</div>
                    </>
                  )}

                  {kind === "questions" && (
                    <>
                      <div className="text-xs font-bold text-text-primary flex flex-wrap items-center gap-2">
                        <span className="font-mono text-accent">{String(row.courseCode)}</span>
                        <span>{String(row.title)}</span>
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${isApproved ? "bg-emerald-500/15 text-emerald-500" : "bg-amber-500/15 text-amber-500"}`}>
                          {isApproved ? "LIVE" : "HIDDEN"}
                        </span>
                      </div>
                      <div className="text-[11px] text-text-muted">
                        {String(row.examType)} · {String(row.semester)} · {String(row.filesCount)} file(s) · {String(row.downloads)} downloads · By {String(row.uploader)}
                      </div>
                    </>
                  )}

                  {kind === "mart" && (
                    <>
                      <div className="text-xs font-bold text-text-primary flex flex-wrap items-center gap-2">
                        <span>{String(row.title)}</span>
                        <span className="text-emerald-500">৳{Number(row.priceBdt).toLocaleString()}</span>
                        {Boolean(row.isSold) && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-500/20 text-text-secondary text-[10px] font-bold">SOLD</span>
                        )}
                        {!isApproved && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500 text-[10px] font-bold">HIDDEN</span>
                        )}
                      </div>
                      <div className="text-[11px] text-text-muted">
                        {String(row.category)} · {String(row.condition)} · Seller: {String(row.seller)}
                        {row.shopName ? ` (Shop: ${String(row.shopName)})` : ""} · {String(row.createdAt)}
                      </div>
                    </>
                  )}

                  {kind === "resources" && (
                    <>
                      <div className="text-xs font-bold text-text-primary flex items-center gap-2">
                        <span>{String(row.title)}</span>
                        <span className="font-mono text-[11px] text-accent">{String(row.courseCode)}</span>
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${isApproved ? "bg-emerald-500/15 text-emerald-500" : "bg-amber-500/15 text-amber-500"}`}>
                          {isApproved ? "LIVE" : "HIDDEN"}
                        </span>
                      </div>
                      <div className="text-[11px] text-text-muted truncate">
                        {String(row.fileUrl)} · By {String(row.author)} · {String(row.downloadCount)} clicks
                      </div>
                    </>
                  )}

                  {kind === "chat" && (
                    <>
                      <div className="text-xs font-semibold text-text-primary flex flex-wrap items-center gap-2">
                        <span className="px-1.5 py-0.5 rounded bg-bg-input border border-border text-[10px] uppercase">
                          #{String(row.room)}
                        </span>
                        <span>{String(row.author)}</span>
                        {Boolean(row.isPinned) && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-bold">PINNED</span>
                        )}
                        {Boolean(row.isEdited) && (
                          <span className="text-[10px] italic text-text-muted">edited</span>
                        )}
                        {Boolean(row.isDeleted) && (
                          <span className="px-1.5 py-0.5 rounded bg-red-500/15 text-red-500 text-[10px] font-bold">DELETED</span>
                        )}
                      </div>
                      <div className="text-xs text-text-secondary">{String(row.content)}</div>
                      <div className="text-[11px] text-text-muted">{String(row.createdAt)} · {String(row.likes)} reactions</div>
                    </>
                  )}

                  {kind === "codeshare" && (
                    <>
                      <div className="text-xs font-bold text-text-primary flex items-center gap-2">
                        <span className="font-mono text-accent">/{String(row.slug)}</span>
                        <span>{String(row.title)}</span>
                        <span className="px-1.5 py-0.5 rounded bg-bg-input border border-border text-[10px]">
                          {String(row.language)}
                        </span>
                        {Boolean(row.isExpired) && (
                          <span className="px-1.5 py-0.5 rounded bg-red-500/15 text-red-500 text-[10px] font-bold">EXPIRED</span>
                        )}
                      </div>
                      <div className="text-[11px] text-text-muted">
                        By {String(row.authorName)} · {String(row.views)} views · Expires {String(row.expiresAt)}
                      </div>
                    </>
                  )}
                </div>

                {/* Action buttons */}
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  {kind === "posts" && (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void runAction(
                            id,
                            () => updateAdminPost(id, { isApproved: !isApproved }),
                            isApproved ? "Post hidden." : "Post approved."
                          )
                        }
                        className="px-2.5 py-1 rounded-lg border border-border text-xs font-semibold inline-flex items-center gap-1"
                      >
                        {isApproved ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        {isApproved ? "Hide" : "Show"}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          if (window.confirm("Permanently delete this forum post?")) {
                            void runAction(id, () => deleteAdminPost(id), "Post deleted.");
                          }
                        }}
                        className="p-1.5 rounded-lg border border-red-500/20 text-red-500 hover:bg-red-500/10"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}

                  {kind === "reviews" && (
                    <>
                      {Boolean(row.isFlagged) && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void runAction(
                              id,
                              () => updateAdminReview(id, { isFlagged: false, isApproved: true }),
                              "Flag cleared & approved."
                            )
                          }
                          className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-500 text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Clear Flag
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void runAction(
                            id,
                            () => updateAdminReview(id, { isApproved: !isApproved }),
                            isApproved ? "Review hidden." : "Review approved."
                          )
                        }
                        className="px-2.5 py-1 rounded-lg border border-border text-xs font-semibold"
                      >
                        {isApproved ? "Hide" : "Approve"}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          if (window.confirm("Permanently delete this review?")) {
                            void runAction(id, () => deleteAdminReview(id), "Review deleted.");
                          }
                        }}
                        className="p-1.5 rounded-lg border border-red-500/20 text-red-500 hover:bg-red-500/10"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}

                  {kind === "questions" && (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void runAction(
                            id,
                            () => updateAdminQuestionPaper(id, { isApproved: !isApproved }),
                            isApproved ? "Paper hidden." : "Paper approved."
                          )
                        }
                        className="px-2.5 py-1 rounded-lg border border-border text-xs font-semibold"
                      >
                        {isApproved ? "Hide" : "Approve"}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          if (window.confirm("Delete this question paper and its stored files?")) {
                            void runAction(id, () => deleteAdminQuestionPaper(id), "Question paper deleted.");
                          }
                        }}
                        className="p-1.5 rounded-lg border border-red-500/20 text-red-500 hover:bg-red-500/10"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}

                  {kind === "mart" && (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void runAction(
                            id,
                            () => updateAdminMartItem(id, { isSold: !Boolean(row.isSold) }),
                            row.isSold ? "Marked active." : "Marked sold."
                          )
                        }
                        className="px-2.5 py-1 rounded-lg border border-border text-xs font-semibold"
                      >
                        {row.isSold ? "Mark Active" : "Mark Sold"}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void runAction(
                            id,
                            () => updateAdminMartItem(id, { isApproved: !isApproved }),
                            isApproved ? "Listing hidden." : "Listing approved."
                          )
                        }
                        className="px-2.5 py-1 rounded-lg border border-border text-xs font-semibold"
                      >
                        {isApproved ? "Hide" : "Show"}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          if (window.confirm("Permanently delete this Campus Mart listing?")) {
                            void runAction(id, () => deleteAdminMartItem(id), "Listing deleted.");
                          }
                        }}
                        className="p-1.5 rounded-lg border border-red-500/20 text-red-500 hover:bg-red-500/10"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}

                  {kind === "resources" && (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void runAction(
                            id,
                            () => updateAdminResource(id, { isApproved: !isApproved }),
                            isApproved ? "Resource hidden." : "Resource approved."
                          )
                        }
                        className="px-2.5 py-1 rounded-lg border border-border text-xs font-semibold"
                      >
                        {isApproved ? "Hide" : "Approve"}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          if (window.confirm("Delete this resource?")) {
                            void runAction(id, () => deleteAdminResource(id), "Resource deleted.");
                          }
                        }}
                        className="p-1.5 rounded-lg border border-red-500/20 text-red-500 hover:bg-red-500/10"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}

                  {kind === "chat" && (
                    <>
                      {!Boolean(row.isDeleted) && (
                        <>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void runAction(
                                id,
                                () => togglePinAdminChatMessage(id),
                                row.isPinned ? "Message unpinned." : "Message pinned in channel."
                              )
                            }
                            className="px-2 py-1 rounded-lg border border-amber-500/30 text-amber-600 dark:text-amber-400 text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <Pin className="w-3 h-3" />
                            {row.isPinned ? "Unpin" : "Pin"}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              const nextText = window.prompt(
                                "Edit UniChat message content:",
                                String(row.content)
                              );
                              if (nextText !== null && nextText.trim()) {
                                void runAction(
                                  id,
                                  () => editAdminChatMessage(id, nextText),
                                  "Message edited."
                                );
                              }
                            }}
                            className="p-1.5 rounded-lg border border-border text-text-secondary hover:border-accent"
                            title="Edit message"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void runAction(
                            id,
                            () => toggleDeleteChatMessage(id, !Boolean(row.isDeleted)),
                            row.isDeleted ? "Message restored." : "Message hidden."
                          )
                        }
                        className="px-2.5 py-1 rounded-lg border border-border text-xs font-semibold"
                      >
                        {row.isDeleted ? "Restore" : "Hide"}
                      </button>
                    </>
                  )}

                  {kind === "codeshare" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm(`Delete snippet /${String(row.slug)}?`)) {
                          void runAction(id, () => deleteAdminCodeSnippet(id), "Snippet deleted.");
                        }
                      }}
                      className="p-1.5 rounded-lg border border-red-500/20 text-red-500 hover:bg-red-500/10"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
