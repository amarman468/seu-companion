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
  CalendarDays,
  AlertCircle,
} from "lucide-react";
import { DAYS_OF_WEEK, CLASS_COLORS } from "@/lib/constants";
import { usePageOverride } from "@/components/studio/StudioContext";
import {
  StudioEmptyState,
  StudioPageHeader,
  StudioSection,
  StudioStatCard,
  StudioToolbar,
} from "@/components/studio/StudioUI";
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
  const { isReadOnlyForUser: isReadOnly } = usePageOverride("/dashboard/routine");
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [courses, setCourses] = useState<{ code: string; title: string }[]>([]);
  const [faculty, setFaculty] = useState<{ id: string; name: string }[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [editingClass, setEditingClass] = useState<ClassItem | null>(null);
  const [selectedDay, setSelectedDay] = useState<number>(0);
  const [todayDay, setTodayDay] = useState<number | null>(null);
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
    setTodayDay(today);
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
    if (isReadOnly) return;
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
    if (isReadOnly) return;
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
    if (isReadOnly) return;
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

  const handleDelete = async (
    id: string,
    source: "page" | "modal" = "page"
  ): Promise<boolean> => {
    if (isReadOnly || busyIds.has(id)) return false;
    const reportError = source === "modal" ? setModalError : setPageError;
    reportError("");
    setBusyIds((prev) => new Set(prev).add(id));
    try {
      const res = await deleteClass(id);
      if (res.success) {
        setClasses((prev) => prev.filter((c) => c.id !== id));
        notifyClassesUpdated();
        return true;
      }
      reportError(res.error || "Failed to delete class");
      return false;
    } catch {
      reportError("Network error while deleting class.");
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
    if (isReadOnly || busyIds.has(id)) return;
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
  const activeAlarmsCount = useMemo(
    () => classes.filter((c) => c.alarmEnabled).length,
    [classes]
  );
  const activeDaysCount = useMemo(
    () => new Set(classes.map((c) => c.dayOfWeek)).size,
    [classes]
  );
  const todayClassCount = useMemo(
    () => (todayDay === null ? 0 : classes.filter((c) => c.dayOfWeek === todayDay).length),
    [classes, todayDay]
  );

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      {/* Studio Page Header */}
      <StudioPageHeader
        routePath="/dashboard/routine"
        icon={<Clock className="w-5 h-5" />}
        iconAccent="from-indigo-400 to-blue-500"
        title="Class Routine"
        subtitle="Manage your weekly class schedule with smart audio alarms and browser alerts"
        statusPill={
          <span className="studio-pill font-mono tabular-nums">
            {classes.length} {classes.length === 1 ? "class" : "classes"} · {activeAlarmsCount}{" "}
            {activeAlarmsCount === 1 ? "alarm" : "alarms"}
          </span>
        }
        actions={
          <>
            <button
              type="button"
              onClick={handleTestAlarm}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-bg-card border border-border/80 text-text-secondary hover:text-text-primary hover:border-border-hover transition-colors"
              title="Test alarm chime"
            >
              {alarmTested ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span className="text-emerald-600 dark:text-emerald-400">Ringing!</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-3.5 h-3.5 text-accent" />
                  <span>Test Chime</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleEnableNotifications}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                notifPermission === "granted"
                  ? "bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                  : "bg-bg-card border-border/80 text-text-secondary hover:text-text-primary hover:border-border-hover"
              }`}
            >
              <Bell className="w-3.5 h-3.5 text-accent" />
              <span>
                {notifPermission === "granted" ? "Alerts Active" : "Enable Alerts"}
              </span>
            </button>

            <button
              type="button"
              disabled={isReadOnly}
              onClick={openAddModal}
              title={isReadOnly ? "Workspace is read-only" : "Add a new class slot"}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs sm:text-sm font-bold shadow-sm hover:opacity-95 transition-opacity disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Plus className="w-4 h-4" />
              Add Class
            </button>
          </>
        }
      />

      {/* Quick Academic Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <StudioStatCard
          icon={<CalendarDays className="w-5 h-5" />}
          iconClassName="bg-indigo-500/12 text-indigo-600 dark:text-indigo-400"
          label="Weekly Schedule"
          value={`${classes.length} Slots`}
          hint={
            <span className="font-mono tabular-nums">
              Across {activeDaysCount} active {activeDaysCount === 1 ? "day" : "days"}
            </span>
          }
        />
        <StudioStatCard
          icon={<Clock className="w-5 h-5" />}
          iconClassName="bg-sky-500/12 text-sky-600 dark:text-sky-400"
          label={DAYS_OF_WEEK[selectedDay]}
          value={`${positionedDayClasses.length} ${positionedDayClasses.length === 1 ? "Class" : "Classes"}`}
          hint={
            todayDay !== null ? (
              <span className="font-mono tabular-nums">
                {todayClassCount} scheduled today ({DAYS_OF_WEEK[todayDay].slice(0, 3)})
              </span>
            ) : (
              "Select a day below"
            )
          }
        />
        <StudioStatCard
          icon={<Bell className="w-5 h-5" />}
          iconClassName="bg-amber-500/12 text-amber-600 dark:text-amber-400"
          label="Smart Alarms"
          value={`${activeAlarmsCount}/${classes.length}`}
          hint={
            notifPermission === "granted"
              ? "Browser alerts armed"
              : "Click Enable Alerts for push"
          }
        />
      </div>

      {pageError && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-danger/10 border border-danger/30 text-danger text-xs font-medium flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{pageError}</span>
        </div>
      )}

      {/* Segmented Day Toolbar */}
      <StudioToolbar className="justify-between">
        <div
          role="tablist"
          aria-label="Days of the week"
          className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar w-full sm:w-auto"
        >
          {workingDays.map((day) => {
            const dayCount = classes.filter((c) => c.dayOfWeek === day).length;
            const isSelected = selectedDay === day;
            const isToday = todayDay === day;
            return (
              <button
                key={day}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setSelectedDay(day)}
                className={`flex-shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors ${
                  isSelected
                    ? "bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 shadow-sm"
                    : "bg-bg-sidebar/50 border border-border/80 text-text-secondary hover:text-text-primary hover:border-border-hover"
                }`}
              >
                {isToday && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
                      isSelected ? "bg-slate-950" : "bg-accent"
                    }`}
                    aria-hidden="true"
                  />
                )}
                <span>{DAYS_OF_WEEK[day].slice(0, 3)}</span>
                {dayCount > 0 && (
                  <span
                    className={`font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded-md ${
                      isSelected
                        ? "bg-slate-950/15 text-slate-950 font-bold"
                        : "bg-bg-card text-text-muted"
                    }`}
                  >
                    {dayCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="hidden md:flex items-center gap-2 text-[11px] text-text-muted font-mono tabular-nums flex-shrink-0 px-1">
          <span>
            {formatClock12h(timeSlots[0] || "08:00")} –{" "}
            {formatClock12h(timeSlots[timeSlots.length - 1] || "20:00")}
          </span>
        </div>
      </StudioToolbar>

      {/* Schedule Grid */}
      {isLoading ? (
        <div
          className="studio-card p-10 flex items-center justify-center min-h-[340px]"
          aria-busy="true"
        >
          <div className="text-center space-y-2.5 animate-pulse">
            <Clock className="w-10 h-10 text-text-muted mx-auto opacity-60" />
            <p className="text-text-muted text-sm font-medium">
              Loading your class routine...
            </p>
          </div>
        </div>
      ) : positionedDayClasses.length === 0 ? (
        <StudioEmptyState
          icon={<Clock className="w-6 h-6" />}
          iconAccent="from-indigo-400 to-blue-500"
          title={`No classes on ${DAYS_OF_WEEK[selectedDay]}`}
          description="Enjoy your free day, or add a class slot with automated pre-class audio chimes and browser notifications."
          action={
            !isReadOnly ? (
              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs sm:text-sm font-bold shadow-sm hover:opacity-95 transition-opacity"
              >
                <Plus className="w-4 h-4" />
                Add Class for {DAYS_OF_WEEK[selectedDay]}
              </button>
            ) : undefined
          }
        />
      ) : (
        <StudioSection
          title={`${DAYS_OF_WEEK[selectedDay]} Timetable`}
          subtitle={
            isReadOnly
              ? "Read-only schedule view"
              : "Click any class card to edit room, faculty, or alarm timing"
          }
          badge={
            <span className="studio-pill font-mono tabular-nums">
              {positionedDayClasses.length}{" "}
              {positionedDayClasses.length === 1 ? "slot" : "slots"}
            </span>
          }
          bodyClassName="p-3 sm:p-5 overflow-x-auto"
        >
          <div
            className="relative"
            style={{
              minWidth: maxOverlapCols > 1 ? `${56 + maxOverlapCols * 160}px` : "100%",
              minHeight: `${gridHeightPx}px`,
            }}
          >
            {timeSlots.map((time) => {
              const hourNum = Number(time.split(":")[0]);
              const h24 = ((hourNum % 24) + 24) % 24;
              const axisLabel =
                h24 === 0
                  ? "12 AM"
                  : h24 < 12
                    ? `${h24} AM`
                    : h24 === 12
                      ? "12 PM"
                      : `${h24 - 12} PM`;
              return (
                <div
                  key={time}
                  className="absolute left-0 w-12 sm:w-14 text-[10px] sm:text-xs font-mono text-text-muted flex items-center tabular-nums -translate-y-1.5"
                  style={{ top: `${getSlotPosition(time, gridStartHour)}px` }}
                >
                  {axisLabel}
                </div>
              );
            })}

            {timeSlots.map((time) => (
              <div
                key={`line-${time}`}
                className="absolute left-13 sm:left-16 right-0 border-t border-border/60"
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
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.16 }}
                      className={`absolute rounded-xl border border-border/70 p-2 sm:p-3 group overflow-hidden transition-colors ${
                        isReadOnly
                          ? "cursor-default"
                          : "cursor-pointer hover:border-border-hover"
                      }`}
                      style={{
                        top: `${getSlotPosition(cls.startTime, gridStartHour)}px`,
                        height: `${getSlotHeight(cls.startTime, cls.endTime)}px`,
                        left: `${leftPct}%`,
                        width: `calc(${widthPct}% - 4px)`,
                        backgroundColor: `${cls.color}1c`,
                        borderLeft: `4px solid ${cls.color}`,
                      }}
                      onClick={() => openEditModal(cls)}
                    >
                      <div className="flex items-start justify-between gap-1.5 h-full">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-mono text-[10px] sm:text-[11px] font-bold px-1.5 py-0.5 rounded-md bg-bg-card/85 border border-border/70 text-text-primary flex-shrink-0">
                              {cls.courseCode}
                            </span>
                            <p className="font-semibold text-xs sm:text-sm truncate text-text-primary">
                              {cls.courseName}
                            </p>
                          </div>
                          <p className="font-mono text-[10px] sm:text-[11px] text-text-secondary mt-1 truncate tabular-nums">
                            {formatClock12h(cls.startTime)} – {formatClock12h(cls.endTime)}
                          </p>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-1 text-[11px] sm:text-xs text-text-muted">
                            {cls.room && (
                              <span className="flex items-center gap-1">
                                <MapPin className="w-3 h-3 flex-shrink-0 text-accent" />
                                <span className="truncate font-mono">{cls.room}</span>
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

                        {!isReadOnly && (
                          <div className="flex items-center gap-0.5 sm:gap-1 opacity-100 [@media(hover:hover)_and_(pointer:fine)]:opacity-0 [@media(hover:hover)_and_(pointer:fine)]:group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex-shrink-0">
                            <button
                              type="button"
                              disabled={busyIds.has(cls.id)}
                              onClick={(e) => {
                                e.stopPropagation();
                                void toggleAlarm(cls.id);
                              }}
                              aria-label={cls.alarmEnabled ? "Disable alarm" : "Enable alarm"}
                              className="p-1.5 rounded-lg bg-bg-card/80 border border-border/60 hover:bg-bg-card-hover transition-colors disabled:opacity-40"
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
                              className="hidden sm:inline-flex p-1.5 rounded-lg bg-bg-card/80 border border-border/60 hover:bg-danger/15 transition-colors disabled:opacity-40"
                              title="Delete class"
                            >
                              <Trash2 className="w-3.5 h-3.5 text-danger" />
                            </button>
                          </div>
                        )}
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          </div>
        </StudioSection>
      )}

      {/* Add/Edit Modal */}
      <AnimatePresence>
        {showModal && !isReadOnly && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/65 backdrop-blur-sm modal-safe"
            onClick={() => setShowModal(false)}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={editingClass ? "Edit Class" : "Add New Class"}
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={(e) => e.stopPropagation()}
              className="modal-surface w-full max-w-md max-h-[90dvh] overflow-y-auto"
            >
              <div className="px-4 py-3.5 sm:px-5 border-b border-border/80 bg-bg-sidebar/40 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-text-primary">
                    {editingClass ? "Edit Class Slot" : "Add New Class"}
                  </h2>
                  <p className="text-[11px] text-text-muted">
                    Schedule details and smart pre-class alarm
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  aria-label="Close class modal"
                  className="p-1.5 rounded-xl hover:bg-bg-card-hover text-text-muted hover:text-text-primary transition-colors"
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

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleSave();
                  }}
                  className="space-y-4"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="col-span-1 sm:col-span-2 min-w-0">
                      <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                        Select Course (Auto-fills Code &amp; Name)
                      </label>
                      <select
                        className="studio-input w-full px-3.5 py-2.5 text-base sm:text-sm"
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
                      <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                        Course Code *
                      </label>
                      <input
                        type="text"
                        value={form.courseCode}
                        onChange={(e) => setForm({ ...form, courseCode: e.target.value })}
                        maxLength={20}
                        placeholder="CSE 203"
                        className="studio-input w-full px-3.5 py-2.5 text-base sm:text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                        Course Name *
                      </label>
                      <input
                        type="text"
                        value={form.courseName}
                        onChange={(e) => setForm({ ...form, courseName: e.target.value })}
                        maxLength={100}
                        placeholder="e.g. Data Structures"
                        className="studio-input w-full px-3.5 py-2.5 text-base sm:text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                        Teacher
                      </label>
                      <input
                        type="text"
                        value={form.teacher}
                        onChange={(e) => setForm({ ...form, teacher: e.target.value })}
                        maxLength={100}
                        placeholder="Dr. Rahman"
                        list="faculty-list"
                        className="studio-input w-full px-3.5 py-2.5 text-base sm:text-sm"
                      />
                      <datalist id="faculty-list">
                        {faculty.map((f) => (
                          <option key={f.id} value={f.name} />
                        ))}
                      </datalist>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                        Room
                      </label>
                      <input
                        type="text"
                        value={form.room}
                        onChange={(e) => setForm({ ...form, room: e.target.value })}
                        maxLength={50}
                        placeholder="Room 401"
                        className="studio-input w-full px-3.5 py-2.5 text-base sm:text-sm font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                      Day
                    </label>
                    <select
                      value={form.dayOfWeek}
                      onChange={(e) => setForm({ ...form, dayOfWeek: Number(e.target.value) })}
                      className="studio-input w-full px-3.5 py-2.5 text-base sm:text-sm"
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
                      <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                        Start Time
                      </label>
                      <input
                        type="time"
                        value={form.startTime}
                        onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                        className="studio-input w-full min-w-0 px-3 py-2.5 text-base sm:text-sm font-mono tabular-nums"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                        End Time
                      </label>
                      <input
                        type="time"
                        value={form.endTime}
                        onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                        className="studio-input w-full min-w-0 px-3 py-2.5 text-base sm:text-sm font-mono tabular-nums"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                      Accent Color
                    </label>
                    <div className="flex gap-2 flex-wrap">
                      {CLASS_COLORS.map((color) => (
                        <button
                          key={color}
                          type="button"
                          aria-label={`Choose color ${color}`}
                          onClick={() => setForm({ ...form, color })}
                          className={`w-8 h-8 rounded-xl transition-transform duration-150 ${
                            form.color === color
                              ? "ring-2 ring-text-primary ring-offset-2 ring-offset-bg-card scale-105"
                              : "hover:scale-105"
                          }`}
                          style={{ backgroundColor: color }}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-bg-sidebar/50 border border-border/80">
                    <div className="flex items-center gap-2">
                      <Bell className="w-4 h-4 text-accent" />
                      <span className="text-sm font-semibold text-text-primary">Smart Alarm</span>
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
                        className="studio-input px-2.5 py-1.5 text-base sm:text-xs font-mono tabular-nums"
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
                          form.alarmEnabled ? "bg-amber-400" : "bg-slate-300 dark:bg-bg-input"
                        }`}
                      >
                        <div
                          className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform duration-150 ${
                            form.alarmEnabled ? "translate-x-4" : "translate-x-0.5"
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:flex gap-2.5 pt-2 border-t border-border/80">
                    {editingClass && (
                      <button
                        type="button"
                        disabled={isSaving || busyIds.has(editingClass.id)}
                        onClick={async () => {
                          if (
                            typeof window !== "undefined" &&
                            !window.confirm(
                              `Remove "${editingClass.courseName}" from your class routine?`
                            )
                          ) {
                            return;
                          }
                          const deleted = await handleDelete(editingClass.id, "modal");
                          if (deleted) setShowModal(false);
                        }}
                        className="col-span-2 sm:col-span-1 order-last sm:order-first px-3.5 py-2.5 rounded-xl border border-danger/30 bg-danger/10 text-danger text-sm font-semibold hover:bg-danger/20 transition-colors flex items-center justify-center gap-1.5 disabled:opacity-40"
                      >
                        <Trash2 className="w-4 h-4" />
                        {busyIds.has(editingClass.id) ? "Deleting..." : "Delete"}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowModal(false)}
                      className="sm:flex-1 px-4 py-2.5 rounded-xl border border-border/80 bg-bg-card text-sm font-semibold text-text-secondary hover:text-text-primary hover:border-border-hover transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSaving}
                      className="sm:flex-1 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-sm font-bold shadow-sm hover:opacity-95 transition-opacity disabled:opacity-50"
                    >
                      {isSaving ? "Saving..." : editingClass ? "Save Changes" : "Add Class"}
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
