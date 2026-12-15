"use client";

import { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import {
  Compass,
  Calendar,
  ExternalLink,
  Phone,
  MapPin,
  Building2,
  Bus,
  BookOpen,
  ShieldAlert,
  Clock,
  Globe,
  ChevronLeft,
  ChevronRight,
  Download,
  Search,
  Bell,
  CheckCircle2,
  Newspaper,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { getDhakaIsoDate } from "@/lib/timezone";
import type {
  OfficialCalendarItem,
  OfficialSeuCalendarPayload,
  OfficialSeuNoticesPayload,
} from "@/lib/seu-live-sync";

type HubTab = "notices" | "calendar" | "portals" | "contacts" | "campus";

const OFFICIAL_PORTALS = [
  {
    name: "SEU UMS Student Portal",
    desc: "Advising, course registration, grade sheets, billing ledger, and attendance",
    url: "https://ums.seu.edu.bd/",
    tag: "Daily Essential",
  },
  {
    name: "Southeast University Official Website",
    desc: "Official notices, news, academic circulars, faculty directories, and department pages",
    url: "https://seu.edu.bd/",
    tag: "Official",
  },
  {
    name: "SEU Official Academic Calendar",
    desc: "Published Trimester and Bi-Semester (Pharmacy & Law) schedules from Registrar",
    url: "https://seu.edu.bd/academic-calendar",
    tag: "Calendar",
  },
  {
    name: "SEU Tuition Fees & Scholarships",
    desc: "Official per-credit tuition rates, admission fees, and GPA/TGPA merit waiver slabs",
    url: "https://seu.edu.bd/tuitions-fees",
    tag: "Billing",
  },
  {
    name: "SEU Admissions Portal",
    desc: "Undergraduate & graduate admission requirements, waivers, and online application",
    url: "https://admission.seu.edu.bd/",
    tag: "Admissions",
  },
  {
    name: "SEU Central Library",
    desc: "Digital catalog, e-journals, research databases, and borrowing rules",
    url: "https://library.seu.edu.bd/",
    tag: "Library",
  },
  {
    name: "SEU Bus Routes & Interactive Map",
    desc: "Explore all 8 Dhaka shuttle routes, pickup times, and Tejgaon drop-off map — no sign-in needed",
    url: "/tools/bus",
    tag: "Public Map",
    internal: true,
  },
];

const CONTACTS = [
  {
    office: "SEU Information & Admission Desk",
    detail: "Permanent Campus Reception & General Inquiries",
    phone: "+880 2 55034125",
    hours: "Sun – Thu · 9:00 AM – 5:00 PM",
  },
  {
    office: "Admission Hotline",
    detail: "Undergraduate & Graduate Program Queries",
    phone: "+880 1911 781327",
    hours: "Sat – Thu · 9:00 AM – 6:00 PM",
  },
  {
    office: "Office of the Registrar",
    detail: "Transcripts, Certificates, Course Drop & Academic Records",
    email: "registrar@seu.edu.bd",
    hours: "Sun – Thu · 9:00 AM – 5:00 PM",
  },
  {
    office: "Office of the Controller of Examinations",
    detail: "Exam Schedules, Admit Cards, Rechecking & Provisional Certificates",
    email: "exam@seu.edu.bd",
    hours: "Sun – Thu · 9:00 AM – 5:00 PM",
  },
  {
    office: "Accounts & Finance Office",
    detail: "Tuition Billing, Installments, Waivers & Payment Verification",
    email: "accounts@seu.edu.bd",
    hours: "Sun – Thu · 9:00 AM – 4:30 PM",
  },
  {
    office: "National Emergency Service (Bangladesh)",
    detail: "Police, Fire Service, and Ambulance",
    phone: "999",
    hours: "24/7 Emergency",
    urgent: true,
  },
];

const CAMPUS_FACILITIES = [
  { title: "Permanent Campus Address", desc: "251/A & 252, Tejgaon Industrial Area, Dhaka-1208, Bangladesh" },
  { title: "GPS Coordinates", desc: "23.7694° N, 90.4048° E (Near Nabisco / Love Road)" },
  { title: "Computing & Engineering Labs", desc: "Dedicated CSE programming, networking, VLSI, circuits, and textile labs" },
  { title: "Central Library & Study Zones", desc: "Quiet reading areas, group study spaces, and digital journal access" },
  { title: "Student Shuttle Network", desc: "8 Dhaka shuttle routes connecting Azimpur, Mirpur, Uttara, Tongi, Signboard, Bosila & Nilkhet to Tejgaon" },
  { title: "Prayer Room & Cafeteria", desc: "Dedicated prayer facilities and multi-floor student cafeteria on campus" },
];

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function nextCalendarDayCompact(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  return `${next.getUTCFullYear()}${String(next.getUTCMonth() + 1).padStart(2, "0")}${String(
    next.getUTCDate()
  ).padStart(2, "0")}`;
}

function escapeIcsText(raw: string): string {
  return raw
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

function exportIcsCalendar(events: OfficialCalendarItem[], year: number) {
  const dated = events.filter((e): e is OfficialCalendarItem & { isoDate: string } =>
    Boolean(e.isoDate)
  );
  if (dated.length === 0) {
    toast.info("No dated calendar events to export.");
    return;
  }
  const nowStamp = new Date()
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//SEU Companion//Academic Calendar//EN",
    "CALSCALE:GREGORIAN",
  ];
  for (const ev of dated) {
    const dt = ev.isoDate.replace(/-/g, "");
    const dtEnd = nextCalendarDayCompact(ev.isoDate);
    lines.push(
      "BEGIN:VEVENT",
      `UID:${ev.id}@seu-companion.vercel.app`,
      `DTSTAMP:${nowStamp}`,
      `DTSTART;VALUE=DATE:${dt}`,
      `DTEND;VALUE=DATE:${dtEnd}`,
      `SUMMARY:${escapeIcsText(`[SEU ${ev.semesterLabel}] ${ev.title}`)}`,
      `DESCRIPTION:${escapeIcsText(`${ev.system} ${ev.category} milestone (${ev.dateLabel}) synced from seu.edu.bd/academic-calendar.`)}`,
      "END:VEVENT"
    );
  }
  lines.push("END:VCALENDAR");
  const blob = new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `SEU_Academic_Calendar_${year}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  toast.success(`Downloaded ${dated.length} SEU ${year} calendar event(s) (.ics)!`);
}

function formatNoticeDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString("en-US", {
      timeZone: "Asia/Dhaka",
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return iso.slice(0, 10);
  }
}

export function SeuHubClient({
  noticesData,
  calendarData,
  initialTodayIso,
}: {
  noticesData: OfficialSeuNoticesPayload;
  calendarData: OfficialSeuCalendarPayload;
  initialTodayIso?: string;
}) {
  const parsedInit = useMemo(() => {
    if (initialTodayIso && /^\d{4}-\d{2}-\d{2}$/.test(initialTodayIso)) {
      const [y, m] = initialTodayIso.split("-").map(Number);
      return { year: y, month: m - 1, iso: initialTodayIso };
    }
    return { year: 2026, month: 0, iso: "" };
  }, [initialTodayIso]);

  const [tab, setTab] = useState<HubTab>(noticesData.items.length > 0 ? "notices" : "calendar");
  const [noticeCategory, setNoticeCategory] = useState<"ALL" | "Notice" | "News & Events">("ALL");
  const [noticeSearch, setNoticeSearch] = useState("");
  const [noticeLimit, setNoticeLimit] = useState(16);

  const [systemFilter, setSystemFilter] = useState<"Trimester" | "Bi-Semester">("Trimester");
  const [semFilter, setSemFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [viewYear, setViewYear] = useState(parsedInit.year);
  const [viewMonth, setViewMonth] = useState(parsedInit.month); // 0-indexed
  const [todayIso, setTodayIso] = useState(parsedInit.iso);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  useEffect(() => {
    const iso = getDhakaIsoDate();
    if (iso === parsedInit.iso) return;
    const [y, m] = iso.split("-").map(Number);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setViewYear(y);
    setViewMonth(m - 1);
    setTodayIso(iso);
  }, [parsedInit.iso]);

  const hasBiSemester = useMemo(
    () => calendarData.items.some((e) => e.system === "Bi-Semester"),
    [calendarData.items]
  );

  const systemEvents = useMemo(
    () => calendarData.items.filter((e) => e.system === systemFilter),
    [calendarData.items, systemFilter]
  );

  const eventsByDate = useMemo(() => {
    const map = new Map<string, OfficialCalendarItem[]>();
    for (const ev of systemEvents) {
      if (!ev.isoDate) continue;
      const list = map.get(ev.isoDate) ?? [];
      list.push(ev);
      map.set(ev.isoDate, list);
    }
    return map;
  }, [systemEvents]);

  const filteredEvents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return systemEvents.filter((m) => {
      if (semFilter !== "ALL" && m.semester !== semFilter) return false;
      if (
        q &&
        !m.title.toLowerCase().includes(q) &&
        !m.category.toLowerCase().includes(q) &&
        !m.semesterLabel.toLowerCase().includes(q) &&
        !m.dateLabel.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [systemEvents, semFilter, search]);

  const filteredNotices = useMemo(() => {
    const q = noticeSearch.trim().toLowerCase();
    return noticesData.items.filter((item) => {
      if (noticeCategory !== "ALL" && item.category !== noticeCategory) return false;
      if (q && !item.title.toLowerCase().includes(q) && !item.excerpt.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [noticesData.items, noticeCategory, noticeSearch]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(Date.UTC(viewYear, viewMonth, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate();
    const cells: Array<{ day: number | null; iso: string | null }> = [];
    for (let i = 0; i < firstDay; i++) cells.push({ day: null, iso: null });
    for (let day = 1; day <= daysInMonth; day++) {
      const iso = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      cells.push({ day, iso });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const monthHeading = useMemo(
    () =>
      new Date(Date.UTC(viewYear, viewMonth, 1)).toLocaleDateString("en-US", {
        timeZone: "UTC",
        month: "long",
        year: "numeric",
      }),
    [viewYear, viewMonth]
  );

  const selectedDayEvents = selectedDate ? eventsByDate.get(selectedDate) ?? [] : [];

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
    setSelectedDate(null);
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
    setSelectedDate(null);
  };

  const goToday = () => {
    const iso = getDhakaIsoDate();
    const [y, m] = iso.split("-").map(Number);
    setViewYear(y);
    setViewMonth(m - 1);
    setTodayIso(iso);
    setSelectedDate(iso);
  };

  const noticeOnlyCount = useMemo(
    () => noticesData.items.filter((n) => n.category === "Notice").length,
    [noticesData.items]
  );
  const newsOnlyCount = noticesData.items.length - noticeOnlyCount;

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-accent mb-2">
            <Compass className="w-3.5 h-3.5" /> Live Southeast University Reference Hub
          </span>
          <h1 className="text-2xl sm:text-4xl font-bold">SEU Quick Hub</h1>
          <p className="text-sm text-text-secondary mt-1">
            Auto-synced official notices, Trimester &amp; Bi-Semester academic calendars (.ics
            export), portals, contacts, and Tejgaon campus guide.
          </p>
        </div>

        {(noticesData.isLive || calendarData.isLive) && (
          <a
            href="https://seu.edu.bd/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-xs font-semibold self-start sm:self-auto whitespace-nowrap"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Auto-Synced from seu.edu.bd
            <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="SEU Quick Hub sections"
        className="grid grid-cols-2 sm:inline-flex w-full sm:w-auto rounded-xl border border-border bg-bg-card p-1 gap-1"
      >
        {(
          [
            { key: "notices", label: `Live Notices (${noticesData.items.length})`, icon: Bell },
            { key: "calendar", label: "Academic Calendar", icon: Calendar },
            { key: "portals", label: "Portals & Links", icon: Globe },
            { key: "contacts", label: "Contacts", icon: Phone },
            { key: "campus", label: "Campus Info", icon: Building2 },
          ] as const
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={tab === item.key}
            onClick={() => setTab(item.key)}
            className={`inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
              tab === item.key
                ? "bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950"
                : "text-text-secondary hover:text-text-primary"
            }`}
          >
            <item.icon className="w-3.5 h-3.5 flex-shrink-0" />
            <span className="truncate">{item.label}</span>
          </button>
        ))}
      </div>

      {/* Tab 1: Live Official SEU Notices & News */}
      {tab === "notices" && (
        <div className="space-y-4">
          <div className="glass-card p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={noticeSearch}
                onChange={(e) => {
                  setNoticeSearch(e.target.value);
                  setNoticeLimit(16);
                }}
                placeholder="Search official notices, exams, payment deadlines, holidays..."
                className="w-full rounded-xl bg-bg-dark/60 border border-border pl-9 pr-9 py-2 text-xs sm:text-sm text-text-primary focus:outline-none focus:border-accent"
              />
              {noticeSearch && (
                <button
                  type="button"
                  onClick={() => {
                    setNoticeSearch("");
                    setNoticeLimit(16);
                  }}
                  aria-label="Clear notice search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-lg text-text-muted hover:text-text-primary"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { key: "ALL", label: `All (${noticesData.items.length})` },
                  { key: "Notice", label: `Notices (${noticeOnlyCount})` },
                  { key: "News & Events", label: `News & Events (${newsOnlyCount})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => {
                    setNoticeCategory(f.key);
                    setNoticeLimit(16);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                    noticeCategory === f.key
                      ? "bg-amber-400 text-slate-950 border-amber-400"
                      : "border-border text-text-secondary hover:text-text-primary"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {filteredNotices.length === 0 ? (
            <div className="glass-card p-8 text-center space-y-2">
              <p className="text-sm font-semibold text-text-primary">
                {noticesData.isLive
                  ? "No official notices match your search."
                  : "Official seu.edu.bd notice feed is temporarily unreachable."}
              </p>
              <a
                href="https://seu.edu.bd/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline"
              >
                Open seu.edu.bd directly <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredNotices.slice(0, noticeLimit).map((item) => {
                  const isNotice = item.category === "Notice";
                  return (
                    <a
                      key={item.id}
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="glass-card p-4 flex flex-col justify-between gap-2.5 hover:border-accent/50 transition-colors group"
                    >
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              isNotice
                                ? "bg-amber-500/15 text-amber-700 dark:text-amber-400"
                                : "bg-blue-500/15 text-blue-700 dark:text-blue-400"
                            }`}
                          >
                            {isNotice ? (
                              <Bell className="w-3 h-3" />
                            ) : (
                              <Newspaper className="w-3 h-3" />
                            )}
                            {item.category}
                          </span>
                          <span className="text-[11px] font-mono text-text-muted">
                            {formatNoticeDate(item.publishedAt)}
                          </span>
                        </div>
                        <h3 className="text-sm font-semibold text-text-primary group-hover:text-accent transition-colors leading-snug">
                          {item.title}
                        </h3>
                        {item.excerpt && (
                          <p className="text-xs text-text-secondary line-clamp-2">{item.excerpt}</p>
                        )}
                      </div>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent">
                        Read on seu.edu.bd <ExternalLink className="w-3 h-3" />
                      </span>
                    </a>
                  );
                })}
              </div>

              {filteredNotices.length > noticeLimit && (
                <div className="text-center pt-1">
                  <button
                    type="button"
                    onClick={() => setNoticeLimit((prev) => prev + 16)}
                    className="px-4 py-2 rounded-xl bg-bg-card border border-border hover:border-accent text-xs font-semibold text-text-primary transition-colors"
                  >
                    Load More ({filteredNotices.length - noticeLimit} remaining)
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Interactive Monthly Academic Calendar */}
      {tab === "calendar" && (
        <div className="space-y-5">
          {hasBiSemester && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap rounded-xl border border-border bg-bg-card p-1 gap-1">
                {(["Trimester", "Bi-Semester"] as const).map((sys) => (
                  <button
                    key={sys}
                    type="button"
                    onClick={() => {
                      setSystemFilter(sys);
                      setSemFilter("ALL");
                      setSelectedDate(null);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      systemFilter === sys
                        ? "bg-amber-400 text-slate-950"
                        : "text-text-secondary hover:text-text-primary"
                    }`}
                  >
                    {sys === "Trimester" ? "Trimester (Eng / BBA / Arts)" : "Bi-Semester (Pharmacy & Law)"}
                  </button>
                ))}
              </div>

              <a
                href={
                  systemFilter === "Trimester"
                    ? calendarData.trimesterSourceUrl
                    : calendarData.biSemesterSourceUrl
                }
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs text-accent font-semibold hover:underline"
              >
                Official SEU Source <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
            {/* Monthly Grid */}
            <div className="md:col-span-7 glass-card p-4 sm:p-5 space-y-4 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="min-w-0 text-sm sm:text-base font-bold text-text-primary">
                  {monthHeading}
                </h2>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <button
                    type="button"
                    onClick={goToday}
                    className="px-2.5 py-1 rounded-lg border border-border text-[11px] font-semibold text-text-secondary hover:text-accent hover:border-accent"
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={goPrevMonth}
                    aria-label="Previous month"
                    className="p-1.5 rounded-lg border border-border text-text-muted hover:text-text-primary"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={goNextMonth}
                    aria-label="Next month"
                    className="p-1.5 rounded-lg border border-border text-text-muted hover:text-text-primary"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold uppercase text-text-muted">
                {WEEKDAY_LABELS.map((w) => (
                  <div key={w} className="py-1">
                    {w}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1">
                {calendarCells.map((cell, idx) => {
                  if (!cell.day || !cell.iso) {
                    return (
                      <div
                        key={`empty-${idx}`}
                        className="h-10 sm:h-11 md:aspect-square md:h-auto md:max-h-14"
                      />
                    );
                  }
                  const dayEvents = eventsByDate.get(cell.iso) ?? [];
                  const isToday = cell.iso === todayIso;
                  const isSelected = cell.iso === selectedDate;
                  const hasCritical = dayEvents.some((e) => e.critical);
                  const hasHoliday = dayEvents.some((e) => e.category === "Holiday");

                  return (
                    <button
                      key={cell.iso}
                      type="button"
                      onClick={() => setSelectedDate(cell.iso)}
                      aria-label={`${cell.iso}${dayEvents.length > 0 ? `, ${dayEvents.length} event${dayEvents.length > 1 ? "s" : ""}` : ""}`}
                      aria-pressed={isSelected}
                      className={`h-10 sm:h-11 md:aspect-square md:h-auto md:max-h-14 rounded-xl flex flex-col items-center justify-center gap-0.5 text-xs font-mono tabular-nums transition-all border ${
                        isSelected
                          ? "bg-amber-400 text-slate-950 border-amber-400 font-bold"
                          : isToday
                            ? "border-accent/60 bg-accent/10 text-accent font-bold"
                            : dayEvents.length > 0
                              ? "border-border bg-bg-dark/60 text-text-primary hover:border-accent/50 font-semibold"
                              : "border-transparent text-text-secondary hover:bg-bg-card-hover"
                      }`}
                    >
                      <span>{cell.day}</span>
                      {dayEvents.length > 0 && (
                        <span className="flex gap-0.5">
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isSelected
                                ? "bg-slate-950"
                                : hasCritical
                                  ? "bg-danger"
                                  : hasHoliday
                                    ? "bg-success"
                                    : "bg-accent"
                            }`}
                          />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border text-[11px] text-text-muted">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-danger" /> Exam / Tuition
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-accent" /> Academic
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-success" /> Holiday
                  </span>
                </div>
                <button
                  type="button"
                  disabled={filteredEvents.length === 0}
                  onClick={() => exportIcsCalendar(filteredEvents, viewYear)}
                  className="inline-flex items-center gap-1 text-accent font-semibold hover:underline disabled:opacity-40 disabled:no-underline"
                >
                  <Download className="w-3.5 h-3.5" /> Export .ics
                </button>
              </div>
            </div>

            {/* Selected Day + Filters */}
            <div className="md:col-span-5 space-y-4 min-w-0">
              {selectedDate && (
                <div className="glass-card p-4 border-accent/40 space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-accent">
                    Selected Date · {selectedDate}
                  </p>
                  {selectedDayEvents.length === 0 ? (
                    <p className="text-xs text-text-secondary">
                      No scheduled SEU milestone on this date. Check the{" "}
                      <button
                        type="button"
                        onClick={() => setTab("notices")}
                        className="text-accent underline font-semibold"
                      >
                        Live Notices
                      </button>{" "}
                      tab for recent circulars.
                    </p>
                  ) : (
                    selectedDayEvents.map((ev) => (
                      <div key={ev.id} className="p-2.5 rounded-xl bg-bg-dark/60 border border-border">
                        <span className="text-[10px] font-bold uppercase text-accent">
                          {ev.semesterLabel} · {ev.category}
                        </span>
                        <p className="text-sm font-semibold text-text-primary">{ev.title}</p>
                        <p className="text-[11px] text-text-muted mt-0.5">{ev.dateLabel}</p>
                      </div>
                    ))
                  )}
                </div>
              )}

              <div className="glass-card p-4 space-y-3">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search deadlines, exams, holidays..."
                    className="w-full rounded-xl bg-bg-dark/60 border border-border pl-8 pr-8 py-2 text-xs text-text-primary focus:outline-none focus:border-accent"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch("")}
                      aria-label="Clear calendar search"
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-text-muted hover:text-text-primary"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(systemFilter === "Bi-Semester"
                    ? ["ALL", "Spring", "Fall"]
                    : ["ALL", "Spring", "Summer", "Fall"]
                  ).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSemFilter(s)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                        semFilter === s
                          ? "bg-accent/15 border-accent text-accent"
                          : "border-border text-text-muted hover:text-text-primary"
                      }`}
                    >
                      {s === "ALL" ? "All Terms" : s}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-text-muted">
                  {calendarData.isLive
                    ? `Live official SEU ${systemFilter} Academic Calendar synced from seu.edu.bd (lunar holidays subject to moon sighting).`
                    : `Indicative SEU trimester milestones for ${viewYear}. Live feed will auto-refresh when seu.edu.bd is reachable.`}
                </p>
              </div>
            </div>
          </div>

          {/* Full Milestone List */}
          {filteredEvents.length === 0 ? (
            <div className="glass-card p-8 text-center space-y-2.5">
              <p className="text-sm font-semibold text-text-primary">
                No matching calendar milestones
              </p>
              <p className="text-xs text-text-secondary">
                Try clearing your search text or selecting All Terms.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setSemFilter("ALL");
                }}
                className="px-3.5 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-semibold"
              >
                Clear Filter
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filteredEvents.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    if (m.isoDate) {
                      const [y, mo] = m.isoDate.split("-").map(Number);
                      setViewYear(y);
                      setViewMonth(mo - 1);
                      setSelectedDate(m.isoDate);
                    }
                  }}
                  className={`text-left glass-card p-4 border-l-4 ${
                    m.critical
                      ? "border-l-danger"
                      : m.category === "Holiday"
                        ? "border-l-success"
                        : "border-l-accent"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-accent">
                      {m.semesterLabel} · {m.category}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-mono tabular-nums px-2 py-0.5 rounded-full flex-shrink-0 whitespace-nowrap ${
                        m.critical
                          ? "bg-danger/15 text-danger"
                          : "bg-bg-dark/60 text-text-secondary"
                      }`}
                    >
                      <Clock className="w-3 h-3" /> {m.dateLabel}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-text-primary">{m.title}</p>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Portals & Links */}
      {tab === "portals" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {OFFICIAL_PORTALS.map((portal) =>
            portal.internal ? (
              <Link
                key={portal.name}
                href={portal.url}
                className="glass-card p-5 flex items-start justify-between gap-3 group"
              >
                <div className="space-y-1.5 min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-accent/15 text-accent">
                    {portal.tag}
                  </span>
                  <h3 className="text-base font-semibold text-text-primary group-hover:text-accent transition-colors">
                    {portal.name}
                  </h3>
                  <p className="text-xs text-text-secondary leading-relaxed">{portal.desc}</p>
                </div>
                <Bus className="w-5 h-5 text-accent flex-shrink-0" />
              </Link>
            ) : (
              <a
                key={portal.name}
                href={portal.url}
                target="_blank"
                rel="noopener noreferrer"
                className="glass-card p-5 flex items-start justify-between gap-3 group"
              >
                <div className="space-y-1.5 min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-primary/15 text-accent">
                    {portal.tag}
                  </span>
                  <h3 className="text-base font-semibold text-text-primary group-hover:text-accent transition-colors">
                    {portal.name}
                  </h3>
                  <p className="text-xs text-text-secondary leading-relaxed">{portal.desc}</p>
                </div>
                <ExternalLink className="w-4 h-4 text-text-muted group-hover:text-accent flex-shrink-0 mt-1" />
              </a>
            )
          )}
        </div>
      )}

      {/* Tab 4: Important Contacts */}
      {tab === "contacts" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {CONTACTS.map((c) => (
            <div
              key={c.office}
              className={`glass-card p-5 space-y-2.5 ${c.urgent ? "border-danger/40" : ""}`}
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-bold text-text-primary">{c.office}</h3>
                {c.urgent && <ShieldAlert className="w-4 h-4 text-danger flex-shrink-0" />}
              </div>
              <p className="text-xs text-text-secondary">{c.detail}</p>
              <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
                {c.phone && (
                  <a
                    href={`tel:${c.phone.replace(/\s+/g, "")}`}
                    className="inline-flex items-center gap-1.5 font-mono font-semibold text-accent hover:underline"
                  >
                    <Phone className="w-3.5 h-3.5" /> {c.phone}
                  </a>
                )}
                {c.email && (
                  <a
                    href={`mailto:${c.email}`}
                    className="font-mono font-medium text-accent hover:underline break-all"
                  >
                    {c.email}
                  </a>
                )}
              </div>
              <p className="text-[11px] text-text-muted">{c.hours}</p>
            </div>
          ))}
        </div>
      )}

      {/* Tab 5: Campus Info */}
      {tab === "campus" && (
        <div className="space-y-4">
          <div className="glass-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-accent/15 text-accent flex items-center justify-center flex-shrink-0">
                <MapPin className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-text-primary">
                  Southeast University — Permanent Campus
                </h2>
                <p className="text-xs text-text-secondary mt-0.5">
                  251/A &amp; 252, Tejgaon Industrial Area, Dhaka-1208, Bangladesh
                </p>
              </div>
            </div>
            <a
              href="https://maps.google.com/?q=23.7694,90.4048"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-semibold hover:opacity-90 self-start sm:self-auto flex-shrink-0 whitespace-nowrap"
            >
              <MapPin className="w-3.5 h-3.5" /> Open in Google Maps
            </a>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {CAMPUS_FACILITIES.map((f) => (
              <div key={f.title} className="glass-card p-4 space-y-1.5">
                <h3 className="text-sm font-semibold text-text-primary flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4 text-accent flex-shrink-0" />
                  {f.title}
                </h3>
                <p className="text-xs text-text-secondary leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
