"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  MessageSquare,
  Star,
  FolderArchive,
  ShoppingBag,
  Home,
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
  deleteAdminToLetListing,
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
  updateAdminToLetListing,
  type AdminContentKind,
} from "../actions/content";
import { StudioEmptyState, StudioToolbar } from "@/components/studio/StudioUI";

const CONTENT_TABS: Array<{ id: AdminContentKind; label: string; icon: typeof MessageSquare }> = [
  { id: "posts", label: "Forum Posts", icon: MessageSquare },
  { id: "reviews", label: "Faculty Reviews", icon: Star },
  { id: "questions", label: "Question Bank", icon: FolderArchive },
  { id: "mart", label: "Campus Mart", icon: ShoppingBag },
  { id: "tolet", label: "Campus To-Let", icon: Home },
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

  const activeTabMeta = CONTENT_TABS.find((t) => t.id === kind) ?? CONTENT_TABS[0];
  const ActiveKindIcon = activeTabMeta.icon;

  return (
    <div className="space-y-4">
      {/* Top Studio Header Bar */}
      <div className="studio-surface p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400 to-amber-500 text-slate-950 flex items-center justify-center flex-shrink-0 shadow-sm">
            <ActiveKindIcon className="w-4 h-4" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm sm:text-base font-bold text-text-primary tracking-tight">
                All Live Community Content
              </h3>
              <span className="studio-pill font-mono tabular-nums">
                {total.toLocaleString()} {activeTabMeta.label.toLowerCase()}
              </span>
            </div>
            <p className="text-xs text-text-muted">
              Search, hide/approve, mark sold, pin, edit, or permanently remove any live item across the entire platform.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
          {kind === "chat" && (
            <button
              type="button"
              disabled={busyId === "purge-chat"}
              onClick={() =>
                void runAction(
                  "purge-chat",
                  () => purgeDeletedChatMessages(),
                  "Purged soft-deleted UniChat messages."
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300 text-xs font-semibold hover:bg-red-500/15 transition-colors disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" /> Purge Deleted Chat
            </button>
          )}
          {kind === "codeshare" && (
            <button
              type="button"
              disabled={busyId === "purge-code"}
              onClick={() =>
                void runAction(
                  "purge-code",
                  () => purgeExpiredCodeSnippets(),
                  "Purged expired CodeShare snippets."
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs font-semibold hover:bg-amber-500/15 transition-colors disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" /> Purge Expired Snippets
            </button>
          )}
        </div>
      </div>

      {/* Segmented Category Pill Bar */}
      <div
        role="tablist"
        aria-label="Community Content Categories"
        className="p-1.5 rounded-2xl bg-bg-sidebar/70 border border-border/80 flex items-center gap-1 overflow-x-auto hide-scrollbar"
      >
        {CONTENT_TABS.map((t) => {
          const active = kind === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setKind(t.id);
                setSearch("");
              }}
              className={`flex-shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                active
                  ? "bg-bg-card text-text-primary border border-accent/40 shadow-sm"
                  : "text-text-secondary hover:text-text-primary hover:bg-bg-card/50 border border-transparent"
              }`}
            >
              <t.icon className={`w-3.5 h-3.5 ${active ? "text-accent" : ""}`} />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Search Toolbar */}
      <StudioToolbar className="justify-between">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${activeTabMeta.label.toLowerCase()} (${total})...`}
            className="studio-input w-full pl-8 pr-3 py-2 text-base sm:text-xs"
          />
        </div>
        <span className="studio-pill font-mono tabular-nums self-start sm:self-center">
          Showing {rows.length} of {total.toLocaleString()}
        </span>
      </StudioToolbar>

      {loading ? (
        <div className="studio-card p-10 flex items-center justify-center gap-2.5 text-xs text-text-secondary">
          <Loader2 className="w-4 h-4 animate-spin text-accent" />
          <span>Loading {activeTabMeta.label.toLowerCase()}...</span>
        </div>
      ) : rows.length === 0 ? (
        <StudioEmptyState
          icon={<ActiveKindIcon className="w-6 h-6" />}
          title={`No ${activeTabMeta.label.toLowerCase()} found`}
          description="Try clearing or adjusting your search query to inspect other community items."
        />
      ) : (
        <div className="space-y-2.5">
          {rows.map((row) => {
            const id = String(row.id);
            const busy = busyId === id;
            const isApproved = Boolean(row.isApproved);
            return (
              <div
                key={id}
                className="studio-card p-3.5 sm:p-4 hover:border-border-hover transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  {kind === "posts" && (
                    <>
                      <div className="text-xs sm:text-[13px] font-bold text-text-primary flex flex-wrap items-center gap-2">
                        <span className="truncate">{String(row.title)}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            isApproved
                              ? "bg-emerald-500/15 border-emerald-500/25 text-emerald-700 dark:text-emerald-300"
                              : "bg-amber-500/15 border-amber-500/30 text-amber-700 dark:text-amber-300"
                          }`}
                        >
                          {isApproved ? "LIVE" : "HIDDEN"}
                        </span>
                      </div>
                      <div className="text-[11px] text-text-secondary line-clamp-1">{String(row.content)}</div>
                      <div className="text-[11px] text-text-muted flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>By {String(row.author)}</span>
                        <span className="font-mono tabular-nums">· {String(row.createdAt)}</span>
                        <span className="font-mono tabular-nums">
                          · {String(row.upvotes)} votes · {String(row.commentsCount)} replies
                        </span>
                      </div>
                    </>
                  )}

                  {kind === "reviews" && (
                    <>
                      <div className="text-xs sm:text-[13px] font-bold text-text-primary flex flex-wrap items-center gap-2">
                        <span>{String(row.facultyName)}</span>
                        {Boolean(row.courseCode) && (
                          <span className="font-mono text-[11px] text-accent">{String(row.courseCode)}</span>
                        )}
                        <span className="font-mono tabular-nums text-amber-600 dark:text-amber-400">
                          ★ {String(row.rating)}
                        </span>
                        {Boolean(row.isFlagged) && (
                          <span className="px-2 py-0.5 rounded-full bg-red-500/15 border border-red-500/30 text-red-700 dark:text-red-300 text-[10px] font-bold">
                            FLAGGED
                          </span>
                        )}
                        {!isApproved && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                            HIDDEN
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-text-secondary line-clamp-2">{String(row.reviewText)}</div>
                      <div className="text-[11px] text-text-muted">
                        By {String(row.author)} · <span className="font-mono tabular-nums">{String(row.createdAt)}</span>
                      </div>
                    </>
                  )}

                  {kind === "questions" && (
                    <>
                      <div className="text-xs sm:text-[13px] font-bold text-text-primary flex flex-wrap items-center gap-2">
                        <span className="font-mono text-accent">{String(row.courseCode)}</span>
                        <span>{String(row.title)}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            isApproved
                              ? "bg-emerald-500/15 border-emerald-500/25 text-emerald-700 dark:text-emerald-300"
                              : "bg-amber-500/15 border-amber-500/30 text-amber-700 dark:text-amber-300"
                          }`}
                        >
                          {isApproved ? "LIVE" : "HIDDEN"}
                        </span>
                      </div>
                      <div className="text-[11px] text-text-muted flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>{String(row.examType)} · {String(row.semester)}</span>
                        <span className="font-mono tabular-nums">
                          · {String(row.filesCount)} file(s) · {String(row.downloads)} downloads
                        </span>
                        <span>· By {String(row.uploader)}</span>
                      </div>
                    </>
                  )}

                  {kind === "mart" && (
                    <>
                      <div className="text-xs sm:text-[13px] font-bold text-text-primary flex flex-wrap items-center gap-2">
                        <span>{String(row.title)}</span>
                        <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
                          ৳{Number(row.priceBdt).toLocaleString()}
                        </span>
                        {Boolean(row.isSold) && (
                          <span className="px-2 py-0.5 rounded-full bg-bg-input border border-border text-text-secondary text-[10px] font-bold">
                            SOLD
                          </span>
                        )}
                        {!isApproved && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                            HIDDEN
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-text-muted">
                        {String(row.category)} · {String(row.condition)} · Seller: {String(row.seller)}
                        {row.shopName ? ` (Shop: ${String(row.shopName)})` : ""} ·{" "}
                        <span className="font-mono tabular-nums">{String(row.createdAt)}</span>
                      </div>
                    </>
                  )}

                  {kind === "tolet" && (
                    <>
                      <div className="text-xs sm:text-[13px] font-bold text-text-primary flex flex-wrap items-center gap-2">
                        <span>{String(row.title)}</span>
                        <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
                          {Number(row.rentBdt) === 0
                            ? "Negotiable"
                            : `৳${Number(row.rentBdt).toLocaleString()}/mo`}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-bg-input border border-border text-text-secondary text-[10px] font-bold">
                          {row.listingMode === "WANTED" ? "WANTED" : "TO-LET"}
                        </span>
                        {Boolean(row.isBooked) && (
                          <span className="px-2 py-0.5 rounded-full bg-bg-input border border-border text-text-secondary text-[10px] font-bold">
                            BOOKED
                          </span>
                        )}
                        {Boolean(row.isFlagged) && (
                          <span className="px-2 py-0.5 rounded-full bg-red-500/15 border border-red-500/30 text-red-700 dark:text-red-300 text-[10px] font-bold">
                            FLAGGED ({String(row.flagsCount || 1)})
                          </span>
                        )}
                        {!isApproved && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                            HIDDEN
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-text-muted">
                        {String(row.area)} · {String(row.propertyType)} · {String(row.genderPreference)} ·{" "}
                        <span className="font-mono tabular-nums">{String(row.photosCount)} photo(s)</span> ·
                        Poster: {String(row.poster)} ·{" "}
                        <span className="font-mono tabular-nums">{String(row.createdAt)}</span>
                      </div>
                    </>
                  )}

                  {kind === "resources" && (
                    <>
                      <div className="text-xs sm:text-[13px] font-bold text-text-primary flex flex-wrap items-center gap-2">
                        <span>{String(row.title)}</span>
                        <span className="font-mono text-[11px] text-accent">{String(row.courseCode)}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            isApproved
                              ? "bg-emerald-500/15 border-emerald-500/25 text-emerald-700 dark:text-emerald-300"
                              : "bg-amber-500/15 border-amber-500/30 text-amber-700 dark:text-amber-300"
                          }`}
                        >
                          {isApproved ? "LIVE" : "HIDDEN"}
                        </span>
                      </div>
                      <div className="text-[11px] text-text-muted truncate">
                        <span className="font-mono">{String(row.fileUrl)}</span> · By {String(row.author)} ·{" "}
                        <span className="font-mono tabular-nums">{String(row.downloadCount)} clicks</span>
                      </div>
                    </>
                  )}

                  {kind === "chat" && (
                    <>
                      <div className="text-xs font-semibold text-text-primary flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded-md bg-bg-input border border-border font-mono text-[10px] uppercase text-text-secondary">
                          #{String(row.room)}
                        </span>
                        <span className="font-bold">{String(row.author)}</span>
                        {Boolean(row.isPinned) && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                            PINNED
                          </span>
                        )}
                        {Boolean(row.isEdited) && (
                          <span className="text-[10px] italic text-text-muted">edited</span>
                        )}
                        {Boolean(row.isDeleted) && (
                          <span className="px-2 py-0.5 rounded-full bg-red-500/15 border border-red-500/30 text-red-700 dark:text-red-300 text-[10px] font-bold">
                            DELETED
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-text-secondary leading-relaxed">{String(row.content)}</div>
                      <div className="text-[11px] font-mono tabular-nums text-text-muted">
                        {String(row.createdAt)} · {String(row.likes)} reactions
                      </div>
                    </>
                  )}

                  {kind === "codeshare" && (
                    <>
                      <div className="text-xs sm:text-[13px] font-bold text-text-primary flex flex-wrap items-center gap-2">
                        <span className="font-mono text-accent">/{String(row.slug)}</span>
                        <span>{String(row.title)}</span>
                        <span className="px-2 py-0.5 rounded-md bg-bg-input border border-border font-mono text-[10px] text-text-secondary">
                          {String(row.language)}
                        </span>
                        {Boolean(row.isExpired) && (
                          <span className="px-2 py-0.5 rounded-full bg-red-500/15 border border-red-500/30 text-red-700 dark:text-red-300 text-[10px] font-bold">
                            EXPIRED
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-text-muted">
                        By {String(row.authorName)} ·{" "}
                        <span className="font-mono tabular-nums">
                          {String(row.views)} views · Expires {String(row.expiresAt)}
                        </span>
                      </div>
                    </>
                  )}
                </div>

                {/* Action buttons */}
                <div className="flex flex-wrap items-center gap-1.5 flex-shrink-0">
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
                        className="px-2.5 py-1.5 rounded-lg bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-secondary hover:text-text-primary inline-flex items-center gap-1 transition-colors disabled:opacity-50"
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
                        className="p-1.5 rounded-lg border border-red-500/25 text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors disabled:opacity-50"
                        aria-label="Delete forum post"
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
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 text-xs font-semibold inline-flex items-center gap-1 transition-colors disabled:opacity-50"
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
                        className="px-2.5 py-1.5 rounded-lg bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors disabled:opacity-50"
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
                        className="p-1.5 rounded-lg border border-red-500/25 text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors disabled:opacity-50"
                        aria-label="Delete review"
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
                        className="px-2.5 py-1.5 rounded-lg bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors disabled:opacity-50"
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
                        className="p-1.5 rounded-lg border border-red-500/25 text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors disabled:opacity-50"
                        aria-label="Delete question paper"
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
                        className="px-2.5 py-1.5 rounded-lg bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors disabled:opacity-50"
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
                        className="px-2.5 py-1.5 rounded-lg bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors disabled:opacity-50"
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
                        className="p-1.5 rounded-lg border border-red-500/25 text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors disabled:opacity-50"
                        aria-label="Delete Campus Mart listing"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}

                  {kind === "tolet" && (
                    <>
                      {Boolean(row.isFlagged) && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void runAction(
                              id,
                              () =>
                                updateAdminToLetListing(id, {
                                  isFlagged: false,
                                  isApproved: true,
                                }),
                              "Flag cleared & listing approved."
                            )
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 text-xs font-semibold inline-flex items-center gap-1 transition-colors disabled:opacity-50"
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
                            () =>
                              updateAdminToLetListing(id, {
                                isBooked: !Boolean(row.isBooked),
                              }),
                            row.isBooked ? "Marked available." : "Marked booked."
                          )
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors disabled:opacity-50"
                      >
                        {row.isBooked ? "Mark Active" : "Mark Booked"}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void runAction(
                            id,
                            () => updateAdminToLetListing(id, { isApproved: !isApproved }),
                            isApproved ? "To-Let hidden." : "To-Let approved."
                          )
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors disabled:opacity-50"
                      >
                        {isApproved ? "Hide" : "Approve"}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          if (
                            window.confirm(
                              "Permanently delete this Campus To-Let listing and its stored photos?"
                            )
                          ) {
                            void runAction(
                              id,
                              () => deleteAdminToLetListing(id),
                              "To-Let listing deleted."
                            );
                          }
                        }}
                        className="p-1.5 rounded-lg border border-red-500/25 text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors disabled:opacity-50"
                        aria-label="Delete Campus To-Let listing"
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
                        className="px-2.5 py-1.5 rounded-lg bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors disabled:opacity-50"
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
                        className="p-1.5 rounded-lg border border-red-500/25 text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors disabled:opacity-50"
                        aria-label="Delete resource"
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
                            className="px-2.5 py-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/15 text-xs font-semibold inline-flex items-center gap-1 transition-colors disabled:opacity-50"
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
                            className="p-1.5 rounded-lg bg-bg-card border border-border hover:border-accent text-text-secondary hover:text-text-primary transition-colors disabled:opacity-50"
                            title="Edit message"
                            aria-label="Edit message"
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
                        className="px-2.5 py-1.5 rounded-lg bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors disabled:opacity-50"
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
                      className="p-1.5 rounded-lg border border-red-500/25 text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors disabled:opacity-50"
                      aria-label="Delete code snippet"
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
