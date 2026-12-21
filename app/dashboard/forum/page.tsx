"use client";

import { useState, useEffect, useCallback, useDeferredValue, useMemo, useRef } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { acquireBodyScrollLock } from "@/lib/scroll-lock";
import {
  MessageSquare,
  ThumbsUp,
  ThumbsDown,
  MessageCircle,
  Plus,
  Search,
  Eye,
  EyeOff,
  Clock,
  X,
  Send,
} from "lucide-react";
import { SEU_DEPARTMENTS, FORUM_TAGS } from "@/lib/constants";
import { getPosts, createPost, upvotePost, downvotePost } from "./actions";

interface ForumPost {
  id: string;
  title: string;
  content: string;
  author: string;
  department: string;
  tags: string[];
  upvotes: number;
  downvotes: number;
  userVoted?: "up" | "down" | null;
  commentCount: number;
  views?: number;
  isAnonymous: boolean;
  createdAt: string;
}

function computeOptimisticVote(
  post: ForumPost,
  target: "up" | "down"
): Pick<ForumPost, "upvotes" | "downvotes" | "userVoted"> {
  const cur = post.userVoted ?? null;
  if (cur === target) {
    return {
      userVoted: null,
      upvotes: target === "up" ? Math.max(0, post.upvotes - 1) : post.upvotes,
      downvotes: target === "down" ? Math.max(0, post.downvotes - 1) : post.downvotes,
    };
  }
  return {
    userVoted: target,
    upvotes:
      target === "up"
        ? post.upvotes + 1
        : cur === "up"
          ? Math.max(0, post.upvotes - 1)
          : post.upvotes,
    downvotes:
      target === "down"
        ? post.downvotes + 1
        : cur === "down"
          ? Math.max(0, post.downvotes - 1)
          : post.downvotes,
  };
}

export default function ForumPage() {
  const [posts, setPosts] = useState<ForumPost[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const deferredSearch = useDeferredValue(searchQuery);
  const [selectedDept, setSelectedDept] = useState<string>("all");
  const [selectedTag, setSelectedTag] = useState<string>("all");
  const [showNewPost, setShowNewPost] = useState(false);
  const [pageError, setPageError] = useState("");
  const [formError, setFormError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [newPost, setNewPost] = useState({
    title: "",
    content: "",
    departmentCode: "all",
    tags: [] as string[],
    isAnonymous: false,
  });

  const fetchPosts = useCallback((isCancelled?: () => boolean) => {
    getPosts()
      .then((res) => {
        if (isCancelled?.()) return;
        if (res.data) {
          setPosts(res.data);
          setPageError("");
        } else if (res.error) {
          setPageError(res.error);
        }
      })
      .catch(() => {
        if (!isCancelled?.()) {
          setPageError("Failed to load community discussions. Please refresh.");
        }
      })
      .finally(() => {
        if (!isCancelled?.()) setIsLoading(false);
      });
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchPosts(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [fetchPosts]);

  const votingIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!showNewPost) return;
    const releaseLock = acquireBodyScrollLock();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowNewPost(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      releaseLock();
    };
  }, [showNewPost]);

  const tagCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const post of posts) {
      if (selectedDept !== "all" && post.department !== selectedDept) continue;
      for (const tag of post.tags) {
        counts[tag] = (counts[tag] || 0) + 1;
      }
    }
    return counts;
  }, [posts, selectedDept]);

  const deptMatchedCount = useMemo(
    () =>
      selectedDept === "all"
        ? posts.length
        : posts.filter((p) => p.department === selectedDept).length,
    [posts, selectedDept]
  );

  const filteredPosts = useMemo(() => {
    const q = deferredSearch.toLowerCase().trim();
    return posts.filter((post) => {
      const matchesSearch =
        q === "" ||
        post.title.toLowerCase().includes(q) ||
        post.content.toLowerCase().includes(q);
      const matchesDept = selectedDept === "all" || post.department === selectedDept;
      const matchesTag = selectedTag === "all" || post.tags.includes(selectedTag);
      return matchesSearch && matchesDept && matchesTag;
    });
  }, [posts, deferredSearch, selectedDept, selectedTag]);

  const handleVote = async (id: string, type: "up" | "down") => {
    if (votingIdsRef.current.has(id)) return;
    votingIdsRef.current.add(id);
    setPageError("");
    setPosts((prev) =>
      prev.map((p) => (p.id === id ? { ...p, ...computeOptimisticVote(p, type) } : p))
    );
    try {
      const res = type === "up" ? await upvotePost(id) : await downvotePost(id);
      if ("success" in res && res.success) {
        setPosts((prev) =>
          prev.map((p) =>
            p.id === id
              ? {
                  ...p,
                  upvotes: res.upvotes,
                  downvotes: res.downvotes,
                  userVoted: res.userVote,
                }
              : p
          )
        );
      } else {
        if ("error" in res && res.error) setPageError(res.error);
        fetchPosts();
      }
    } catch {
      setPageError("Network error while voting. Please try again.");
      fetchPosts();
    } finally {
      votingIdsRef.current.delete(id);
    }
  };

  const toggleTag = (tag: string) => {
    setNewPost((prev) => ({
      ...prev,
      tags: prev.tags.includes(tag)
        ? prev.tags.filter((t) => t !== tag)
        : prev.tags.length < 3
          ? [...prev.tags, tag]
          : prev.tags,
    }));
  };

  const handleSubmitPost = async () => {
    if (isSubmitting) return;
    if (!newPost.title.trim() || !newPost.content.trim()) {
      setFormError("Please enter both a title and content for your post.");
      return;
    }
    setFormError("");
    setIsSubmitting(true);
    try {
      const res = await createPost({
        title: newPost.title,
        content: newPost.content,
        tags: newPost.tags,
        isAnonymous: newPost.isAnonymous,
        departmentCode: newPost.departmentCode,
      });

      if (res.success) {
        setNewPost({
          title: "",
          content: "",
          departmentCode: "all",
          tags: [],
          isAnonymous: false,
        });
        setShowNewPost(false);
        fetchPosts();
      } else {
        setFormError(res.error || "Failed to create post");
      }
    } catch {
      setFormError("Network error while publishing post. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Community Forum</h1>
          <p className="text-text-secondary text-sm mt-1">
            Discuss, share, and help fellow SEU students
          </p>
        </div>
        <button
          onClick={() => {
            setFormError("");
            setShowNewPost(true);
          }}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-sm font-semibold hover:shadow-lg hover:shadow-amber-500/25 transition-all hover:-translate-y-0.5 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          New Post
        </button>
      </div>

      {pageError && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-danger/10 border border-danger/20 text-danger text-sm"
        >
          {pageError}
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-3">
        <div className="relative flex-1 min-w-0">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search posts..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-primary-light transition-all"
          />
        </div>
        <div className="grid grid-cols-2 sm:flex gap-2.5 sm:gap-3">
          <select
            value={selectedDept}
            onChange={(e) => setSelectedDept(e.target.value)}
            className="w-full min-w-0 sm:w-auto px-3 sm:px-4 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary focus:outline-none focus:border-primary-light transition-all"
          >
            <option value="all">All Depts</option>
            {SEU_DEPARTMENTS.map((dept) => (
              <option key={dept.code} value={dept.code}>
                {dept.code}
              </option>
            ))}
          </select>
          <select
            value={selectedTag}
            onChange={(e) => setSelectedTag(e.target.value)}
            className="w-full min-w-0 sm:w-auto px-3 sm:px-4 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary focus:outline-none focus:border-primary-light transition-all"
          >
            <option value="all">All Tags</option>
            {FORUM_TAGS.map((tag) => (
              <option key={tag} value={tag}>
                #{tag}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSelectedTag("all")}
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border transition-all ${
            selectedTag === "all"
              ? "bg-primary text-white border-primary"
              : "bg-bg-card border-border text-text-secondary hover:text-text-primary"
          }`}
        >
          <span>All</span>
          <span
            className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
              selectedTag === "all" ? "bg-white/20 text-white" : "bg-bg-dark/60 text-text-muted"
            }`}
          >
            {deptMatchedCount}
          </span>
        </button>
        {FORUM_TAGS.map((tag) => {
          const count = tagCounts[tag] || 0;
          const active = selectedTag === tag;
          return (
            <button
              key={tag}
              type="button"
              onClick={() => setSelectedTag(active ? "all" : tag)}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border transition-all ${
                active
                  ? "bg-accent/20 text-accent border-accent/40"
                  : "bg-bg-card border-border text-text-muted hover:text-text-primary"
              }`}
            >
              <span>#{tag}</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                  active ? "bg-accent/25 text-accent" : "bg-bg-dark/60 text-text-muted"
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {isLoading ? (
        <div className="space-y-4 animate-pulse" aria-busy="true" aria-label="Loading posts">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="glass-card p-4 sm:p-5 space-y-3">
              <div className="h-5 w-3/4 rounded-lg bg-bg-card-hover" />
              <div className="space-y-2">
                <div className="h-3.5 w-full rounded bg-bg-card-hover/70" />
                <div className="h-3.5 w-5/6 rounded bg-bg-card-hover/60" />
              </div>
              <div className="flex gap-2 pt-1">
                <div className="h-5 w-14 rounded-lg bg-bg-card-hover" />
                <div className="h-5 w-16 rounded-lg bg-bg-card-hover/70" />
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-border">
                <div className="h-6 w-28 rounded bg-bg-card-hover/80" />
                <div className="h-4 w-32 rounded bg-bg-card-hover/70" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredPosts.map((post, i) => (
            <motion.div
              key={post.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(i * 0.03, 0.24) }}
              className="glass-card p-4 sm:p-5"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/dashboard/forum/${post.id}`}
                    className="font-semibold text-text-primary line-clamp-2 break-words hover:text-accent transition-colors"
                  >
                    {post.title}
                  </Link>
                  <p className="text-sm text-text-secondary mt-1.5 line-clamp-2 break-words">
                    {post.content}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 mt-3">
                <span className="px-2.5 py-0.5 rounded-lg bg-primary/15 text-primary-light dark:text-sky-300 text-xs font-medium">
                  {post.department}
                </span>
                {post.tags.map((tag) => (
                  <span
                    key={tag}
                    className="px-2.5 py-0.5 rounded-lg bg-bg-card border border-border text-text-muted text-xs"
                  >
                    #{tag}
                  </span>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 mt-4 pt-3 border-t border-border">
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleVote(post.id, "up")}
                      aria-label="Upvote post"
                      className={`p-2 min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded-lg transition-all ${
                        post.userVoted === "up"
                          ? "bg-success/20 text-success"
                          : "hover:bg-success/15 text-text-muted hover:text-success"
                      }`}
                    >
                      <ThumbsUp className="w-4 h-4" />
                    </button>
                    <span className="text-sm font-medium text-text-secondary min-w-[20px] text-center">
                      {post.upvotes - post.downvotes}
                    </span>
                    <button
                      onClick={() => handleVote(post.id, "down")}
                      aria-label="Downvote post"
                      className={`p-2 min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded-lg transition-all ${
                        post.userVoted === "down"
                          ? "bg-danger/20 text-danger"
                          : "hover:bg-danger/15 text-text-muted hover:text-danger"
                      }`}
                    >
                      <ThumbsDown className="w-4 h-4" />
                    </button>
                  </div>

                  <Link
                    href={`/dashboard/forum/${post.id}`}
                    className="flex items-center gap-1.5 text-text-muted hover:text-accent transition-colors py-1"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span className="text-sm">{post.commentCount}</span>
                  </Link>

                  <span
                    className="flex items-center gap-1.5 text-text-muted py-1"
                    title="Views"
                  >
                    <Eye className="w-4 h-4" />
                    <span className="text-sm tabular-nums">{post.views ?? 0}</span>
                  </span>
                </div>

                <div className="flex items-center gap-2 text-xs text-text-muted min-w-0">
                  <span className="truncate max-w-[120px] sm:max-w-[180px]">
                    {post.isAnonymous ? "Anonymous" : post.author}
                  </span>
                  <span>•</span>
                  <span className="flex items-center gap-1 flex-shrink-0">
                    <Clock className="w-3 h-3" />
                    {post.createdAt}
                  </span>
                </div>
              </div>
            </motion.div>
          ))}

          {filteredPosts.length === 0 && (
            <div className="glass-card p-8 text-center">
              <MessageSquare className="w-10 h-10 text-text-muted mx-auto mb-2" />
              <p className="text-text-secondary text-sm">No posts found</p>
              <p className="text-text-muted text-xs mt-1">
                Try adjusting your filters or create a new post
              </p>
            </div>
          )}
        </div>
      )}

      <AnimatePresence>
      {showNewPost && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 modal-safe"
          onClick={() => setShowNewPost(false)}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Create New Post"
            initial={{ scale: 0.96, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.96, opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-card w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 sm:px-6 pt-4 sm:pt-6 pb-3 border-b border-border/60 flex-shrink-0">
              <h2 className="text-lg font-bold">Create New Post</h2>
              <button
                onClick={() => setShowNewPost(false)}
                aria-label="Close new post modal"
                className="p-2 -mr-1 rounded-lg hover:bg-bg-card-hover text-text-muted"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6">
            {formError && (
              <div className="mb-4 p-3 rounded-xl bg-danger/10 border border-danger/20 text-danger text-xs">
                {formError}
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-text-secondary mb-1.5">
                  Title *
                </label>
                <input
                  type="text"
                  maxLength={150}
                  value={newPost.title}
                  onChange={(e) => setNewPost({ ...newPost, title: e.target.value })}
                  placeholder="What's on your mind?"
                  className="w-full min-w-0 px-4 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-primary-light transition-all"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-text-secondary mb-1.5">
                  Department
                </label>
                <select
                  value={newPost.departmentCode}
                  onChange={(e) => setNewPost({ ...newPost, departmentCode: e.target.value })}
                  className="w-full min-w-0 max-w-full px-4 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary focus:outline-none focus:border-primary-light transition-all"
                >
                  <option value="all">General (All Departments)</option>
                  {SEU_DEPARTMENTS.map((dept) => (
                    <option key={dept.code} value={dept.code}>
                      {dept.code} — {dept.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-text-secondary mb-1.5">
                  Content *
                </label>
                <textarea
                  maxLength={5000}
                  value={newPost.content}
                  onChange={(e) => setNewPost({ ...newPost, content: e.target.value })}
                  placeholder="Describe your question, idea, or discussion topic..."
                  rows={4}
                  className="w-full px-4 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-primary-light transition-all resize-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-text-secondary mb-1.5">
                  Tags (up to 3)
                </label>
                <div className="flex flex-wrap gap-2">
                  {FORUM_TAGS.map((tag) => (
                    <button
                      type="button"
                      key={tag}
                      onClick={() => toggleTag(tag)}
                      className={`px-3 py-1 rounded-lg text-xs font-medium transition-all ${
                        newPost.tags.includes(tag)
                          ? "bg-accent/20 text-accent border border-accent/30"
                          : "bg-bg-card border border-border text-text-muted hover:text-text-secondary"
                      }`}
                    >
                      #{tag}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-bg-card border border-border">
                <div className="flex items-center gap-2">
                  {newPost.isAnonymous ? (
                    <EyeOff className="w-4 h-4 text-accent" />
                  ) : (
                    <Eye className="w-4 h-4 text-text-muted" />
                  )}
                  <span className="text-sm font-medium">Post Anonymously</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={newPost.isAnonymous}
                  aria-label="Post anonymously"
                  onClick={() =>
                    setNewPost({ ...newPost, isAnonymous: !newPost.isAnonymous })
                  }
                  className={`w-10 h-6 flex-shrink-0 rounded-full border border-border transition-colors relative ${
                    newPost.isAnonymous ? "bg-accent" : "bg-slate-300 dark:bg-bg-dark"
                  }`}
                >
                  <div
                    className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${
                      newPost.isAnonymous ? "left-4.5" : "left-0.5"
                    }`}
                  />
                </button>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewPost(false)}
                  className="flex-1 px-4 py-2.5 rounded-xl border border-border text-sm text-text-secondary hover:bg-bg-card-hover transition-all"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleSubmitPost}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-sm font-semibold hover:shadow-lg hover:shadow-amber-500/25 transition-all disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  {isSubmitting ? "Posting..." : "Post"}
                </button>
              </div>
            </div>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </div>
  );
}
