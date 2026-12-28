"use client";
import { useState, useEffect, useMemo, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Plus,
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  Trash2,
  X,
  ClipboardList,
  Search,
  AlertCircle,
} from "lucide-react";
import { getAssignments, createAssignment, updateAssignmentStatus, deleteAssignment } from "./actions";
import { acquireBodyScrollLock } from "@/lib/scroll-lock";
import { usePageOverride } from "@/components/studio/StudioContext";
import {
  StudioEmptyState,
  StudioPageHeader,
  StudioStatCard,
  StudioToolbar,
} from "@/components/studio/StudioUI";

interface Assignment {
  id: string;
  title: string;
  course: string;
  dueDate: string;
  status: "TODO" | "IN_PROGRESS" | "DONE";
}

const statusConfig = {
  TODO: { label: "To Do", color: "#94a3b8", icon: Circle, nextLabel: "In Progress" },
  IN_PROGRESS: { label: "In Progress", color: "#f59e0b", icon: Clock, nextLabel: "Done" },
  DONE: { label: "Done", color: "#22c55e", icon: CheckCircle2, nextLabel: "To Do" },
};

export default function AssignmentsPage() {
  const { isReadOnlyForUser: isReadOnly } = usePageOverride("/dashboard/assignments");
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newTask, setNewTask] = useState({ title: "", course: "", dueDateStr: "" });
  const [searchQuery, setSearchQuery] = useState("");
  const [courseFilter, setCourseFilter] = useState<string>("ALL");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [busyIds, setBusyIds] = useState<Set<string>>(() => new Set());
  const [errorMsg, setErrorMsg] = useState("");
  const [modalError, setModalError] = useState("");
  const fetchSeqRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    if (!showAddModal) return;
    const releaseLock = acquireBodyScrollLock();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSubmitting) {
        setShowAddModal(false);
        setModalError("");
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      releaseLock();
    };
  }, [showAddModal, isSubmitting]);

  const fetchAssignments = async () => {
    const seq = ++fetchSeqRef.current;
    try {
      const res = await getAssignments();
      if (!mountedRef.current || seq !== fetchSeqRef.current) return;
      if (res.data) {
        setAssignments(res.data as Assignment[]);
        setErrorMsg("");
      } else if (res.error) {
        setErrorMsg(res.error);
      }
    } catch {
      if (mountedRef.current && seq === fetchSeqRef.current) {
        setErrorMsg("Failed to load assignments. Please refresh.");
      }
    } finally {
      if (mountedRef.current && seq === fetchSeqRef.current) {
        setIsLoading(false);
      }
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    const seq = ++fetchSeqRef.current;
    getAssignments()
      .then((res) => {
        if (!mountedRef.current || seq !== fetchSeqRef.current) return;
        if (res.data) {
          setAssignments(res.data as Assignment[]);
          setErrorMsg("");
        } else if (res.error) {
          setErrorMsg(res.error);
        }
      })
      .catch(() => {
        if (mountedRef.current && seq === fetchSeqRef.current) {
          setErrorMsg("Failed to load assignments. Please refresh.");
        }
      })
      .finally(() => {
        if (mountedRef.current && seq === fetchSeqRef.current) {
          setIsLoading(false);
        }
      });
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const cycleStatus = async (id: string, currentStatus: "TODO" | "IN_PROGRESS" | "DONE") => {
    if (isReadOnly || busyIds.has(id)) return;
    const next = currentStatus === "TODO" ? "IN_PROGRESS" : currentStatus === "IN_PROGRESS" ? "DONE" : "TODO";
    setBusyIds((prev) => new Set(prev).add(id));
    setAssignments((prev) => prev.map((a) => (a.id === id ? { ...a, status: next } : a)));
    try {
      const res = await updateAssignmentStatus(id, next);
      if (res.success) {
        window.dispatchEvent(new Event("seu:assignments-updated"));
      } else {
        setErrorMsg(res.error || "Failed to update task status");
        void fetchAssignments();
      }
    } catch {
      setErrorMsg("Network error while updating task status");
      void fetchAssignments();
    } finally {
      setBusyIds((prev) => {
        const nextSet = new Set(prev);
        nextSet.delete(id);
        return nextSet;
      });
    }
  };

  const handleCreate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isReadOnly) return;
    if (!newTask.title.trim() || !newTask.dueDateStr) {
      setModalError("Please enter a title and due date.");
      return;
    }
    setModalError("");
    setIsSubmitting(true);
    try {
      const res = await createAssignment(newTask);
      if (res.success) {
        setShowAddModal(false);
        setModalError("");
        setNewTask({ title: "", course: "", dueDateStr: "" });
        window.dispatchEvent(new Event("seu:assignments-updated"));
        void fetchAssignments();
      } else {
        setModalError(res.error || "Failed to create assignment");
      }
    } catch {
      setModalError("Network error while creating assignment");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (isReadOnly || busyIds.has(id)) return;
    let removedItem: Assignment | undefined;
    let removedIndex = -1;
    setAssignments((prev) => {
      removedIndex = prev.findIndex((a) => a.id === id);
      removedItem = removedIndex >= 0 ? prev[removedIndex] : undefined;
      return prev.filter((a) => a.id !== id);
    });
    setBusyIds((prev) => new Set(prev).add(id));

    const restoreDeletedCard = () => {
      if (!removedItem) return;
      const itemToRestore = removedItem;
      setAssignments((prev) => {
        if (prev.some((a) => a.id === itemToRestore.id)) return prev;
        const next = [...prev];
        const insertIdx =
          removedIndex >= 0 && removedIndex <= next.length ? removedIndex : next.length;
        next.splice(insertIdx, 0, itemToRestore);
        return next;
      });
    };

    try {
      const res = await deleteAssignment(id);
      if (res.success) {
        window.dispatchEvent(new Event("seu:assignments-updated"));
        void fetchAssignments();
      } else {
        restoreDeletedCard();
        setErrorMsg(res.error || "Failed to delete assignment");
      }
    } catch {
      restoreDeletedCard();
      setErrorMsg("Network error while deleting assignment");
    } finally {
      setBusyIds((prev) => {
        const nextSet = new Set(prev);
        nextSet.delete(id);
        return nextSet;
      });
    }
  };

  const columns: ("TODO" | "IN_PROGRESS" | "DONE")[] = ["TODO", "IN_PROGRESS", "DONE"];

  const uniqueCourses = useMemo(
    () =>
      Array.from(
        new Set(assignments.map((a) => a.course.trim()).filter(Boolean))
      ).sort((a, b) => a.localeCompare(b)),
    [assignments]
  );

  const activeCourseFilter =
    courseFilter === "ALL" || uniqueCourses.includes(courseFilter) ? courseFilter : "ALL";

  const filteredAssignments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return assignments.filter((a) => {
      if (activeCourseFilter !== "ALL" && a.course.trim() !== activeCourseFilter) {
        return false;
      }
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        a.course.toLowerCase().includes(q) ||
        a.dueDate.toLowerCase().includes(q)
      );
    });
  }, [assignments, searchQuery, activeCourseFilter]);

  const todoCount = useMemo(
    () => assignments.filter((a) => a.status === "TODO").length,
    [assignments]
  );
  const inProgressCount = useMemo(
    () => assignments.filter((a) => a.status === "IN_PROGRESS").length,
    [assignments]
  );
  const doneCount = useMemo(
    () => assignments.filter((a) => a.status === "DONE").length,
    [assignments]
  );
  const pendingCount = todoCount + inProgressCount;
  const completionPct =
    assignments.length > 0 ? Math.round((doneCount / assignments.length) * 100) : 0;

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      {/* UniChat Studio Page Header */}
      <StudioPageHeader
        routePath="/dashboard/assignments"
        icon={<ClipboardList className="w-5 h-5" />}
        iconAccent="from-violet-400 to-purple-500"
        title="Assignments"
        subtitle="Track your coursework, lab reports, and upcoming deadlines across every course"
        statusPill={
          <span className="studio-pill font-mono tabular-nums">
            {pendingCount} pending · {doneCount}/{assignments.length} done
          </span>
        }
        actions={
          <button
            type="button"
            disabled={isReadOnly}
            onClick={() => {
              if (isReadOnly) return;
              setModalError("");
              setShowAddModal(true);
            }}
            title={isReadOnly ? "Workspace is read-only" : "Create a new assignment"}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs sm:text-sm font-bold shadow-sm hover:opacity-95 transition-opacity disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <Plus className="w-4 h-4" />
            New Assignment
          </button>
        }
      />

      {/* Quick Assignment Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <StudioStatCard
          icon={<Circle className="w-5 h-5" />}
          iconClassName="bg-slate-500/12 text-slate-600 dark:text-slate-300"
          label="To Do"
          value={todoCount}
          hint="Queued tasks"
        />
        <StudioStatCard
          icon={<Clock className="w-5 h-5" />}
          iconClassName="bg-amber-500/12 text-amber-600 dark:text-amber-400"
          label="In Progress"
          value={inProgressCount}
          hint="Active coursework"
        />
        <StudioStatCard
          icon={<CheckCircle2 className="w-5 h-5" />}
          iconClassName="bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
          label="Completed"
          value={`${doneCount}/${assignments.length}`}
          hint={<span className="font-mono tabular-nums">{completionPct}% completion rate</span>}
        />
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-danger/10 border border-danger/30 text-danger text-xs sm:text-sm font-medium flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Search & Course Filter Toolbar */}
      {!isLoading && assignments.length > 0 && (
        <StudioToolbar className="justify-between">
          <div className="relative flex-1 min-w-0 sm:max-w-xs">
            <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tasks, courses, due dates..."
              className="studio-input w-full pl-8 pr-8 py-2 text-base sm:text-xs"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {uniqueCourses.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setCourseFilter("ALL")}
                className={`flex-shrink-0 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                  activeCourseFilter === "ALL"
                    ? "bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 shadow-sm"
                    : "bg-bg-sidebar/50 border border-border/80 text-text-secondary hover:text-text-primary"
                }`}
              >
                All Courses
              </button>
              {uniqueCourses.map((course) => (
                <button
                  key={course}
                  type="button"
                  onClick={() => setCourseFilter(course)}
                  className={`flex-shrink-0 px-2.5 py-1.5 rounded-xl text-xs font-mono font-semibold transition-colors ${
                    activeCourseFilter === course
                      ? "bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 shadow-sm"
                      : "bg-bg-sidebar/50 border border-border/80 text-text-secondary hover:text-text-primary"
                  }`}
                >
                  {course}
                </button>
              ))}
            </div>
          )}
        </StudioToolbar>
      )}

      {isLoading ? (
        <div
          className="grid grid-cols-1 md:grid-cols-3 gap-3.5 animate-pulse"
          aria-busy="true"
          aria-label="Loading assignments"
        >
          {columns.map((col) => (
            <div key={col} className="studio-card p-3.5 bg-bg-sidebar/40 space-y-3">
              <div className="flex items-center justify-between">
                <div className="h-4 w-24 rounded bg-bg-card-hover" />
                <div className="h-5 w-7 rounded-md bg-bg-card-hover/70" />
              </div>
              {Array.from({ length: 2 }).map((_, idx) => (
                <div key={idx} className="studio-card p-3.5 space-y-2.5">
                  <div className="h-4 w-4/5 rounded bg-bg-card-hover" />
                  <div className="flex items-center gap-2">
                    <div className="h-5 w-16 rounded-md bg-bg-card-hover/70" />
                    <div className="h-4 w-20 rounded bg-bg-card-hover/60" />
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      ) : assignments.length === 0 ? (
        <StudioEmptyState
          icon={<ClipboardList className="w-6 h-6" />}
          iconAccent="from-violet-400 to-purple-500"
          title="No assignments tracked yet"
          description="Keep lab reports, project milestones, and coursework deadlines organized in one clean Kanban board."
          action={
            !isReadOnly ? (
              <button
                type="button"
                onClick={() => {
                  setModalError("");
                  setShowAddModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs sm:text-sm font-bold shadow-sm hover:opacity-95 transition-opacity"
              >
                <Plus className="w-4 h-4" /> Add First Assignment
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 items-start">
          {columns.map((col) => {
            const config = statusConfig[col];
            const items = filteredAssignments.filter((a) => a.status === col);
            return (
              <div
                key={col}
                className="studio-card p-3 sm:p-3.5 bg-bg-sidebar/40 min-w-0 space-y-3"
              >
                <div className="flex items-center gap-2 px-1 pb-2 border-b border-border/80">
                  <config.icon
                    className="w-4 h-4 flex-shrink-0"
                    style={{ color: config.color }}
                  />
                  <span className="text-sm font-bold text-text-primary">{config.label}</span>
                  <span className="ml-auto font-mono tabular-nums text-[11px] font-semibold px-2 py-0.5 rounded-full bg-bg-card border border-border/80 text-text-muted">
                    {items.length}
                  </span>
                </div>

                <div className="space-y-2.5">
                  {items.map((item, i) => (
                    <motion.div
                      key={item.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.16, delay: Math.min(i * 0.025, 0.15) }}
                      className={`rounded-xl bg-bg-card border border-border/80 relative group transition-colors ${
                        isReadOnly ? "" : "hover:border-border-hover"
                      } ${busyIds.has(item.id) ? "opacity-60 pointer-events-none" : ""}`}
                    >
                      <button
                        type="button"
                        disabled={isReadOnly || busyIds.has(item.id)}
                        aria-label={
                          isReadOnly
                            ? item.title
                            : `${item.title} — click to move to ${config.nextLabel}`
                        }
                        onClick={() => {
                          if (!isReadOnly) void cycleStatus(item.id, item.status);
                        }}
                        className={`w-full text-left p-3.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                          isReadOnly ? "cursor-default" : "cursor-pointer"
                        }`}
                      >
                        <h3 className="font-semibold text-sm text-text-primary mb-2 pr-8 [overflow-wrap:anywhere] leading-snug">
                          {item.title}
                        </h3>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-text-muted">
                          {item.course && (
                            <span className="px-2 py-0.5 rounded-md bg-primary/15 text-primary-light dark:text-sky-300 font-mono text-[11px] font-semibold max-w-full truncate">
                              {item.course}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[11px]">
                            <Calendar className="w-3 h-3 flex-shrink-0 text-accent" />
                            {item.dueDate}
                          </span>
                        </div>
                      </button>
                      {!isReadOnly && (
                        <button
                          type="button"
                          disabled={busyIds.has(item.id)}
                          onClick={(e) => void handleDelete(e, item.id)}
                          aria-label={`Delete ${item.title}`}
                          className="absolute top-2.5 right-2.5 p-1.5 rounded-lg hover:bg-danger/10 text-text-muted hover:text-danger opacity-100 [@media(hover:hover)_and_(pointer:fine)]:opacity-0 [@media(hover:hover)_and_(pointer:fine)]:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity disabled:opacity-40"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </motion.div>
                  ))}
                  {items.length === 0 && (
                    <div className="rounded-xl p-5 text-center text-xs text-text-muted border border-dashed border-border/80 bg-bg-card/40">
                      {searchQuery || activeCourseFilter !== "ALL"
                        ? "No matching tasks"
                        : "No tasks in this column"}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Task Modal */}
      <AnimatePresence>
        {showAddModal && !isReadOnly && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => {
              if (isSubmitting) return;
              setShowAddModal(false);
              setModalError("");
            }}
            className="fixed inset-0 z-[60] flex items-center justify-center modal-safe bg-black/65 backdrop-blur-sm"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="New Assignment"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.16 }}
              onClick={(e) => e.stopPropagation()}
              className="modal-surface w-full max-w-md max-h-[90dvh] overflow-y-auto"
            >
              <div className="px-4 py-3.5 sm:px-5 border-b border-border/80 bg-bg-sidebar/40 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-text-primary">
                    New Assignment
                  </h2>
                  <p className="text-[11px] text-text-muted">
                    Add a coursework task or upcoming submission deadline
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowAddModal(false);
                    setModalError("");
                  }}
                  aria-label="Close modal"
                  className="p-2 hover:bg-bg-card-hover rounded-xl text-text-muted hover:text-text-primary transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-4 sm:p-5">
                {modalError && (
                  <div
                    role="alert"
                    className="mb-4 p-3 rounded-xl bg-danger/10 border border-danger/25 text-danger text-xs font-medium"
                  >
                    {modalError}
                  </div>
                )}
                <form onSubmit={handleCreate} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                      Title *
                    </label>
                    <input
                      type="text"
                      maxLength={150}
                      value={newTask.title}
                      onChange={(e) => setNewTask({ ...newTask, title: e.target.value })}
                      className="studio-input w-full min-w-0 max-w-full px-3.5 py-2.5 text-base sm:text-sm"
                      placeholder="e.g. Lab Report 1"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="min-w-0">
                      <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                        Course Code
                      </label>
                      <input
                        type="text"
                        maxLength={30}
                        value={newTask.course}
                        onChange={(e) => setNewTask({ ...newTask, course: e.target.value })}
                        className="studio-input w-full min-w-0 max-w-full px-3.5 py-2.5 text-base sm:text-sm font-mono"
                        placeholder="e.g. CSE 101"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                        Due Date *
                      </label>
                      <input
                        type="date"
                        value={newTask.dueDateStr}
                        onChange={(e) => setNewTask({ ...newTask, dueDateStr: e.target.value })}
                        className="studio-input w-full min-w-0 max-w-full px-3.5 py-2.5 text-base sm:text-sm font-mono tabular-nums"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2 pt-3 border-t border-border/80">
                    <button
                      type="button"
                      onClick={() => {
                        setShowAddModal(false);
                        setModalError("");
                      }}
                      className="px-4 py-2.5 rounded-xl border border-border/80 bg-bg-card text-sm font-semibold text-text-secondary hover:text-text-primary transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-sm font-bold shadow-sm hover:opacity-95 transition-opacity disabled:opacity-50"
                    >
                      {isSubmitting ? "Saving..." : "Add Assignment"}
                    </button>
                  </div>
                </form>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
