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
} from "lucide-react";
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
    if (!post || votingRef.current) return;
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
      }
    } catch {
      setVotes(prevVotes);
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
      }
    } catch {
      // Retain existing replies on transient error
    } finally {
      setLoadingMoreComments(false);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim() || isSubmitting) return;

    setCommentError("");
    setIsSubmitting(true);
    try {
      const res = await addComment(postId, newComment, isAnonymous);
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
      <div className="max-w-4xl mx-auto py-20 text-center">
        <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin mx-auto mb-4" />
        <p className="text-text-muted text-sm">Loading discussion thread...</p>
      </div>
    );
  }

  if (error || !post) {
    return (
      <div className="max-w-4xl mx-auto py-20 text-center space-y-4">
        <h2 className="text-xl font-bold text-danger">{error || "Post not found"}</h2>
        <Link
          href="/dashboard/forum"
          className="inline-flex items-center gap-2 text-sm text-accent hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Discussions
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-2">
        <Link
          href="/dashboard/forum"
          className="inline-flex items-center gap-2 text-sm text-text-muted hover:text-accent transition-colors min-w-0"
        >
          <ArrowLeft className="w-4 h-4 flex-shrink-0" />
          <span className="sm:hidden">Back</span>
          <span className="hidden sm:inline truncate">Back to All Discussions</span>
        </Link>

        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            onClick={toggleBookmark}
            className={`p-2 rounded-xl border text-sm flex items-center gap-1.5 transition-all ${
              isBookmarked
                ? "bg-accent/20 border-accent text-accent"
                : "bg-bg-card border-border text-text-muted hover:text-text-primary"
            }`}
            title="Save Thread"
          >
            <Bookmark className="w-4 h-4" />
            <span className="hidden sm:inline text-xs">
              {isBookmarked ? "Saved" : "Save"}
            </span>
          </button>

          <button
            onClick={handleShare}
            className="p-2 rounded-xl bg-bg-card border border-border text-text-muted hover:text-text-primary text-sm flex items-center gap-1.5 transition-all"
            title="Copy Link"
          >
            {copiedLink ? (
              <>
                <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span className="text-xs text-emerald-600 dark:text-emerald-400">Copied!</span>
              </>
            ) : (
              <>
                <Share2 className="w-4 h-4" />
                <span className="hidden sm:inline text-xs">Share</span>
              </>
            )}
          </button>
        </div>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-card p-4 sm:p-6 lg:p-8 space-y-5 sm:space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-primary flex items-center justify-center text-white font-bold flex-shrink-0">
              {post.isAnonymous ? "A" : post.author[0] || "S"}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <span className="font-semibold text-text-primary text-sm break-words">
                  {post.author}
                </span>
                {post.authorRole && (
                  <span className="text-[11px] px-2 py-0.5 rounded bg-bg-card text-accent font-medium border border-border">
                    {post.authorRole}
                  </span>
                )}
                <span className="px-2 py-0.5 rounded bg-primary/20 text-accent text-[11px] font-medium">
                  {post.department}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-text-muted mt-0.5">
                <Clock className="w-3.5 h-3.5" />
                <span>{post.createdAt}</span>
                <span>•</span>
                <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {post.authorRole === "Admin" ? "SEU Admin" : "SEU Member"}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <h1 className="text-lg sm:text-xl lg:text-2xl font-bold text-text-primary leading-snug break-words">
            {post.title}
          </h1>
          <p className="text-text-secondary text-sm lg:text-base leading-relaxed whitespace-pre-line break-words">
            {post.content}
          </p>
        </div>

        {post.tags && post.tags.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-2">
            {post.tags.map((tag) => (
              <span
                key={tag}
                className="px-2.5 py-1 rounded-lg bg-bg-card border border-border text-xs text-text-muted"
              >
                #{tag}
              </span>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-border/60">
          <div className="flex items-center gap-1 bg-bg-card border border-border rounded-xl p-1">
            <button
              onClick={() => handleVote("up")}
              aria-label="Upvote post"
              className={`p-2 rounded-lg transition-all ${
                votes.userVote === "up"
                  ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-400"
                  : "text-text-muted hover:text-emerald-600 dark:hover:text-emerald-400"
              }`}
            >
              <ThumbsUp className="w-4 h-4" />
            </button>
            <span className="text-sm font-bold text-text-primary px-2">
              {votes.upvotes - votes.downvotes}
            </span>
            <button
              onClick={() => handleVote("down")}
              aria-label="Downvote post"
              className={`p-2 rounded-lg transition-all ${
                votes.userVote === "down"
                  ? "bg-danger/20 text-danger"
                  : "text-text-muted hover:text-danger"
              }`}
            >
              <ThumbsDown className="w-4 h-4" />
            </button>
          </div>

          <div className="text-xs text-text-muted flex items-center gap-1.5">
            <MessageSquare className="w-4 h-4 text-accent flex-shrink-0" />
            <span>{Math.max(totalComments, comments.length)} student replies</span>
          </div>

          <div className="text-xs text-text-muted flex items-center gap-1.5">
            <Eye className="w-4 h-4 text-text-muted flex-shrink-0" />
            <span className="tabular-nums">{post.views ?? 1} views</span>
          </div>
        </div>
      </motion.div>

      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-text-primary flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-accent flex-shrink-0" />
            Discussion Thread ({Math.max(totalComments, comments.length)})
          </h2>
          {totalComments > comments.length && (
            <span className="text-xs text-text-muted">
              Showing {comments.length} of {totalComments} replies
            </span>
          )}
        </div>

        <form
          onSubmit={handleAddComment}
          className="glass-card p-4 sm:p-5 space-y-3 border border-border"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-semibold text-text-secondary uppercase tracking-wider">
              Add Your Perspective
            </label>

            <button
              type="button"
              onClick={() => setIsAnonymous(!isAnonymous)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${
                isAnonymous
                  ? "bg-purple-500/20 border-purple-500/40 text-purple-700 dark:text-purple-300"
                  : "bg-bg-card border-border text-text-muted hover:text-text-primary"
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
          </div>

          {commentError && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-danger/10 border border-danger/20 text-danger text-xs"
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
            className="w-full px-4 py-3 rounded-xl bg-bg-card border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent resize-none transition-all"
          />

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isSubmitting || !newComment.trim()}
              className="w-full sm:w-auto justify-center px-5 py-2.5 rounded-xl bg-gradient-to-r from-primary to-accent hover:opacity-95 text-white font-semibold text-sm flex items-center gap-2 shadow-lg transition-all disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              {isSubmitting ? "Posting..." : "Post Reply"}
            </button>
          </div>
        </form>

        <div className="space-y-3">
          {comments.map((comment) => (
            <div
              key={comment.id}
              className="glass-card p-4 lg:p-5 space-y-2.5 border border-border/70 hover:border-border transition-all"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-7 h-7 rounded-full bg-primary/70 flex items-center justify-center text-xs font-bold text-white flex-shrink-0">
                    {comment.isAnonymous ? "A" : comment.author[0] || "S"}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-text-primary break-words">
                        {comment.author}
                      </span>
                      {comment.authorRole && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-bg-card text-accent font-medium border border-border">
                          {comment.authorRole}
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-text-muted">{comment.createdAt}</div>
                  </div>
                </div>
              </div>

              <p className="text-sm text-text-secondary sm:pl-9 leading-relaxed break-words">
                {comment.content}
              </p>
            </div>
          ))}

          {comments.length < totalComments && (
            <div className="pt-2 text-center">
              <button
                type="button"
                disabled={loadingMoreComments}
                onClick={() => void handleLoadMoreComments()}
                className="px-4 py-2 rounded-xl bg-bg-card border border-border hover:border-accent text-xs font-semibold text-text-primary transition-colors disabled:opacity-50"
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
