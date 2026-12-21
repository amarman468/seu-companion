"use client";

import { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Plus,
  X,
  Clock,
  MapPin,
  User,
  Bell,
  BellOff,
  Trash2,
  Volume2,
  Check,
} from "lucide-react";
import { DAYS_OF_WEEK, CLASS_COLORS } from "@/lib/constants";
import {
  playAlarmSound,
  registerServiceWorker,
  requestNotificationPermission,
  triggerAlarmDemo,
  evaluateDueClassAlarms,
} from "@/lib/alarm";
import { getDhakaNow } from "@/lib/timezone";
import { acquireBodyScrollLock } from "@/lib/scroll-lock";
import {
  getClasses,
  addClass,
  updateClass,
  toggleClassAlarm,
  deleteClass,
  getCourses,
  getFacultyList,
} from "./actions";

function formatClock12h(hhmm: string): string {
  const [hStr, mStr] = (hhmm || "").split(":");
  const h = Number(hStr);
  const m = Number(mStr ?? "0");
  if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm;
  const h24 = ((h % 24) + 24) % 24;
  const period = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${period}`;
}

interface ClassItem {
  id: string;
  courseName: string;
  courseCode: string;
  teacher: string;
  room: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  color: string;
  alarmEnabled: boolean;
  alarmMinutesBefore: number;
}

function timeToTotalMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 8 * 60;
  return h * 60 + m;
}

function getSlotPosition(time: string, startHour: number): number {
  return Math.max(0, timeToTotalMinutes(time) - startHour * 60);
}

function getSlotHeight(start: string, end: string): number {
  return Math.max(28, timeToTotalMinutes(end) - timeToTotalMinutes(start));
}

function notifyClassesUpdated() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("seu:classes-updated"));
  }
}

export default function RoutinePage() {
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [courses, setCourses] = useState<{ code: string; title: string }[]>([]);
  const [faculty, setFaculty] = useState<{ id: string; name: string }[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [editingClass, setEditingClass] = useState<ClassItem | null>(null);
  const [selectedDay, setSelectedDay] = useState<number>(0);
  const [notifPermission, setNotifPermission] = useState<string>("default");
  const [alarmTested, setAlarmTested] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  const [modalError, setModalError] = useState("");
  const [pageError, setPageError] = useState("");

  useEffect(() => {
    if (!showModal) return;
    const releaseLock = acquireBodyScrollLock();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowModal(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      releaseLock();
    };
  }, [showModal]);

  useEffect(() => {
    registerServiceWorker();
    const today = getDhakaNow().dayOfWeek;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSelectedDay(today);
    if (typeof window !== "undefined" && "Notification" in window) {
      setNotifPermission(Notification.permission);
    }

    let cancelled = false;
    Promise.all([getClasses(), getCourses(), getFacultyList()])
      .then(([clsRes, crsRes, facRes]) => {
        if (cancelled) return;
        if (clsRes.error) {
          setPageError(clsRes.error);
        } else if (clsRes.data) {
          setClasses(
            clsRes.data.map((c) => ({
              ...c,
              courseCode: c.courseCode || "",
              teacher: c.teacher || "",
              room: c.room || "",
            }))
          );
        }
        if (crsRes.data) setCourses(crsRes.data);
        if (facRes.data) setFaculty(facRes.data);
      })
      .catch(() => {
        if (!cancelled) setPageError("Failed to load your class routine. Please refresh.");
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Re-evaluate alarms immediately when user modifies classes on this page (DashboardLayout handles periodic 30s checks)
  useEffect(() => {
    if (classes.length > 0) {
      evaluateDueClassAlarms(classes);
    }
  }, [classes]);

  const [form, setForm] = useState<Omit<ClassItem, "id">>({
    courseName: "",
    courseCode: "",
    teacher: "",
    room: "",
    dayOfWeek: 0,
    startTime: "09:00",
    endTime: "10:30",
    color: CLASS_COLORS[0],
    alarmEnabled: true,
    alarmMinutesBefore: 15,
  });

  const openAddModal = () => {
    setEditingClass(null);
    setModalError("");
    setForm({
      courseName: "",
      courseCode: "",
      teacher: "",
      room: "",
      dayOfWeek: selectedDay,
      startTime: "09:00",
      endTime: "10:30",
      color: CLASS_COLORS[Math.floor(Math.random() * CLASS_COLORS.length)],
      alarmEnabled: true,
      alarmMinutesBefore: 15,
    });
    setShowModal(true);
  };

  const openEditModal = (cls: ClassItem) => {
    setEditingClass(cls);
    setModalError("");
    setForm({
      courseName: cls.courseName,
      courseCode: cls.courseCode || "",
      teacher: cls.teacher || "",
      room: cls.room || "",
      dayOfWeek: cls.dayOfWeek,
      startTime: cls.startTime,
      endTime: cls.endTime,
      color: cls.color,
      alarmEnabled: cls.alarmEnabled,
      alarmMinutesBefore: cls.alarmMinutesBefore,
    });
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!form.courseCode.trim() || !form.courseName.trim()) {
      setModalError("Both Course Code and Course Name are required.");
      return;
    }
    if (form.endTime <= form.startTime) {
      setModalError("End time must be later than start time.");
      return;
    }

    setModalError("");
    setIsSaving(true);

    try {
      if (editingClass) {
        const res = await updateClass(editingClass.id, form);
        if (res.success && res.data) {
          const d = res.data;
          setClasses((prev) =>
            prev.map((c) =>
              c.id === editingClass.id
                ? {
                    ...d,
                    courseCode: d.courseCode || "",
                    teacher: d.teacher || "",
                    room: d.room || "",
                  }
                : c
            )
          );
          setShowModal(false);
          notifyClassesUpdated();
        } else {
          setModalError(res.error || "Failed to update class");
        }
      } else {
        const res = await addClass(form);
        if (res.success && res.data) {
          const d = res.data;
          setClasses((prev) => [
            ...prev,
            {
              ...d,
              courseCode: d.courseCode || "",
              teacher: d.teacher || "",
              room: d.room || "",
            },
          ]);
          setShowModal(false);
          notifyClassesUpdated();
        } else {
          setModalError(res.error || "Failed to add class");
        }
      }
    } catch {
      setModalError("Network error while saving class. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string): Promise<boolean> => {
    if (busyIds.has(id)) return false;
    setPageError("");
    setBusyIds((prev) => new Set(prev).add(id));
    try {
      const res = await deleteClass(id);
      if (res.success) {
        setClasses((prev) => prev.filter((c) => c.id !== id));
        notifyClassesUpdated();
        return true;
      }
      setPageError(res.error || "Failed to delete class");
      return false;
    } catch {
      setPageError("Network error while deleting class.");
      return false;
    } finally {
      setBusyIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const toggleAlarm = async (id: string) => {
    if (busyIds.has(id)) return;
    const target = classes.find((c) => c.id === id);
    if (!target) return;
    const willEnable = !target.alarmEnabled;
    if (willEnable) {
      void playAlarmSound();
    }
    setBusyIds((prev) => new Set(prev).add(id));
    setClasses((prev) =>
      prev.map((c) => (c.id === id ? { ...c, alarmEnabled: willEnable } : c))
    );
    try {
      const res = await toggleClassAlarm(id, willEnable);
      if (res.success) {
        notifyClassesUpdated();
      } else {
        setClasses((prev) =>
          prev.map((c) => (c.id === id ? { ...c, alarmEnabled: !willEnable } : c))
        );
        setPageError(res.error || "Failed to update alarm setting");
      }
    } catch {
      setClasses((prev) =>
        prev.map((c) => (c.id === id ? { ...c, alarmEnabled: !willEnable } : c))
      );
      setPageError("Network error while updating alarm setting");
    } finally {
      setBusyIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const handleTestAlarm = () => {
    triggerAlarmDemo("Data Structures (CSE 203)", "Room 401");
    setAlarmTested(true);
    window.setTimeout(() => setAlarmTested(false), 2500);
  };

  const handleEnableNotifications = async () => {
    setPageError("");
    const status = await requestNotificationPermission();
    setNotifPermission(status);
    if (status === "granted") {
      triggerAlarmDemo("Notification Active!", "SEU Companion will notify you before class");
    } else if (status === "denied") {
      setPageError("Browser notifications are blocked. Enable notifications for this site in your browser settings.");
    }
  };

  const workingDays = [0, 1, 2, 3, 4, 5, 6];

  const { gridStartHour, timeSlots, gridHeightPx } = useMemo(() => {
    const dayItems = classes.filter((c) => c.dayOfWeek === selectedDay);
    const minStart = dayItems.reduce(
      (min, item) => Math.min(min, Math.floor(timeToTotalMinutes(item.startTime) / 60)),
      8
    );
    const maxEnd = dayItems.reduce(
      (max, item) => Math.max(max, Math.ceil(timeToTotalMinutes(item.endTime) / 60)),
      20
    );
    const startH = Math.max(0, Math.min(8, minStart));
    const endH = Math.min(24, Math.max(20, maxEnd));
    const slots = Array.from(
      { length: endH - startH + 1 },
      (_, idx) => `${String(startH + idx).padStart(2, "0")}:00`
    );
    return {
      gridStartHour: startH,
      timeSlots: slots,
      gridHeightPx: Math.max(750, (endH - startH) * 60 + 30),
    };
  }, [classes, selectedDay]);

  // Connected-cluster side-by-side column positioning so overlapping classes never draw on top of each other
  const positionedDayClasses = useMemo(() => {
    const dayItems = classes
      .filter((c) => c.dayOfWeek === selectedDay)
      .sort((a, b) => a.startTime.localeCompare(b.startTime) || a.endTime.localeCompare(b.endTime));

    const results: Array<{ cls: ClassItem; col: number; totalCols: number }> = [];
    let cluster: ClassItem[] = [];
    let clusterMaxEnd = "";

    const flushCluster = () => {
      if (cluster.length === 0) return;
      const columns: ClassItem[][] = [];
      const placed: Array<{ cls: ClassItem; col: number }> = [];

      for (const item of cluster) {
        let placedCol = -1;
        for (let colIdx = 0; colIdx < columns.length; colIdx++) {
          const lastInCol = columns[colIdx][columns[colIdx].length - 1];
          if (lastInCol.endTime <= item.startTime) {
            columns[colIdx].push(item);
            placedCol = colIdx;
            break;
          }
        }
        if (placedCol === -1) {
          columns.push([item]);
          placedCol = columns.length - 1;
        }
        placed.push({ cls: item, col: placedCol });
      }

      const totalCols = Math.max(1, columns.length);
      for (const entry of placed) {
        results.push({ cls: entry.cls, col: entry.col, totalCols });
      }
      cluster = [];
      clusterMaxEnd = "";
    };

    for (const item of dayItems) {
      if (cluster.length === 0) {
        cluster.push(item);
        clusterMaxEnd = item.endTime;
      } else if (item.startTime < clusterMaxEnd) {
        cluster.push(item);
        if (item.endTime > clusterMaxEnd) clusterMaxEnd = item.endTime;
      } else {
        flushCluster();
        cluster.push(item);
        clusterMaxEnd = item.endTime;
      }
    }
    flushCluster();

    return results;
  }, [classes, selectedDay]);

  const maxOverlapCols = Math.max(1, ...positionedDayClasses.map((p) => p.totalCols));

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Class Routine</h1>
          <p className="text-text-secondary text-sm mt-1">
            Manage your weekly class schedule with smart audio alarms and browser alerts
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleTestAlarm}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-bg-card border border-border text-text-secondary hover:text-text-primary hover:border-accent/40 transition-all"
            title="Test alarm chime"
          >
            {alarmTested ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span className="text-emerald-600 dark:text-emerald-400">Chime Ringing!</span>
              </>
            ) : (
              <>
                <Volume2 className="w-3.5 h-3.5 text-accent" />
                <span>Test Alarm Chime</span>
              </>
            )}
          </button>

          <button
            onClick={handleEnableNotifications}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border transition-all ${
              notifPermission === "granted"
                ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                : "bg-bg-card border-border text-text-secondary hover:text-text-primary"
            }`}
          >
            <Bell className="w-3.5 h-3.5 text-accent" />
            <span>
              {notifPermission === "granted" ? "Alarms Active" : "Enable Browser Alerts"}
            </span>
          </button>

          <button
            onClick={openAddModal}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-primary-light to-primary text-white text-xs sm:text-sm font-semibold hover:shadow-lg hover:shadow-primary/25 transition-all hover:-translate-y-0.5"
          >
            <Plus className="w-4 h-4" />
            Add Class
          </button>
        </div>
      </div>

      {pageError && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-danger/10 border border-danger/20 text-danger text-xs font-medium"
        >
          {pageError}
        </div>
      )}

      {/* Day Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-2 -mx-3.5 px-3.5 sm:mx-0 sm:px-0 hide-scrollbar">
        {workingDays.map((day) => {
          const dayClasses = classes.filter((c) => c.dayOfWeek === day);
          return (
            <button
              key={day}
              onClick={() => setSelectedDay(day)}
              className={`flex-shrink-0 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs sm:text-sm font-medium transition-all ${
                selectedDay === day
                  ? "bg-primary/20 text-accent border border-primary/30"
                  : "glass text-text-secondary hover:text-text-primary"
              }`}
            >
              {DAYS_OF_WEEK[day].slice(0, 3)}
              {dayClasses.length > 0 && (
                <span className="ml-1.5 text-xs opacity-70">({dayClasses.length})</span>
              )}
            </button>
          );
        })}
      </div>

      {/* Schedule Grid */}
      <div className="glass-card p-3 sm:p-6 overflow-x-auto">
        <div
          className="relative"
          style={{
            minWidth: maxOverlapCols > 1 ? `${56 + maxOverlapCols * 150}px` : "100%",
            minHeight: `${gridHeightPx}px`,
          }}
        >
          {timeSlots.map((time) => {
            const hourNum = Number(time.split(":")[0]);
            const h24 = ((hourNum % 24) + 24) % 24;
            const axisLabel =
              h24 === 0 ? "12 AM" : h24 < 12 ? `${h24} AM` : h24 === 12 ? "12 PM" : `${h24 - 12} PM`;
            return (
              <div
                key={time}
                className="absolute left-0 w-12 sm:w-14 text-[10px] sm:text-xs text-text-muted flex items-center tabular-nums"
                style={{ top: `${getSlotPosition(time, gridStartHour)}px` }}
              >
                {axisLabel}
              </div>
            );
          })}

          {timeSlots.map((time) => (
            <div
              key={`line-${time}`}
              className="absolute left-13 sm:left-16 right-0 border-t border-border/50"
              style={{ top: `${getSlotPosition(time, gridStartHour)}px` }}
            />
          ))}

          <div className="absolute left-13 sm:left-16 right-0 top-0">
            <AnimatePresence>
              {positionedDayClasses.map(({ cls, col, totalCols }) => {
                const widthPct = 100 / totalCols;
                const leftPct = col * widthPct;
                return (
                  <motion.div
                    key={cls.id}
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    className="absolute rounded-xl p-1.5 sm:p-3 cursor-pointer group overflow-hidden"
                    style={{
                      top: `${getSlotPosition(cls.startTime, gridStartHour)}px`,
                      height: `${getSlotHeight(cls.startTime, cls.endTime)}px`,
                      left: `${leftPct}%`,
                      width: `calc(${widthPct}% - 4px)`,
                      backgroundColor: `${cls.color}20`,
                      borderLeft: `3px solid ${cls.color}`,
                    }}
                    onClick={() => openEditModal(cls)}
                  >
                    <div className="flex items-start justify-between gap-1.5 h-full">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-xs sm:text-sm truncate text-text-primary">
                          {cls.courseName}
                        </p>
                        <p className="text-[11px] sm:text-xs text-text-secondary mt-0.5 truncate">
                          {cls.courseCode}
                          <span className="ml-1.5 font-mono text-[10px] sm:text-[11px] text-text-muted tabular-nums">
                            · {formatClock12h(cls.startTime)} – {formatClock12h(cls.endTime)}
                          </span>
                        </p>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-1 text-[11px] sm:text-xs text-text-muted">
                          {cls.room && (
                            <span className="flex items-center gap-1">
                              <MapPin className="w-3 h-3 flex-shrink-0" />
                              <span className="truncate">{cls.room}</span>
                            </span>
                          )}
                          {cls.teacher && (
                            <span className="flex items-center gap-1 min-w-0">
                              <User className="w-3 h-3 flex-shrink-0" />
                              <span className="truncate">{cls.teacher}</span>
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-0.5 sm:gap-1 opacity-100 [@media(hover:hover)_and_(pointer:fine)]:opacity-0 [@media(hover:hover)_and_(pointer:fine)]:group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex-shrink-0">
                        <button
                          type="button"
                          disabled={busyIds.has(cls.id)}
                          onClick={(e) => {
                            e.stopPropagation();
                            void toggleAlarm(cls.id);
                          }}
                          aria-label={cls.alarmEnabled ? "Disable alarm" : "Enable alarm"}
                          className="p-1.5 rounded-lg hover:bg-bg-card-hover transition disabled:opacity-40"
                          title={cls.alarmEnabled ? "Disable alarm" : "Enable alarm"}
                        >
                          {cls.alarmEnabled ? (
                            <Bell className="w-3.5 h-3.5 text-accent" />
                          ) : (
                            <BellOff className="w-3.5 h-3.5 text-text-muted" />
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={busyIds.has(cls.id)}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (
                              typeof window !== "undefined" &&
                              !window.confirm(`Remove "${cls.courseName}" from your class routine?`)
                            ) {
                              return;
                            }
                            void handleDelete(cls.id);
                          }}
                          aria-label={`Delete ${cls.courseName}`}
                          className="hidden sm:inline-flex p-1.5 rounded-lg hover:bg-danger/20 transition disabled:opacity-40"
                          title="Delete class"
                        >
                          <Trash2 className="w-3.5 h-3.5 text-danger" />
                        </button>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>

          {isLoading ? (
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="text-center space-y-2 animate-pulse" aria-busy="true">
                <Clock className="w-10 h-10 text-text-muted mx-auto opacity-60" />
                <p className="text-text-muted text-sm">Loading your class routine...</p>
              </div>
            </div>
          ) : positionedDayClasses.length === 0 ? (
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="text-center">
                <Clock className="w-10 h-10 text-text-muted mx-auto mb-2" />
                <p className="text-text-secondary text-sm">
                  No classes on {DAYS_OF_WEEK[selectedDay]}
                </p>
                <button
                  onClick={openAddModal}
                  className="mt-2 text-accent text-sm hover:underline"
                >
                  + Add a class
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Add/Edit Modal */}
      <AnimatePresence>
        {showModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 modal-safe"
            onClick={() => setShowModal(false)}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={editingClass ? "Edit Class" : "Add New Class"}
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="modal-surface p-4 sm:p-6 w-full max-w-md max-h-[90dvh] overflow-y-auto"
            >
              <div className="flex items-center justify-between mb-5">
                <h2 className="text-lg font-bold">
                  {editingClass ? "Edit Class" : "Add New Class"}
                </h2>
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  aria-label="Close class modal"
                  className="p-1.5 rounded-lg hover:bg-bg-card-hover text-text-muted"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {modalError && (
                <div role="alert" className="mb-4 p-3 rounded-xl bg-danger/10 border border-danger/20 text-danger text-xs">
                  {modalError}
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSave();
                }}
                className="space-y-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="col-span-1 sm:col-span-2 min-w-0">
                    <label className="block text-sm font-medium text-text-secondary mb-1.5">
                      Select Course (Auto-fills Code &amp; Name)
                    </label>
                    <select
                      className="w-full px-4 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary focus:outline-none focus:border-primary-light transition-all"
                      onChange={(e) => {
                        const code = e.target.value;
                        const c = courses.find((x) => x.code === code);
                        if (c) {
                          setForm({ ...form, courseCode: c.code, courseName: c.title });
                        }
                      }}
                      value={form.courseCode}
                    >
                      <option value="">-- Choose from Curriculum --</option>
                      {courses.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.code} - {c.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-text-secondary mb-1.5">
                      Course Code *
                    </label>
                    <input
                      type="text"
                      value={form.courseCode}
                      onChange={(e) => setForm({ ...form, courseCode: e.target.value })}
                      maxLength={20}
                      placeholder="CSE 203"
                      className="w-full px-4 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-primary-light transition-all"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-text-secondary mb-1.5">
                      Course Name *
                    </label>
                    <input
                      type="text"
                      value={form.courseName}
                      onChange={(e) => setForm({ ...form, courseName: e.target.value })}
                      maxLength={100}
                      placeholder="e.g. Data Structures"
                      className="w-full px-4 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-primary-light transition-all"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-text-secondary mb-1.5">
                      Teacher
                    </label>
                    <input
                      type="text"
                      value={form.teacher}
                      onChange={(e) => setForm({ ...form, teacher: e.target.value })}
                      maxLength={100}
                      placeholder="Dr. Rahman"
                      list="faculty-list"
                      className="w-full px-4 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-primary-light transition-all"
                    />
                    <datalist id="faculty-list">
                      {faculty.map((f) => (
                        <option key={f.id} value={f.name} />
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-text-secondary mb-1.5">
                      Room
                    </label>
                    <input
                      type="text"
                      value={form.room}
                      onChange={(e) => setForm({ ...form, room: e.target.value })}
                      maxLength={50}
                      placeholder="Room 401"
                      className="w-full px-4 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-primary-light transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-text-secondary mb-1.5">
                    Day
                  </label>
                  <select
                    value={form.dayOfWeek}
                    onChange={(e) => setForm({ ...form, dayOfWeek: Number(e.target.value) })}
                    className="w-full px-4 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary focus:outline-none focus:border-primary-light transition-all"
                  >
                    {workingDays.map((day) => (
                      <option key={day} value={day}>
                        {DAYS_OF_WEEK[day]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-3">
                  <div className="min-w-0">
                    <label className="block text-sm font-medium text-text-secondary mb-1.5">
                      Start Time
                    </label>
                    <input
                      type="time"
                      value={form.startTime}
                      onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                      className="w-full min-w-0 px-3 sm:px-4 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary focus:outline-none focus:border-primary-light transition-all"
                    />
                  </div>
                  <div className="min-w-0">
                    <label className="block text-sm font-medium text-text-secondary mb-1.5">
                      End Time
                    </label>
                    <input
                      type="time"
                      value={form.endTime}
                      onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                      className="w-full min-w-0 px-3 sm:px-4 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary focus:outline-none focus:border-primary-light transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-text-secondary mb-1.5">
                    Color
                  </label>
                  <div className="flex gap-2 flex-wrap">
                    {CLASS_COLORS.map((color) => (
                      <button
                        key={color}
                        type="button"
                        aria-label={`Choose color ${color}`}
                        onClick={() => setForm({ ...form, color })}
                        className={`w-8 h-8 rounded-lg transition-all ${
                          form.color === color
                            ? "ring-2 ring-text-primary ring-offset-2 ring-offset-bg-card scale-110"
                            : "hover:scale-110"
                        }`}
                        style={{ backgroundColor: color }}
                      />
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-bg-card border border-border">
                  <div className="flex items-center gap-2">
                    <Bell className="w-4 h-4 text-accent" />
                    <span className="text-sm font-medium">Alarm</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <select
                      value={form.alarmMinutesBefore}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          alarmMinutesBefore: Number(e.target.value),
                        })
                      }
                      className="px-2.5 py-1.5 rounded-lg bg-bg-dark border border-border text-xs text-text-primary focus:outline-none"
                    >
                      <option value={5}>5 min</option>
                      <option value={10}>10 min</option>
                      <option value={15}>15 min</option>
                      <option value={30}>30 min</option>
                    </select>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={form.alarmEnabled}
                      aria-label="Toggle class alarm"
                      onClick={() =>
                        setForm({
                          ...form,
                          alarmEnabled: !form.alarmEnabled,
                        })
                      }
                      className={`w-10 h-6 rounded-full border border-border transition-colors relative ${
                        form.alarmEnabled ? "bg-accent" : "bg-slate-300 dark:bg-bg-dark"
                      }`}
                    >
                      <div
                        className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${
                          form.alarmEnabled ? "left-4.5" : "left-0.5"
                        }`}
                      />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:flex gap-2.5 pt-2">
                  {editingClass && (
                    <button
                      type="button"
                      disabled={isSaving || busyIds.has(editingClass.id)}
                      onClick={async () => {
                        const deleted = await handleDelete(editingClass.id);
                        if (deleted) setShowModal(false);
                      }}
                      className="col-span-2 sm:col-span-1 order-last sm:order-first px-3.5 py-2.5 rounded-xl border border-danger/30 bg-danger/10 text-danger text-sm font-medium hover:bg-danger/20 transition-all flex items-center justify-center gap-1.5 disabled:opacity-40"
                    >
                      <Trash2 className="w-4 h-4" />
                      {busyIds.has(editingClass.id) ? "Deleting..." : "Delete"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="sm:flex-1 px-4 py-2.5 rounded-xl border border-border text-sm text-text-secondary hover:bg-bg-card-hover transition-all"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="sm:flex-1 px-4 py-2.5 rounded-xl bg-gradient-to-r from-primary-light to-primary text-white text-sm font-medium hover:shadow-lg hover:shadow-primary/25 transition-all disabled:opacity-50"
                  >
                    {isSaving ? "Saving..." : editingClass ? "Save Changes" : "Add Class"}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
