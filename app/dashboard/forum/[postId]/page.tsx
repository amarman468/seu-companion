"use client";

import { useState, useEffect, use } from "react";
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
import { getPost, addComment, upvotePost, downvotePost } from "../actions";

interface CommentItem {
  id: string;
  author: string;
  authorRole?: string;
  isAnonymous: boolean;
  content: string;
  createdAt: string;
  upvotes: number;
  userVoted?: "up" | "down";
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
  isAnonymous: boolean;
  userVoted?: "up" | "down";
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
  const [newComment, setNewComment] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isBookmarked, setIsBookmarked] = useState(false);

  useEffect(() => {
    async function loadPost() {
      setIsLoading(true);
      const res = await getPost(postId);
      if (res.data) {
        setPost(res.data);
        setComments(res.data.comments || []);
        setVotes({
          upvotes: res.data.upvotes,
          downvotes: res.data.downvotes,
          userVote: res.data.userVoted || null,
        });
      } else {
        setError(res.error || "Post not found");
      }
      setIsLoading(false);
    }
    loadPost();
  }, [postId]);

  const handleVote = async (type: "up" | "down") => {
    if (!post) return;

    // Optimistic UI update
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
            ? votes.upvotes + (votes.userVote === "down" ? 2 : 1)
            : votes.userVote === "up"
            ? Math.max(0, votes.upvotes - 1)
            : votes.upvotes,
        downvotes:
          type === "down"
            ? votes.downvotes + (votes.userVote === "up" ? 2 : 1)
            : votes.userVote === "down"
            ? Math.max(0, votes.downvotes - 1)
            : votes.downvotes,
      });
    }

    if (type === "up") {
      await upvotePost(postId);
    } else {
      await downvotePost(postId);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim() || isSubmitting) return;

    setIsSubmitting(true);
    const res = await addComment(postId, newComment, isAnonymous);
    if (res.success && res.data) {
      setComments((prev) => [...prev, res.data as CommentItem]);
      setNewComment("");
    }
    setIsSubmitting(false);
  };

  const handleShare = () => {
    if (typeof window !== "undefined") {
      navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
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
        <h2 className="text-xl font-bold text-error">{error || "Post not found"}</h2>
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
      {/* Back Button */}
      <div className="flex items-center justify-between">
        <Link
          href="/dashboard/forum"
          className="inline-flex items-center gap-2 text-sm text-text-muted hover:text-accent transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to All Discussions
        </Link>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsBookmarked(!isBookmarked)}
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
                <Check className="w-4 h-4 text-emerald-400" />
                <span className="text-xs text-emerald-400">Copied!</span>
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

      {/* Main Post Card */}
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-card p-6 lg:p-8 space-y-6"
      >
        {/* Post Metadata Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-primary flex items-center justify-center text-white font-bold">
              {post.isAnonymous ? "A" : (post.author[0] || "S")}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-text-primary text-sm">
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
              <div className="flex items-center gap-1.5 text-xs text-text-muted mt-0.5">
                <Clock className="w-3.5 h-3.5" />
                <span>{post.createdAt}</span>
                <span>•</span>
                <span className="flex items-center gap-1 text-emerald-400">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Verified Student
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Post Body */}
        <div className="space-y-4">
          <h1 className="text-xl lg:text-2xl font-bold text-text-primary leading-snug">
            {post.title}
          </h1>
          <p className="text-text-secondary text-sm lg:text-base leading-relaxed whitespace-pre-line">
            {post.content}
          </p>
        </div>

        {/* Tags */}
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

        {/* Voting Bar */}
        <div className="flex items-center gap-3 pt-4 border-t border-border/60">
          <div className="flex items-center gap-1 bg-bg-card border border-border rounded-xl p-1">
            <button
              onClick={() => handleVote("up")}
              className={`p-2 rounded-lg transition-all ${
                votes.userVote === "up"
                  ? "bg-emerald-500/20 text-emerald-400"
                  : "text-text-muted hover:text-emerald-400"
              }`}
            >
              <ThumbsUp className="w-4 h-4" />
            </button>
            <span className="text-sm font-bold text-text-primary px-2">
              {votes.upvotes - votes.downvotes}
            </span>
            <button
              onClick={() => handleVote("down")}
              className={`p-2 rounded-lg transition-all ${
                votes.userVote === "down"
                  ? "bg-danger/20 text-danger"
                  : "text-text-muted hover:text-danger"
              }`}
            >
              <ThumbsDown className="w-4 h-4" />
            </button>
          </div>

          <div className="text-xs text-text-muted flex items-center gap-1.5 ml-2">
            <MessageSquare className="w-4 h-4 text-accent" />
            <span>{comments.length} student replies</span>
          </div>
        </div>
      </motion.div>

      {/* Discussion & Comments Section */}
      <div className="space-y-4">
        <h2 className="text-lg font-bold text-text-primary flex items-center gap-2">
          <MessageSquare className="w-5 h-5 text-accent" />
          Discussion Thread ({comments.length})
        </h2>

        {/* Write Comment Box */}
        <form
          onSubmit={handleAddComment}
          className="glass-card p-5 space-y-3 border border-border"
        >
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-text-secondary uppercase tracking-wider">
              Add Your Perspective
            </label>

            {/* Anonymous Toggle */}
            <button
              type="button"
              onClick={() => setIsAnonymous(!isAnonymous)}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium border transition-all ${
                isAnonymous
                  ? "bg-purple-500/20 border-purple-500/40 text-purple-300"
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

          <textarea
            required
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
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-primary to-accent hover:opacity-95 text-white font-semibold text-sm flex items-center gap-2 shadow-lg transition-all disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              {isSubmitting ? "Posting..." : "Post Reply"}
            </button>
          </div>
        </form>

        {/* Comments List */}
        <div className="space-y-3">
          {comments.map((comment) => (
            <div
              key={comment.id}
              className="glass-card p-4 lg:p-5 space-y-2.5 border border-border/70 hover:border-border transition-all"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-full bg-primary/70 flex items-center justify-center text-xs font-bold text-white">
                    {comment.isAnonymous ? "A" : (comment.author[0] || "S")}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-text-primary">
                        {comment.author}
                      </span>
                      {comment.authorRole && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-bg-card text-accent font-medium border border-border">
                          {comment.authorRole}
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-text-muted">
                      {comment.createdAt}
                    </div>
                  </div>
                </div>
              </div>

              <p className="text-sm text-text-secondary pl-9 leading-relaxed">
                {comment.content}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
