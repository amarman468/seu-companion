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
  Lock,
  RotateCcw,
  Bookmark,
} from "lucide-react";
import { SEU_DEPARTMENTS, FORUM_TAGS } from "@/lib/constants";
import { useUiConfig, usePageOverride } from "@/components/studio/StudioContext";
import {
  StudioPageHeader,
  StudioToolbar,
  StudioEmptyState,
} from "@/components/studio/StudioUI";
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
  const ui = useUiConfig();
  const page = usePageOverride("/dashboard/forum");

  const allowAnonymous = ui.modules.forum.allowAnonymous || page.isAdmin;
  const effectiveMaxLength = page.isAdmin
    ? Math.max(ui.modules.forum.maxPostLength, 10000)
    : ui.modules.forum.maxPostLength;

  const [posts, setPosts] = useState<ForumPost[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const deferredSearch = useDeferredValue(searchQuery);
  const [selectedDept, setSelectedDept] = useState<string>("all");
  const [selectedTag, setSelectedTag] = useState<string>("all");
  const [savedOnly, setSavedOnly] = useState(false);
  const [savedIds, setSavedIds] = useState<Set<string>>(() => new Set());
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
    const storageTimer = window.setTimeout(() => {
      if (cancelled) return;
      try {
        const parsed = JSON.parse(localStorage.getItem("seu_saved_posts") || "[]");
        const saved = Array.isArray(parsed)
          ? parsed.filter((x): x is string => typeof x === "string")
          : [];
        setSavedIds(new Set(saved));
      } catch {
        // ignore storage errors
      }
    }, 0);
    fetchPosts(() => cancelled);
    return () => {
      cancelled = true;
      window.clearTimeout(storageTimer);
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
      if (savedOnly && !savedIds.has(post.id)) return false;
      const matchesSearch =
        q === "" ||
        post.title.toLowerCase().includes(q) ||
        post.content.toLowerCase().includes(q);
      const matchesDept = selectedDept === "all" || post.department === selectedDept;
      const matchesTag = selectedTag === "all" || post.tags.includes(selectedTag);
      return matchesSearch && matchesDept && matchesTag;
    });
  }, [posts, deferredSearch, selectedDept, selectedTag, savedOnly, savedIds]);

  const hasActiveFilters =
    searchQuery.trim() !== "" || selectedDept !== "all" || selectedTag !== "all" || savedOnly;

  const handleVote = async (id: string, type: "up" | "down") => {
    if (page.isReadOnlyForUser || votingIdsRef.current.has(id)) return;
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

  const handleOpenNewPost = () => {
    if (page.isReadOnlyForUser) return;
    setFormError("");
    if (!allowAnonymous) {
      setNewPost((prev) => ({ ...prev, isAnonymous: false }));
    }
    setShowNewPost(true);
  };

  const handleSubmitPost = async () => {
    if (isSubmitting || page.isReadOnlyForUser) return;
    const trimmedTitle = newPost.title.trim();
    const trimmedContent = newPost.content.trim();
    if (!trimmedTitle || !trimmedContent) {
      setFormError("Please enter both a title and content for your post.");
      return;
    }
    if (trimmedContent.length > effectiveMaxLength) {
      setFormError(
        `Post content cannot exceed ${effectiveMaxLength.toLocaleString()} characters.`
      );
      return;
    }
    setFormError("");
    setIsSubmitting(true);
    try {
      const res = await createPost({
        title: newPost.title,
        content: newPost.content,
        tags: newPost.tags,
        isAnonymous: allowAnonymous ? newPost.isAnonymous : false,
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

  const contentLength = newPost.content.length;
  const isOverLimit = contentLength > effectiveMaxLength;

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <StudioPageHeader
        routePath="/dashboard/forum"
        icon={<MessageSquare className="w-5 h-5" />}
        iconAccent="from-blue-400 to-indigo-500"
        title="Student Forum"
        subtitle="Department discussions, advising Q&A, and peer help across SEU"
        extraNotice={ui.modules.forum.welcomeNotice}
        statusPill={
          !isLoading ? (
            <span className="studio-pill font-mono tabular-nums">
              {posts.length} {posts.length === 1 ? "thread" : "threads"}
            </span>
          ) : null
        }
        actions={
          <button
            type="button"
            disabled={page.isReadOnlyForUser}
            onClick={handleOpenNewPost}
            title={page.isReadOnlyForUser ? "Forum is currently read-only" : "Create a new thread"}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs sm:text-sm font-semibold hover:brightness-105 transition-colors disabled:opacity-45 disabled:cursor-not-allowed shadow-sm"
          >
            {page.isReadOnlyForUser ? (
              <Lock className="w-4 h-4" />
            ) : (
              <Plus className="w-4 h-4" />
            )}
            New Post
          </button>
        }
      />

      {pageError && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-danger/10 border border-danger/25 text-danger text-sm"
        >
          {pageError}
        </div>
      )}

      <div className="space-y-3">
        <StudioToolbar>
          <div className="relative flex-1 min-w-0">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search discussions, courses, or topics..."
              className="studio-input w-full pl-10 pr-4 py-2.5 text-base sm:text-sm"
            />
          </div>
          <div className="grid grid-cols-2 sm:flex gap-2">
            <select
              aria-label="Filter by department"
              value={selectedDept}
              onChange={(e) => setSelectedDept(e.target.value)}
              className="studio-input w-full min-w-0 sm:w-auto px-3 py-2.5 text-base sm:text-sm"
            >
              <option value="all">All Depts</option>
              {SEU_DEPARTMENTS.map((dept) => (
                <option key={dept.code} value={dept.code}>
                  {dept.code}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by tag"
              value={selectedTag}
              onChange={(e) => setSelectedTag(e.target.value)}
              className="studio-input w-full min-w-0 sm:w-auto px-3 py-2.5 text-base sm:text-sm"
            >
              <option value="all">All Tags</option>
              {FORUM_TAGS.map((tag) => (
                <option key={tag} value={tag}>
                  #{tag}
                </option>
              ))}
            </select>
          </div>
        </StudioToolbar>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedTag("all")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
              selectedTag === "all"
                ? "bg-accent/15 text-accent border-accent/40"
                : "bg-bg-card border-border/80 text-text-secondary hover:text-text-primary hover:border-border-hover"
            }`}
          >
            <span>All</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums ${
                selectedTag === "all"
                  ? "bg-accent/20 text-accent"
                  : "bg-bg-sidebar/80 text-text-muted"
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
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                  active
                    ? "bg-accent/15 text-accent border-accent/40 font-semibold"
                    : "bg-bg-card border-border/80 text-text-muted hover:text-text-primary hover:border-border-hover"
                }`}
              >
                <span>#{tag}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums ${
                    active ? "bg-accent/20 text-accent" : "bg-bg-sidebar/80 text-text-muted"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setSavedOnly((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
              savedOnly
                ? "bg-accent/15 text-accent border-accent/40"
                : "bg-bg-card border-border/80 text-text-secondary hover:text-text-primary hover:border-border-hover"
            }`}
          >
            <Bookmark className="w-3 h-3" />
            <span>Saved</span>
            {savedIds.size > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums ${
                  savedOnly ? "bg-accent/20 text-accent" : "bg-bg-sidebar/80 text-text-muted"
                }`}
              >
                {posts.filter((p) => savedIds.has(p.id)).length}
              </span>
            )}
          </button>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setSelectedDept("all");
                setSelectedTag("all");
                setSavedOnly(false);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-medium text-text-muted hover:text-text-primary transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          )}
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-3.5 animate-pulse" aria-busy="true" aria-label="Loading posts">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="studio-card p-4 sm:p-5 space-y-3">
              <div className="h-5 w-3/4 rounded-lg bg-bg-card-hover" />
              <div className="space-y-2">
                <div className="h-3.5 w-full rounded bg-bg-card-hover/70" />
                <div className="h-3.5 w-5/6 rounded bg-bg-card-hover/60" />
              </div>
              <div className="flex gap-2 pt-1">
                <div className="h-5 w-14 rounded-full bg-bg-card-hover" />
                <div className="h-5 w-16 rounded-full bg-bg-card-hover/70" />
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-border/80">
                <div className="h-7 w-32 rounded-xl bg-bg-card-hover/80" />
                <div className="h-4 w-32 rounded bg-bg-card-hover/70" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-3.5">
          {filteredPosts.map((post, i) => {
            const netScore = post.upvotes - post.downvotes;
            return (
              <motion.article
                key={post.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.16, delay: Math.min(i * 0.025, 0.18) }}
                className="studio-card studio-card-interactive p-4 sm:p-5"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 mb-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-blue-500/12 border border-blue-500/25 text-blue-700 dark:text-sky-300 text-[11px] font-semibold">
                        {post.department}
                      </span>
                      {post.tags.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => setSelectedTag(tag)}
                          className="px-2.5 py-0.5 rounded-full bg-bg-sidebar/70 border border-border/80 hover:border-border-hover text-text-muted hover:text-text-primary text-[11px] font-medium transition-colors"
                        >
                          #{tag}
                        </button>
                      ))}
                    </div>

                    <Link
                      href={`/dashboard/forum/${post.id}`}
                      className="block text-base font-bold text-text-primary line-clamp-2 break-words hover:text-accent transition-colors leading-snug"
                    >
                      {post.title}
                    </Link>
                    <p className="text-sm text-text-secondary mt-1.5 line-clamp-2 break-words leading-relaxed">
                      {post.content}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 mt-4 pt-3.5 border-t border-border/80">
                  <div className="flex items-center gap-2.5 sm:gap-3">
                    <div className="inline-flex items-center gap-0.5 p-0.5 rounded-xl bg-bg-sidebar/70 border border-border/80">
                      <button
                        type="button"
                        disabled={page.isReadOnlyForUser}
                        onClick={() => handleVote(post.id, "up")}
                        aria-label="Upvote post"
                        className={`p-1.5 min-w-[32px] min-h-[32px] inline-flex items-center justify-center rounded-lg transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                          post.userVoted === "up"
                            ? "bg-success/20 text-success"
                            : "text-text-muted hover:bg-success/12 hover:text-success"
                        }`}
                      >
                        <ThumbsUp className="w-3.5 h-3.5" />
                      </button>
                      <span
                        className={`text-xs font-bold font-mono tabular-nums min-w-[24px] text-center ${
                          post.userVoted === "up"
                            ? "text-success"
                            : post.userVoted === "down"
                              ? "text-danger"
                              : "text-text-primary"
                        }`}
                      >
                        {netScore}
                      </span>
                      <button
                        type="button"
                        disabled={page.isReadOnlyForUser}
                        onClick={() => handleVote(post.id, "down")}
                        aria-label="Downvote post"
                        className={`p-1.5 min-w-[32px] min-h-[32px] inline-flex items-center justify-center rounded-lg transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                          post.userVoted === "down"
                            ? "bg-danger/20 text-danger"
                            : "text-text-muted hover:bg-danger/12 hover:text-danger"
                        }`}
                      >
                        <ThumbsDown className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <Link
                      href={`/dashboard/forum/${post.id}`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-bg-sidebar/50 border border-border/70 text-text-secondary hover:text-accent hover:border-accent/35 transition-colors text-xs font-medium"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span className="font-mono tabular-nums">{post.commentCount}</span>
                    </Link>

                    <span
                      className="inline-flex items-center gap-1.5 text-text-muted text-xs py-1"
                      title="Views"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span className="font-mono tabular-nums">{post.views ?? 0}</span>
                    </span>
                  </div>

                  <div className="flex items-center gap-2 text-xs text-text-muted min-w-0">
                    <span className="inline-flex items-center gap-1 truncate max-w-[140px] sm:max-w-[200px] font-medium text-text-secondary">
                      {post.isAnonymous && (
                        <EyeOff className="w-3 h-3 text-text-muted flex-shrink-0" />
                      )}
                      <span className="truncate">
                        {post.isAnonymous ? "Anonymous" : post.author}
                      </span>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 flex-shrink-0 font-mono tabular-nums text-[11px]">
                      <Clock className="w-3 h-3" />
                      {post.createdAt}
                    </span>
                  </div>
                </div>
              </motion.article>
            );
          })}

          {filteredPosts.length === 0 && (
            <StudioEmptyState
              icon={<MessageSquare className="w-6 h-6" />}
              iconAccent="from-blue-400 to-indigo-500"
              title="No discussions found"
              description={
                hasActiveFilters
                  ? "No threads match your current search or filters. Try clearing filters to browse all campus discussions."
                  : "Start the conversation by asking a question, sharing advising tips, or opening a department discussion."
              }
              action={
                hasActiveFilters ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setSelectedDept("all");
                      setSelectedTag("all");
                      setSavedOnly(false);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-primary transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset Filters
                  </button>
                ) : !page.isReadOnlyForUser ? (
                  <button
                    type="button"
                    onClick={handleOpenNewPost}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-semibold hover:brightness-105 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Create First Post
                  </button>
                ) : null
              }
            />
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
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm modal-safe"
            onClick={() => setShowNewPost(false)}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Create New Post"
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={(e) => e.stopPropagation()}
              className="modal-surface w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden"
            >
              <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-border/80 bg-bg-sidebar/40 flex-shrink-0">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-text-primary">
                    Create New Thread
                  </h2>
                  <p className="text-[11px] text-text-muted mt-0.5">
                    Max length:{" "}
                    <span className="font-mono tabular-nums">
                      {effectiveMaxLength.toLocaleString()}
                    </span>{" "}
                    characters
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowNewPost(false)}
                  aria-label="Close new post modal"
                  className="p-2 -mr-1 rounded-xl hover:bg-bg-card-hover text-text-muted hover:text-text-primary transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6">
                {formError && (
                  <div
                    role="alert"
                    className="mb-4 p-3 rounded-xl bg-danger/10 border border-danger/25 text-danger text-xs font-medium"
                  >
                    {formError}
                  </div>
                )}

                <div className="space-y-4">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-semibold text-text-secondary">
                        Title <span className="text-danger">*</span>
                      </label>
                      <span className="text-[11px] font-mono tabular-nums text-text-muted">
                        {newPost.title.length} / 150
                      </span>
                    </div>
                    <input
                      type="text"
                      maxLength={150}
                      value={newPost.title}
                      onChange={(e) => setNewPost({ ...newPost, title: e.target.value })}
                      placeholder="What's on your mind?"
                      className="studio-input w-full min-w-0 px-3.5 py-2.5 text-base sm:text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                      Department
                    </label>
                    <select
                      value={newPost.departmentCode}
                      onChange={(e) => setNewPost({ ...newPost, departmentCode: e.target.value })}
                      className="studio-input w-full min-w-0 max-w-full px-3.5 py-2.5 text-base sm:text-sm"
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
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-semibold text-text-secondary">
                        Content <span className="text-danger">*</span>
                      </label>
                      <span
                        className={`text-[11px] font-mono tabular-nums ${
                          isOverLimit
                            ? "text-danger font-semibold"
                            : contentLength >= 10
                              ? "text-success"
                              : "text-text-muted"
                        }`}
                      >
                        {contentLength.toLocaleString()} / {effectiveMaxLength.toLocaleString()}
                      </span>
                    </div>
                    <textarea
                      maxLength={effectiveMaxLength}
                      value={newPost.content}
                      onChange={(e) => setNewPost({ ...newPost, content: e.target.value })}
                      placeholder="Describe your question, idea, or discussion topic (min. 10 characters)..."
                      rows={5}
                      className="studio-input w-full px-3.5 py-2.5 text-base sm:text-sm resize-none leading-relaxed"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-semibold text-text-secondary">
                        Tags (up to 3)
                      </label>
                      <span className="text-[11px] font-mono tabular-nums text-text-muted">
                        {newPost.tags.length} / 3 selected
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {FORUM_TAGS.map((tag) => {
                        const selected = newPost.tags.includes(tag);
                        return (
                          <button
                            type="button"
                            key={tag}
                            onClick={() => toggleTag(tag)}
                            className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                              selected
                                ? "bg-accent/15 text-accent border-accent/40 font-semibold"
                                : "bg-bg-input border-border/80 text-text-muted hover:text-text-primary hover:border-border-hover"
                            }`}
                          >
                            #{tag}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {allowAnonymous ? (
                    <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-bg-sidebar/50 border border-border/80">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {newPost.isAnonymous ? (
                          <EyeOff className="w-4 h-4 text-accent flex-shrink-0" />
                        ) : (
                          <Eye className="w-4 h-4 text-text-muted flex-shrink-0" />
                        )}
                        <div className="min-w-0">
                          <span className="text-sm font-medium text-text-primary block">
                            Post Anonymously
                          </span>
                          {!ui.modules.forum.allowAnonymous && page.isAdmin && (
                            <span className="text-[11px] text-amber-600 dark:text-amber-300">
                              Disabled for students (Admin bypass)
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={newPost.isAnonymous}
                        aria-label="Post anonymously"
                        onClick={() =>
                          setNewPost({ ...newPost, isAnonymous: !newPost.isAnonymous })
                        }
                        className={`w-11 h-6 flex-shrink-0 rounded-full border border-border/80 transition-colors relative ${
                          newPost.isAnonymous ? "bg-accent" : "bg-bg-input"
                        }`}
                      >
                        <div
                          className={`absolute top-px w-5 h-5 rounded-full bg-white shadow-sm transition-transform duration-150 ${
                            newPost.isAnonymous ? "translate-x-5" : "translate-x-0.5"
                          }`}
                        />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2.5 p-3 rounded-xl bg-bg-sidebar/50 border border-border/80 text-xs text-text-muted">
                      <Eye className="w-4 h-4 flex-shrink-0 text-text-muted" />
                      <span>
                        Anonymous posting is disabled by Campus Admin — your student name will appear on this thread.
                      </span>
                    </div>
                  )}

                  <div className="flex gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowNewPost(false)}
                      className="flex-1 px-4 py-2.5 rounded-xl bg-bg-card border border-border hover:border-border-hover text-sm font-semibold text-text-secondary hover:text-text-primary transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={isSubmitting || isOverLimit || page.isReadOnlyForUser}
                      onClick={handleSubmitPost}
                      className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-sm font-semibold hover:brightness-105 transition-colors disabled:opacity-50"
                    >
                      <Send className="w-4 h-4" />
                      {isSubmitting ? "Posting..." : "Publish Thread"}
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
