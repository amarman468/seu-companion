"use client";

import { useState, useEffect } from "react";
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
} from "@/lib/alarm";
import { getClasses, addClass, updateClass, deleteClass, getCourses, getFacultyList } from "./actions";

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



const TIME_SLOTS = [
  "08:00", "09:00", "10:00", "11:00", "12:00",
  "13:00", "14:00", "15:00", "16:00", "17:00",
];

function getSlotPosition(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return (h - 8) * 60 + m;
}

function getSlotHeight(start: string, end: string): number {
  return getSlotPosition(end) - getSlotPosition(start);
}

export default function RoutinePage() {
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [courses, setCourses] = useState<{code: string, title: string, credits: number}[]>([]);
  const [faculty, setFaculty] = useState<{id: string, name: string, designation: string | null, photoUrl: string|null}[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [editingClass, setEditingClass] = useState<ClassItem | null>(null);
  const [selectedDay, setSelectedDay] = useState(new Date().getDay());
  const [notifPermission, setNotifPermission] = useState<string>("default");
  const [alarmTested, setAlarmTested] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [, setIsLoading] = useState(false);

  useEffect(() => {
    registerServiceWorker();
    if (typeof window !== "undefined" && "Notification" in window) {
      const permission = Notification.permission;
      queueMicrotask(() => setNotifPermission(permission));
    }
    
    // Load data from server actions
    Promise.all([getClasses(), getCourses(), getFacultyList()]).then(([clsRes, crsRes, facRes]) => {
      if (clsRes.data) setClasses(clsRes.data as ClassItem[]);
      if (crsRes.data) setCourses(crsRes.data);
      if (facRes.data) setFaculty(facRes.data);
      setIsLoading(false);
    });
  }, []);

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
    setForm({
      courseName: cls.courseName,
      courseCode: cls.courseCode,
      teacher: cls.teacher,
      room: cls.room,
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
    if (!form.courseName.trim()) return;
    setIsSaving(true);

    try {
      if (editingClass) {
        const res = await updateClass(editingClass.id, form);
        if (res.success && res.data) {
          setClasses((prev) =>
            prev.map((c) => (c.id === editingClass.id ? (res.data as ClassItem) : c))
          );
          setShowModal(false);
        }
      } else {
        const res = await addClass(form);
        if (res.success && res.data) {
          setClasses((prev) => [...prev, res.data as ClassItem]);
          setShowModal(false);
        }
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    const res = await deleteClass(id);
    if (res.success) {
      setClasses((prev) => prev.filter((c) => c.id !== id));
    }
  };

  const toggleAlarm = (id: string) => {
    setClasses((prev) =>
      prev.map((c) => {
        if (c.id === id) {
          const willEnable = !c.alarmEnabled;
          if (willEnable) {
            playAlarmSound();
          }
          return { ...c, alarmEnabled: willEnable };
        }
        return c;
      })
    );
  };

  const handleTestAlarm = () => {
    triggerAlarmDemo("Data Structures (CSE 203)", "Room 401");
    setAlarmTested(true);
    setTimeout(() => setAlarmTested(false), 2500);
  };

  const handleEnableNotifications = async () => {
    const status = await requestNotificationPermission();
    setNotifPermission(status);
    if (status === "granted") {
      triggerAlarmDemo("Notification Active!", "SEU Companion will notify you before class");
    }
  };

  // Show 7 days for the routine
  const workingDays = [0, 1, 2, 3, 4, 5, 6]; // Sun-Sat

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Class Routine</h1>
          <p className="text-text-secondary text-sm mt-1">
            Manage your weekly class schedule with smart audio alarms and push alerts
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* Audio Chime Test */}
          <button
            onClick={handleTestAlarm}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-bg-card border border-border text-text-secondary hover:text-text-primary hover:border-accent/40 transition-all"
            title="Test dual-tone alarm chime"
          >
            {alarmTested ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-emerald-400">Chime Ringing!</span>
              </>
            ) : (
              <>
                <Volume2 className="w-3.5 h-3.5 text-accent" />
                <span>Test Alarm Chime</span>
              </>
            )}
          </button>

          {/* Notification Permission Toggle */}
          <button
            onClick={handleEnableNotifications}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border transition-all ${
              notifPermission === "granted"
                ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300"
                : "bg-bg-card border-border text-text-secondary hover:text-text-primary"
            }`}
          >
            <Bell className="w-3.5 h-3.5 text-accent" />
            <span>
              {notifPermission === "granted" ? "Alarms Active" : "Enable Push Alerts"}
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

      {/* Day Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-2">
        {workingDays.map((day) => {
          const dayClasses = classes.filter((c) => c.dayOfWeek === day);
          return (
            <button
              key={day}
              onClick={() => setSelectedDay(day)}
              className={`flex-shrink-0 px-4 py-2.5 rounded-xl text-sm font-medium transition-all ${
                selectedDay === day
                  ? "bg-primary/20 text-accent border border-primary/30"
                  : "glass text-text-secondary hover:text-text-primary"
              }`}
            >
              {DAYS_OF_WEEK[day].slice(0, 3)}
              {dayClasses.length > 0 && (
                <span className="ml-1.5 text-xs opacity-70">
                  ({dayClasses.length})
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Schedule Grid */}
      <div className="glass-card p-4 sm:p-6 overflow-x-auto">
        <div className="relative min-h-[540px]" style={{ minWidth: "300px" }}>
          {/* Time labels */}
          {TIME_SLOTS.map((time) => (
            <div
              key={time}
              className="absolute left-0 w-14 text-xs text-text-muted flex items-center"
              style={{ top: `${getSlotPosition(time)}px` }}
            >
              {time}
            </div>
          ))}

          {/* Grid lines */}
          {TIME_SLOTS.map((time) => (
            <div
              key={`line-${time}`}
              className="absolute left-16 right-0 border-t border-border/50"
              style={{ top: `${getSlotPosition(time)}px` }}
            />
          ))}

          {/* Class blocks */}
          <div className="absolute left-16 right-0 top-0">
            <AnimatePresence>
              {classes
                .filter((c) => c.dayOfWeek === selectedDay)
                .map((cls) => (
                  <motion.div
                    key={cls.id}
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    className="absolute left-0 right-0 rounded-xl p-3 cursor-pointer group"
                    style={{
                      top: `${getSlotPosition(cls.startTime)}px`,
                      height: `${getSlotHeight(cls.startTime, cls.endTime)}px`,
                      backgroundColor: `${cls.color}20`,
                      borderLeft: `3px solid ${cls.color}`,
                    }}
                    onClick={() => openEditModal(cls)}
                  >
                    <div className="flex items-start justify-between h-full">
                      <div className="min-w-0 flex-1">
                        <p
                          className="font-semibold text-sm truncate"
                          style={{ color: cls.color }}
                        >
                          {cls.courseName}
                        </p>
                        <p className="text-xs text-text-secondary mt-0.5">
                          {cls.courseCode}
                        </p>
                        <div className="flex items-center gap-3 mt-1 text-xs text-text-muted">
                          <span className="flex items-center gap-1">
                            <MapPin className="w-3 h-3" />
                            {cls.room}
                          </span>
                          <span className="flex items-center gap-1">
                            <User className="w-3 h-3" />
                            {cls.teacher}
                          </span>
                        </div>
                      </div>

                      {/* Actions (visible on hover) */}
                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleAlarm(cls.id);
                          }}
                          className="p-1 rounded-lg hover:bg-white/10 transition"
                          title={cls.alarmEnabled ? "Disable alarm" : "Enable alarm"}
                        >
                          {cls.alarmEnabled ? (
                            <Bell className="w-3.5 h-3.5 text-accent" />
                          ) : (
                            <BellOff className="w-3.5 h-3.5 text-text-muted" />
                          )}
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDelete(cls.id);
                          }}
                          className="p-1 rounded-lg hover:bg-danger/20 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5 text-danger" />
                        </button>
                      </div>
                    </div>
                  </motion.div>
                ))}
            </AnimatePresence>
          </div>

          {/* Empty state */}
          {classes.filter((c) => c.dayOfWeek === selectedDay).length === 0 && (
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
          )}
        </div>
      </div>

      {/* Add/Edit Modal */}
      <AnimatePresence>
        {showModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 px-4"
            onClick={() => setShowModal(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="glass-card p-6 w-full max-w-md max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between mb-5">
                <h2 className="text-lg font-bold">
                  {editingClass ? "Edit Class" : "Add New Class"}
                </h2>
                <button
                  onClick={() => setShowModal(false)}
                  className="p-1 rounded-lg hover:bg-bg-card-hover text-text-muted"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4">
                {/* Course Search & Auto-fill */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="col-span-1 sm:col-span-2">
                    <label className="block text-sm font-medium text-text-secondary mb-1.5">
                      Select Course (Auto-fills Code & Name)
                    </label>
                    <select
                      className="w-full px-4 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary focus:outline-none focus:border-primary-light transition-all"
                      onChange={(e) => {
                        const code = e.target.value;
                        const c = courses.find(c => c.code === code);
                        if (c) {
                          setForm({ ...form, courseCode: c.code, courseName: c.title });
                        }
                      }}
                      value={form.courseCode}
                    >
                      <option value="">-- Choose from Curriculum --</option>
                      {courses.map(c => (
                        <option key={c.code} value={c.code}>{c.code} - {c.title}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-text-secondary mb-1.5">
                      Course Code
                    </label>
                    <input
                      type="text"
                      value={form.courseCode}
                      onChange={(e) =>
                        setForm({ ...form, courseCode: e.target.value })
                      }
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
                      onChange={(e) =>
                        setForm({ ...form, courseName: e.target.value })
                      }
                      placeholder="e.g. Data Structures"
                      className="w-full px-4 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-primary-light transition-all"
                    />
                  </div>
                </div>

                {/* Teacher & Room */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-text-secondary mb-1.5">
                      Teacher
                    </label>
                    <input
                      type="text"
                      value={form.teacher}
                      onChange={(e) =>
                        setForm({ ...form, teacher: e.target.value })
                      }
                      placeholder="Dr. Rahman"
                      list="faculty-list"
                      className="w-full px-4 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-primary-light transition-all"
                    />
                    <datalist id="faculty-list">
                      {faculty.map(f => (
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
                      onChange={(e) =>
                        setForm({ ...form, room: e.target.value })
                      }
                      placeholder="Room 401"
                      className="w-full px-4 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-primary-light transition-all"
                    />
                  </div>
                </div>

                {/* Day */}
                <div>
                  <label className="block text-sm font-medium text-text-secondary mb-1.5">
                    Day
                  </label>
                  <select
                    value={form.dayOfWeek}
                    onChange={(e) =>
                      setForm({ ...form, dayOfWeek: Number(e.target.value) })
                    }
                    className="w-full px-4 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary focus:outline-none focus:border-primary-light transition-all"
                  >
                    {workingDays.map((day) => (
                      <option key={day} value={day}>
                        {DAYS_OF_WEEK[day]}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Time */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-text-secondary mb-1.5">
                      Start Time
                    </label>
                    <input
                      type="time"
                      value={form.startTime}
                      onChange={(e) =>
                        setForm({ ...form, startTime: e.target.value })
                      }
                      className="w-full px-4 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary focus:outline-none focus:border-primary-light transition-all"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-text-secondary mb-1.5">
                      End Time
                    </label>
                    <input
                      type="time"
                      value={form.endTime}
                      onChange={(e) =>
                        setForm({ ...form, endTime: e.target.value })
                      }
                      className="w-full px-4 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary focus:outline-none focus:border-primary-light transition-all"
                    />
                  </div>
                </div>

                {/* Color Picker */}
                <div>
                  <label className="block text-sm font-medium text-text-secondary mb-1.5">
                    Color
                  </label>
                  <div className="flex gap-2 flex-wrap">
                    {CLASS_COLORS.map((color) => (
                      <button
                        key={color}
                        onClick={() => setForm({ ...form, color })}
                        className={`w-8 h-8 rounded-lg transition-all ${
                          form.color === color
                            ? "ring-2 ring-white ring-offset-2 ring-offset-bg-card scale-110"
                            : "hover:scale-110"
                        }`}
                        style={{ backgroundColor: color }}
                      />
                    ))}
                  </div>
                </div>

                {/* Alarm Settings */}
                <div className="flex items-center justify-between p-3 rounded-xl bg-bg-card border border-border">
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
                      className="px-2 py-1 rounded-lg bg-bg-dark border border-border text-xs text-text-primary focus:outline-none"
                    >
                      <option value={5}>5 min</option>
                      <option value={10}>10 min</option>
                      <option value={15}>15 min</option>
                      <option value={30}>30 min</option>
                    </select>
                    <button
                      onClick={() =>
                        setForm({
                          ...form,
                          alarmEnabled: !form.alarmEnabled,
                        })
                      }
                      className={`w-10 h-6 rounded-full transition-colors relative ${
                        form.alarmEnabled ? "bg-accent" : "bg-bg-dark"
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

                {/* Actions */}
                <div className="flex gap-3 pt-2">
                  <button
                    onClick={() => setShowModal(false)}
                    className="flex-1 px-4 py-2.5 rounded-xl border border-border text-sm text-text-secondary hover:bg-bg-card-hover transition-all"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSave}
                    disabled={isSaving}
                    className="flex-1 px-4 py-2.5 rounded-xl bg-gradient-to-r from-primary-light to-primary text-white text-sm font-medium hover:shadow-lg hover:shadow-primary/25 transition-all disabled:opacity-50"
                  >
                    {isSaving ? "Saving..." : editingClass ? "Save Changes" : "Add Class"}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
