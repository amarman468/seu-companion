"use client";

import { useState, useEffect, use, useRef } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  ThumbsUp,
  ThumbsDown,
  MessageSquare,
  Clock,
  Send,
  EyeOff,
  Eye,
  Share2,
  Bookmark,
  Check,
  ShieldCheck,
  Lock,
  Info,
} from "lucide-react";
import { useUiConfig, usePageOverride } from "@/components/studio/StudioContext";
import { StudioEmptyState } from "@/components/studio/StudioUI";
import { toast } from "sonner";
import { getPost, getMorePostComments, addComment, upvotePost, downvotePost } from "../actions";

interface CommentItem {
  id: string;
  author: string;
  authorRole?: string;
  isAnonymous: boolean;
  content: string;
  createdAt: string;
}

interface PostDetail {
  id: string;
  title: string;
  content: string;
  author: string;
  authorRole?: string;
  department: string;
  tags: string[];
  createdAt: string;
  upvotes: number;
  downvotes: number;
  views?: number;
  isAnonymous: boolean;
  userVoted?: "up" | "down";
  totalComments?: number;
  comments: CommentItem[];
}

export default function PostDetailPage({
  params,
}: {
  params: Promise<{ postId: string }>;
}) {
  const resolvedParams = use(params);
  const postId = resolvedParams.postId;

  const ui = useUiConfig();
  const page = usePageOverride("/dashboard/forum");
  const allowAnonymous = ui.modules.forum.allowAnonymous || page.isAdmin;

  const [post, setPost] = useState<PostDetail | null>(null);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [votes, setVotes] = useState({
    upvotes: 0,
    downvotes: 0,
    userVote: null as "up" | "down" | null,
  });

  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [commentError, setCommentError] = useState("");
  const [totalComments, setTotalComments] = useState(0);
  const [newComment, setNewComment] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isBookmarked, setIsBookmarked] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function loadPost() {
      setIsLoading(true);
      setError("");
      try {
        const res = await getPost(postId);
        if (cancelled) return;
        try {
          const parsed = JSON.parse(localStorage.getItem("seu_saved_posts") || "[]");
          const saved = Array.isArray(parsed)
            ? parsed.filter((x): x is string => typeof x === "string")
            : [];
          setIsBookmarked(saved.includes(postId));
        } catch {
          // ignore storage errors
        }
        if (res.data) {
          setPost(res.data);
          setComments(res.data.comments || []);
          setTotalComments(res.data.totalComments ?? (res.data.comments?.length || 0));
          setVotes({
            upvotes: res.data.upvotes,
            downvotes: res.data.downvotes,
            userVote: res.data.userVoted || null,
          });
        } else {
          setError(res.error || "Post not found");
        }
      } catch {
        if (!cancelled) setError("Failed to load discussion thread. Please refresh.");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    void loadPost();
    return () => {
      cancelled = true;
    };
  }, [postId]);

  const toggleBookmark = () => {
    const next = !isBookmarked;
    setIsBookmarked(next);
    try {
      const parsed = JSON.parse(localStorage.getItem("seu_saved_posts") || "[]");
      const saved = new Set<string>(
        Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : []
      );
      if (next) saved.add(postId);
      else saved.delete(postId);
      localStorage.setItem("seu_saved_posts", JSON.stringify([...saved]));
    } catch {
      // ignore storage errors
    }
  };

  const [loadingMoreComments, setLoadingMoreComments] = useState(false);
  const votingRef = useRef(false);

  const handleVote = async (type: "up" | "down") => {
    if (!post || votingRef.current || page.isReadOnlyForUser) return;
    votingRef.current = true;
    const prevVotes = votes;

    // Accurate optimistic UI update (+1/-1 per counter, never +2 on single counter)
    if (votes.userVote === type) {
      setVotes({
        userVote: null,
        upvotes: type === "up" ? Math.max(0, votes.upvotes - 1) : votes.upvotes,
        downvotes: type === "down" ? Math.max(0, votes.downvotes - 1) : votes.downvotes,
      });
    } else {
      setVotes({
        userVote: type,
        upvotes:
          type === "up"
            ? votes.upvotes + 1
            : votes.userVote === "up"
              ? Math.max(0, votes.upvotes - 1)
              : votes.upvotes,
        downvotes:
          type === "down"
            ? votes.downvotes + 1
            : votes.userVote === "down"
              ? Math.max(0, votes.downvotes - 1)
              : votes.downvotes,
      });
    }

    try {
      const res = type === "up" ? await upvotePost(postId) : await downvotePost(postId);
      if ("success" in res && res.success) {
        setVotes({
          upvotes: res.upvotes,
          downvotes: res.downvotes,
          userVote: res.userVote,
        });
      } else {
        setVotes(prevVotes);
        toast.error(("error" in res && res.error) || "Could not record your vote.");
      }
    } catch {
      setVotes(prevVotes);
      toast.error("Network error while voting. Please try again.");
    } finally {
      votingRef.current = false;
    }
  };

  const handleLoadMoreComments = async () => {
    if (loadingMoreComments || comments.length === 0) return;
    const lastId = comments[comments.length - 1]?.id;
    if (!lastId) return;
    setLoadingMoreComments(true);
    try {
      const res = await getMorePostComments(postId, lastId);
      if (res.data && res.data.length > 0) {
        setComments((prev) => {
          const seen = new Set(prev.map((c) => c.id));
          return [...prev, ...res.data!.filter((c) => !seen.has(c.id))];
        });
      } else if (res.error) {
        toast.error(res.error);
      }
    } catch {
      toast.error("Failed to load more replies. Please try again.");
    } finally {
      setLoadingMoreComments(false);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim() || isSubmitting || page.isReadOnlyForUser) return;

    setCommentError("");
    setIsSubmitting(true);
    try {
      const effectiveAnon = allowAnonymous ? isAnonymous : false;
      const res = await addComment(postId, newComment, effectiveAnon);
      if (res.success && res.data) {
        setComments((prev) => [...prev, res.data as CommentItem]);
        setTotalComments((prev) => prev + 1);
        setNewComment("");
      } else {
        setCommentError(res.error || "Failed to post reply. Please try again.");
      }
    } catch (err) {
      console.error("Comment submission failed:", err);
      setCommentError("Network error while posting reply. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleShare = async () => {
    if (typeof window === "undefined" || !navigator.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Clipboard unavailable on insecure origins
    }
  };

  if (isLoading) {
    return (
      <div className="max-w-4xl mx-auto space-y-5 animate-pulse" aria-busy="true">
        <div className="studio-surface h-14" />
        <div className="studio-card p-6 sm:p-8 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-bg-card-hover" />
            <div className="space-y-1.5 flex-1">
              <div className="h-4 w-44 rounded bg-bg-card-hover" />
              <div className="h-3 w-32 rounded bg-bg-card-hover/70" />
            </div>
          </div>
          <div className="h-6 w-3/4 rounded bg-bg-card-hover" />
          <div className="space-y-2">
            <div className="h-4 w-full rounded bg-bg-card-hover/70" />
            <div className="h-4 w-5/6 rounded bg-bg-card-hover/60" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !post) {
    return (
      <div className="max-w-4xl mx-auto py-8">
        <StudioEmptyState
          icon={<MessageSquare className="w-6 h-6" />}
          iconAccent="from-blue-400 to-indigo-500"
          title={error || "Discussion not found"}
          description="This thread may have been removed or is no longer available."
          action={
            <Link
              href="/dashboard/forum"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-primary transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Student Forum
            </Link>
          }
        />
      </div>
    );
  }

  const combinedNotice = page.noticeBanner || ui.modules.forum.welcomeNotice?.trim() || "";
  const replyTotal = Math.max(totalComments, comments.length);
  const netScore = votes.upvotes - votes.downvotes;

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      {/* Studio Thread Utility Header */}
      <div className="studio-surface overflow-hidden">
        <div className="px-4 py-3 flex items-center justify-between gap-2">
          <Link
            href="/dashboard/forum"
            className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-text-secondary hover:text-text-primary transition-colors min-w-0"
          >
            <span className="w-8 h-8 rounded-xl bg-bg-card border border-border flex items-center justify-center flex-shrink-0">
              <ArrowLeft className="w-4 h-4" />
            </span>
            <span className="sm:hidden">Forum</span>
            <span className="hidden sm:inline truncate">Back to All Discussions</span>
          </Link>

          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={toggleBookmark}
              className={`px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                isBookmarked
                  ? "bg-accent/15 border-accent/40 text-accent"
                  : "bg-bg-card border-border hover:border-border-hover text-text-secondary hover:text-text-primary"
              }`}
              title="Save Thread"
            >
              <Bookmark className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isBookmarked ? "Saved" : "Save"}</span>
            </button>

            <button
              type="button"
              onClick={handleShare}
              className="px-3 py-2 rounded-xl bg-bg-card border border-border hover:border-border-hover text-text-secondary hover:text-text-primary text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              title="Copy Link"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-success" />
                  <span className="text-success">Copied</span>
                </>
              ) : (
                <>
                  <Share2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Share</span>
                </>
              )}
            </button>
          </div>
        </div>

        {combinedNotice && (
          <div className="px-4 py-2 border-t border-border/70 bg-bg-card/70 text-xs text-text-secondary flex items-center gap-2">
            <Info className="w-3.5 h-3.5 flex-shrink-0 text-accent" />
            <span className="leading-snug">{combinedNotice}</span>
          </div>
        )}

        {page.isReadOnlyForUser && (
          <div className="px-4 py-2 border-t border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 flex-shrink-0" />
            <span>Student Forum is currently read-only. New replies are paused.</span>
          </div>
        )}
      </div>

      {/* Main Post Card */}
      <motion.article
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18 }}
        className="studio-card p-5 sm:p-6 lg:p-7 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/80 pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-400 to-indigo-500 flex items-center justify-center text-slate-950 font-bold text-sm flex-shrink-0 shadow-sm">
              {post.isAnonymous ? (
                <EyeOff className="w-4 h-4" />
              ) : (
                (post.author[0] || "S").toUpperCase()
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <span className="font-bold text-text-primary text-sm break-words">
                  {post.author}
                </span>
                {post.authorRole && (
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-bg-sidebar/80 text-accent font-semibold border border-border/80">
                    {post.authorRole}
                  </span>
                )}
                <span className="px-2.5 py-0.5 rounded-full bg-blue-500/12 border border-blue-500/25 text-blue-700 dark:text-sky-300 text-[11px] font-semibold">
                  {post.department}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-text-muted mt-0.5">
                <Clock className="w-3 h-3" />
                <span className="font-mono tabular-nums">{post.createdAt}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-success font-medium">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {post.authorRole === "Admin" ? "SEU Admin" : "SEU Member"}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-3.5">
          <h1 className="text-lg sm:text-xl lg:text-2xl font-bold text-text-primary leading-snug tracking-tight break-words">
            {post.title}
          </h1>
          <p className="text-text-secondary text-sm lg:text-[15px] leading-relaxed whitespace-pre-line break-words">
            {post.content}
          </p>
        </div>

        {post.tags && post.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {post.tags.map((tag) => (
              <span
                key={tag}
                className="px-2.5 py-0.5 rounded-full bg-bg-sidebar/70 border border-border/80 text-xs text-text-muted font-medium"
              >
                #{tag}
              </span>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-border/80">
          <div className="inline-flex items-center gap-0.5 bg-bg-sidebar/70 border border-border/80 rounded-xl p-1">
            <button
              type="button"
              disabled={page.isReadOnlyForUser}
              onClick={() => handleVote("up")}
              aria-label="Upvote post"
              className={`p-2 rounded-lg transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                votes.userVote === "up"
                  ? "bg-success/20 text-success"
                  : "text-text-muted hover:text-success hover:bg-success/10"
              }`}
            >
              <ThumbsUp className="w-4 h-4" />
            </button>
            <span
              className={`text-sm font-bold font-mono tabular-nums px-2 min-w-[28px] text-center ${
                votes.userVote === "up"
                  ? "text-success"
                  : votes.userVote === "down"
                    ? "text-danger"
                    : "text-text-primary"
              }`}
            >
              {netScore}
            </span>
            <button
              type="button"
              disabled={page.isReadOnlyForUser}
              onClick={() => handleVote("down")}
              aria-label="Downvote post"
              className={`p-2 rounded-lg transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                votes.userVote === "down"
                  ? "bg-danger/20 text-danger"
                  : "text-text-muted hover:text-danger hover:bg-danger/10"
              }`}
            >
              <ThumbsDown className="w-4 h-4" />
            </button>
          </div>

          <div className="studio-pill">
            <MessageSquare className="w-3.5 h-3.5 text-accent" />
            <span className="font-mono tabular-nums">{replyTotal}</span>
            <span>{replyTotal === 1 ? "reply" : "replies"}</span>
          </div>

          <div className="studio-pill">
            <Eye className="w-3.5 h-3.5 text-text-muted" />
            <span className="font-mono tabular-nums">{post.views ?? 1}</span>
            <span>views</span>
          </div>
        </div>
      </motion.article>

      {/* Replies Section */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
          <h2 className="text-base sm:text-lg font-bold text-text-primary flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-accent flex-shrink-0" />
            <span>Discussion Thread</span>
            <span className="studio-pill font-mono tabular-nums">{replyTotal}</span>
          </h2>
          {totalComments > comments.length && (
            <span className="text-xs text-text-muted font-mono tabular-nums">
              Showing {comments.length} of {totalComments}
            </span>
          )}
        </div>

        {page.isReadOnlyForUser ? (
          <div className="studio-card p-4 sm:p-5 flex items-center gap-3 text-xs sm:text-sm text-amber-700 dark:text-amber-300 bg-amber-500/5 border-amber-500/25">
            <Lock className="w-4 h-4 flex-shrink-0" />
            <span>Replies are disabled while the Student Forum is in read-only mode.</span>
          </div>
        ) : (
          <form onSubmit={handleAddComment} className="studio-card p-4 sm:p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-[11px] font-semibold text-text-muted uppercase tracking-wider">
                Add Your Reply
              </label>

              {allowAnonymous ? (
                <button
                  type="button"
                  onClick={() => setIsAnonymous(!isAnonymous)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                    isAnonymous
                      ? "bg-accent/15 border-accent/40 text-accent"
                      : "bg-bg-sidebar/60 border-border/80 text-text-muted hover:text-text-primary hover:border-border-hover"
                  }`}
                >
                  {isAnonymous ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5" />
                      <span>Posting Anonymously</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      <span>Posting Publicly</span>
                    </>
                  )}
                </button>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-bg-sidebar/60 border border-border/80 text-[11px] text-text-muted">
                  <Eye className="w-3 h-3" />
                  Public identity required
                </span>
              )}
            </div>

            {commentError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-danger/10 border border-danger/25 text-danger text-xs font-medium"
              >
                {commentError}
              </div>
            )}

            <textarea
              required
              maxLength={2000}
              rows={3}
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              placeholder="Share syllabus insights, exam tips, or respectful feedback..."
              className="studio-input w-full px-3.5 py-3 text-base sm:text-sm resize-none leading-relaxed"
            />

            <div className="flex items-center justify-between gap-3">
              <span className="text-[11px] font-mono tabular-nums text-text-muted">
                {newComment.length.toLocaleString()} / 2,000
              </span>
              <button
                type="submit"
                disabled={isSubmitting || !newComment.trim()}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 font-semibold text-xs sm:text-sm hover:brightness-105 transition-colors disabled:opacity-50 shadow-sm"
              >
                <Send className="w-3.5 h-3.5" />
                {isSubmitting ? "Posting..." : "Post Reply"}
              </button>
            </div>
          </form>
        )}

        <div className="space-y-3">
          {comments.length === 0 ? (
            <StudioEmptyState
              icon={<MessageSquare className="w-6 h-6" />}
              iconAccent="from-blue-400 to-indigo-500"
              title="No replies yet"
              description="Be the first student to share an answer, insight, or helpful perspective on this thread."
            />
          ) : (
            comments.map((comment) => (
              <div key={comment.id} className="studio-card p-4 sm:p-5 space-y-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-bg-sidebar border border-border/80 flex items-center justify-center text-xs font-bold text-text-primary flex-shrink-0">
                    {comment.isAnonymous ? (
                      <EyeOff className="w-3.5 h-3.5 text-text-muted" />
                    ) : (
                      (comment.author[0] || "S").toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-bold text-text-primary break-words">
                        {comment.author}
                      </span>
                      {comment.authorRole && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-bg-sidebar/80 text-accent font-semibold border border-border/80">
                          {comment.authorRole}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-text-muted font-mono tabular-nums">
                      {comment.createdAt}
                    </div>
                  </div>
                </div>

                <p className="text-sm text-text-secondary sm:pl-10 leading-relaxed whitespace-pre-line break-words">
                  {comment.content}
                </p>
              </div>
            ))
          )}

          {comments.length < totalComments && (
            <div className="pt-2 text-center">
              <button
                type="button"
                disabled={loadingMoreComments}
                onClick={() => void handleLoadMoreComments()}
                className="px-4 py-2.5 rounded-xl bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-primary transition-colors disabled:opacity-50"
              >
                {loadingMoreComments
                  ? "Loading more replies..."
                  : `Load more replies (${totalComments - comments.length} remaining)`}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
