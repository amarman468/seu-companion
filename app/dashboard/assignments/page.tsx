"use client";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {  Plus, Calendar, CheckCircle2, Circle, Clock, Trash2, X } from "lucide-react";
import { getAssignments, createAssignment, updateAssignmentStatus, deleteAssignment } from "./actions";
import { acquireBodyScrollLock } from "@/lib/scroll-lock";

interface Assignment {
  id: string; title: string; course: string; dueDate: string; status: "TODO" | "IN_PROGRESS" | "DONE";
}

const statusConfig = {
  TODO: { label: "To Do", color: "#94a3b8", icon: Circle },
  IN_PROGRESS: { label: "In Progress", color: "#f59e0b", icon: Clock },
  DONE: { label: "Done", color: "#22c55e", icon: CheckCircle2 },
};

export default function AssignmentsPage() {
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newTask, setNewTask] = useState({ title: "", course: "", dueDateStr: "" });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [busyIds, setBusyIds] = useState<Set<string>>(() => new Set());
  const [errorMsg, setErrorMsg] = useState("");
  const [modalError, setModalError] = useState("");

  useEffect(() => {
    if (!showAddModal) return;
    const releaseLock = acquireBodyScrollLock();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowAddModal(false);
        setModalError("");
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      releaseLock();
    };
  }, [showAddModal]);

  const fetchAssignments = async () => {
    try {
      const res = await getAssignments();
      if (res.data) {
        setAssignments(res.data as Assignment[]);
        setErrorMsg("");
      } else if (res.error) {
        setErrorMsg(res.error);
      }
    } catch {
      setErrorMsg("Failed to load assignments. Please refresh.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    getAssignments()
      .then((res) => {
        if (cancelled) return;
        if (res.data) {
          setAssignments(res.data as Assignment[]);
          setErrorMsg("");
        } else if (res.error) {
          setErrorMsg(res.error);
        }
      })
      .catch(() => {
        if (!cancelled) setErrorMsg("Failed to load assignments. Please refresh.");
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const cycleStatus = async (id: string, currentStatus: "TODO" | "IN_PROGRESS" | "DONE") => {
    if (busyIds.has(id)) return;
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
    if (busyIds.has(id)) return;
    setBusyIds((prev) => new Set(prev).add(id));
    try {
      const res = await deleteAssignment(id);
      if (res.success) {
        window.dispatchEvent(new Event("seu:assignments-updated"));
        void fetchAssignments();
      } else setErrorMsg(res.error || "Failed to delete assignment");
    } catch {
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

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Assignments</h1>
          <p className="text-text-secondary text-sm mt-1">Track your deadlines</p>
        </div>
        <button
          onClick={() => {
            setModalError("");
            setShowAddModal(true);
          }}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-primary-light to-primary text-white text-sm font-medium hover:shadow-lg hover:shadow-primary/25 transition-all hover:-translate-y-0.5"
        >
          <Plus className="w-4 h-4" />Add Task
        </button>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-danger/10 border border-danger/20 text-danger text-sm"
        >
          {errorMsg}
        </div>
      )}

      {isLoading ? (
        <div
          className="grid grid-cols-1 md:grid-cols-3 gap-3 xl:gap-4 animate-pulse"
          aria-busy="true"
          aria-label="Loading assignments"
        >
          {columns.map((col) => (
            <div key={col} className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="h-4 w-24 rounded bg-bg-card-hover" />
                <div className="h-4 w-6 rounded bg-bg-card-hover/70" />
              </div>
              {Array.from({ length: 2 }).map((_, idx) => (
                <div key={idx} className="glass-card p-3.5 xl:p-4 space-y-2.5">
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
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 xl:gap-4">
        {columns.map((col) => {
          const config = statusConfig[col];
          const items = assignments.filter((a) => a.status === col);
          return (
            <div key={col} className="min-w-0">
              <div className="flex items-center gap-2 mb-3">
                <config.icon className="w-4 h-4 flex-shrink-0" style={{ color: config.color }} />
                <span className="text-sm font-semibold">{config.label}</span>
                <span className="text-xs text-text-muted ml-auto">{items.length}</span>
              </div>
              <div className="space-y-3">
                {items.map((item, i) => (
                  <motion.div
                    key={item.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`${item.title} — click to move to next status`}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(i * 0.03, 0.24) }}
                    className={`glass-card p-3.5 xl:p-4 cursor-pointer relative group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                      busyIds.has(item.id) ? "opacity-60 pointer-events-none" : ""
                    }`}
                    onClick={() => void cycleStatus(item.id, item.status)}
                    onKeyDown={(e) => {
                      if (e.target !== e.currentTarget) return;
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        void cycleStatus(item.id, item.status);
                      }
                    }}
                  >
                    <h3 className="font-medium text-sm mb-1.5 pr-8 [overflow-wrap:anywhere]">{item.title}</h3>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-text-muted">
                      {item.course && (
                        <span className="px-2 py-0.5 rounded-md bg-primary/15 text-primary-light dark:text-sky-300 font-medium max-w-full truncate">{item.course}</span>
                      )}
                      <span className="flex items-center gap-1"><Calendar className="w-3 h-3 flex-shrink-0" />{item.dueDate}</span>
                    </div>
                    <button
                      type="button"
                      disabled={busyIds.has(item.id)}
                      onClick={(e) => void handleDelete(e, item.id)}
                      aria-label={`Delete ${item.title}`}
                      className="absolute top-2 right-2 p-2 rounded-lg hover:bg-danger/10 text-text-muted hover:text-danger opacity-100 [@media(hover:hover)_and_(pointer:fine)]:opacity-0 [@media(hover:hover)_and_(pointer:fine)]:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity disabled:opacity-40"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </motion.div>
                ))}
                {items.length === 0 && (
                  <div className="glass-card p-4 text-center text-xs text-text-muted border-dashed border">No tasks</div>
                )}
              </div>
            </div>
          );
        })}
      </div>
      )}

      {/* Add Task Modal */}
      <AnimatePresence>
        {showAddModal && (
          <div
            onClick={() => {
              setShowAddModal(false);
              setModalError("");
            }}
            className="fixed inset-0 z-[60] flex items-center justify-center modal-safe bg-bg-dark/80 backdrop-blur-sm"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="New Assignment"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              onClick={(e) => e.stopPropagation()}
              className="modal-surface w-full max-w-md max-h-[90dvh] overflow-y-auto p-4 sm:p-6"
            >
              <div className="flex items-center justify-between mb-4 sm:mb-5">
                <h2 className="text-lg sm:text-xl font-bold">New Assignment</h2>
                <button
                  type="button"
                  onClick={() => {
                    setShowAddModal(false);
                    setModalError("");
                  }}
                  aria-label="Close modal"
                  className="p-2 hover:bg-bg-card-hover rounded-xl transition-all"
                >
                  <X className="w-5 h-5 text-text-muted" />
                </button>
              </div>
              {modalError && (
                <div
                  role="alert"
                  className="mb-4 p-3 rounded-xl bg-danger/10 border border-danger/20 text-danger text-xs"
                >
                  {modalError}
                </div>
              )}
              <form onSubmit={handleCreate} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1.5">Title</label>
                  <input type="text" maxLength={150} value={newTask.title} onChange={(e) => setNewTask({ ...newTask, title: e.target.value })} className="w-full min-w-0 max-w-full px-4 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary focus:outline-none focus:border-primary-light transition-all" placeholder="e.g. Lab Report 1" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="min-w-0">
                    <label className="block text-xs font-medium text-text-secondary mb-1.5">Course Code</label>
                    <input type="text" maxLength={30} value={newTask.course} onChange={(e) => setNewTask({ ...newTask, course: e.target.value })} className="w-full min-w-0 max-w-full px-4 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary focus:outline-none focus:border-primary-light transition-all" placeholder="e.g. CSE 101" />
                  </div>
                  <div className="min-w-0">
                    <label className="block text-xs font-medium text-text-secondary mb-1.5">Due Date</label>
                    <input type="date" value={newTask.dueDateStr} onChange={(e) => setNewTask({ ...newTask, dueDateStr: e.target.value })} className="w-full min-w-0 max-w-full px-4 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary focus:outline-none focus:border-primary-light transition-all" />
                  </div>
                </div>
                <button type="submit" disabled={isSubmitting} className="w-full mt-2 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-primary-light to-primary text-white text-sm font-semibold hover:shadow-lg hover:shadow-primary/25 transition-all disabled:opacity-50">
                  {isSubmitting ? "Saving..." : "Add Assignment"}
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
