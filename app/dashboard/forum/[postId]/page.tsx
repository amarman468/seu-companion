"use client";

import { useState, use } from "react";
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

interface Comment {
  id: string;
  author: string;
  authorRole?: string;
  isAnonymous: boolean;
  content: string;
  createdAt: string;
  upvotes: number;
  userVoted?: "up" | "down";
}

const INITIAL_COMMENTS: Record<string, Comment[]> = {
  "1": [
    {
      id: "c1",
      author: "Farhan Kabir",
      authorRole: "Batch 48th",
      isAnonymous: false,
      content:
        "I took Dr. Rahman's DS course last semester. The final is 60% coding implementations (especially BST deletion and Graph BFS/DFS traversal) and 40% complexity theory. Make sure you practice tracing algorithms by hand!",
      createdAt: "1 hour ago",
      upvotes: 14,
    },
    {
      id: "c2",
      author: "Anonymous Student",
      isAnonymous: true,
      content:
        "Also focus on heap operations and priority queues. There was a 10-mark question on building a min-heap from an unsorted array.",
      createdAt: "35 mins ago",
      upvotes: 8,
    },
    {
      id: "c3",
      author: "Tahmina Akter",
      authorRole: "Teaching Assistant",
      isAnonymous: false,
      content:
        "Official consultation hours are tomorrow 2 PM - 4 PM in Faculty Room 502 if anyone has doubts on balanced trees.",
      createdAt: "10 mins ago",
      upvotes: 19,
    },
  ],
};

const POSTS_DATA: Record<
  string,
  {
    title: string;
    content: string;
    author: string;
    department: string;
    tags: string[];
    createdAt: string;
    upvotes: number;
    downvotes: number;
    isAnonymous: boolean;
  }
> = {
  "1": {
    title: "CSE 203 Data Structures — Final Exam Pattern Discussion",
    content:
      "Has anyone taken Dr. Rahman's DS final before? Is it mostly coding questions or theory-based? I want to plan my revision accordingly. Any tips, past question highlights, or high-yield topics appreciated!",
    author: "Rahim Ahmed",
    department: "CSE",
    tags: ["exam", "tips", "datastructures"],
    createdAt: "2 hours ago",
    upvotes: 24,
    downvotes: 2,
    isAnonymous: false,
  },
  "2": {
    title: "Looking for study group — Discrete Mathematics",
    content:
      "Anyone interested in forming a study group for CSE 201 Discrete Math? We can meet at the library 4th floor or coordinate over Discord. Covering proof techniques, recurrence relations, and graph coloring.",
    author: "Anonymous",
    department: "CSE",
    tags: ["help", "discussion"],
    createdAt: "4 hours ago",
    upvotes: 15,
    downvotes: 0,
    isAnonymous: true,
  },
  "3": {
    title: "Bus Route 2 (Mirpur) — Schedule Change",
    content:
      "Heads up everyone: Starting next Sunday, the morning Mirpur bus will leave 10 minutes earlier (7:10 AM instead of 7:20 AM) due to metro rail construction near Kazipara. Plan accordingly!",
    author: "Transport Notice",
    department: "All",
    tags: ["transport", "urgent"],
    createdAt: "Yesterday",
    upvotes: 42,
    downvotes: 1,
    isAnonymous: false,
  },
};

export default function PostDetailPage({
  params,
}: {
  params: Promise<{ postId: string }>;
}) {
  const resolvedParams = use(params);
  const postId = resolvedParams.postId;

  const post = POSTS_DATA[postId] || {
    title: `Discussion #${postId}`,
    content:
      "This is an active academic discussion thread created by an SEU community member.",
    author: "SEU Student",
    department: "General",
    tags: ["discussion", "seu"],
    createdAt: "Recently",
    upvotes: 12,
    downvotes: 0,
    isAnonymous: false,
  };

  const [comments, setComments] = useState<Comment[]>(
    INITIAL_COMMENTS[postId] || [
      {
        id: "c-default",
        author: "Campus Peer",
        isAnonymous: false,
        content: "Great point! Let's continue coordinating on this thread.",
        createdAt: "30 mins ago",
        upvotes: 3,
      },
    ]
  );

  const [votes, setVotes] = useState({
    upvotes: post.upvotes,
    downvotes: post.downvotes,
    userVote: null as "up" | "down" | null,
  });

  const [newComment, setNewComment] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isBookmarked, setIsBookmarked] = useState(false);

  const handleVote = (type: "up" | "down") => {
    if (votes.userVote === type) {
      setVotes({
        ...votes,
        userVote: null,
        upvotes: type === "up" ? votes.upvotes - 1 : votes.upvotes,
        downvotes: type === "down" ? votes.downvotes - 1 : votes.downvotes,
      });
    } else {
      setVotes({
        userVote: type,
        upvotes:
          type === "up"
            ? votes.upvotes + (votes.userVote === "down" ? 2 : 1)
            : votes.userVote === "up"
            ? votes.upvotes - 1
            : votes.upvotes,
        downvotes:
          type === "down"
            ? votes.downvotes + (votes.userVote === "up" ? 2 : 1)
            : votes.userVote === "down"
            ? votes.downvotes - 1
            : votes.downvotes,
      });
    }
  };

  const handleCommentVote = (commentId: string) => {
    setComments((prev) =>
      prev.map((c) =>
        c.id === commentId
          ? {
              ...c,
              upvotes: c.userVoted === "up" ? c.upvotes - 1 : c.upvotes + 1,
              userVoted: c.userVoted === "up" ? undefined : "up",
            }
          : c
      )
    );
  };

  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim()) return;

    const added: Comment = {
      id: Date.now().toString(),
      author: isAnonymous ? "Anonymous Student" : "Arman Sheikh",
      authorRole: isAnonymous ? undefined : "CSE 52nd Batch",
      isAnonymous,
      content: newComment.trim(),
      createdAt: "Just now",
      upvotes: 1,
      userVoted: "up",
    };

    setComments((prev) => [...prev, added]);
    setNewComment("");
  };

  const handleShare = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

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
              {post.isAnonymous ? "A" : post.author[0]}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-text-primary text-sm">
                  {post.isAnonymous ? "Anonymous Student" : post.author}
                </span>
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
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-primary to-accent hover:opacity-95 text-white font-semibold text-sm flex items-center gap-2 shadow-lg transition-all"
            >
              <Send className="w-4 h-4" />
              Post Reply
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
                    {comment.isAnonymous ? "A" : comment.author[0]}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-text-primary">
                        {comment.author}
                      </span>
                      {comment.authorRole && (
                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-bg-card text-accent font-medium border border-border">
                          {comment.authorRole}
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-text-muted">
                      {comment.createdAt}
                    </div>
                  </div>
                </div>

                {/* Comment Upvote */}
                <button
                  onClick={() => handleCommentVote(comment.id)}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-all ${
                    comment.userVoted === "up"
                      ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300"
                      : "bg-bg-card border-border text-text-muted hover:text-text-primary"
                  }`}
                >
                  <ThumbsUp className="w-3.5 h-3.5" />
                  <span>{comment.upvotes}</span>
                </button>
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
