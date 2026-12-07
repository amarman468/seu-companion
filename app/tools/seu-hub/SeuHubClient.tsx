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
} from "lucide-react";
import { toast } from "sonner";
import { getDhakaIsoDate } from "@/lib/timezone";

type HubTab = "calendar" | "portals" | "contacts" | "campus";

interface CalendarEventItem {
  id: string;
  date: string; // YYYY-MM-DD
  semester: "Spring" | "Summer" | "Fall";
  title: string;
  category: "Academic" | "Payment" | "Exam" | "Holiday";
  critical?: boolean;
}

function buildTrimesterEvents(year: number): CalendarEventItem[] {
  return [
    // Spring Term
    { id: `${year}-sp-1`, date: `${year}-01-12`, semester: "Spring", title: "Spring Course Advising & Registration", category: "Academic" },
    { id: `${year}-sp-2`, date: `${year}-01-18`, semester: "Spring", title: "Spring Classes Begin", category: "Academic" },
    { id: `${year}-sp-3`, date: `${year}-02-15`, semester: "Spring", title: "1st Installment Tuition Deadline (40%)", category: "Payment", critical: true },
    { id: `${year}-sp-4`, date: `${year}-02-21`, semester: "Spring", title: "International Mother Language Day (Holiday)", category: "Holiday" },
    { id: `${year}-sp-5`, date: `${year}-03-08`, semester: "Spring", title: "Spring Midterm Examinations Begin", category: "Exam", critical: true },
    { id: `${year}-sp-6`, date: `${year}-03-20`, semester: "Spring", title: "2nd Installment Tuition Deadline (30%)", category: "Payment", critical: true },
    { id: `${year}-sp-7`, date: `${year}-03-26`, semester: "Spring", title: "Independence Day of Bangladesh (Holiday)", category: "Holiday" },
    { id: `${year}-sp-8`, date: `${year}-04-14`, semester: "Spring", title: "Pahela Baishakh — Bengali New Year (Holiday)", category: "Holiday" },
    { id: `${year}-sp-9`, date: `${year}-04-20`, semester: "Spring", title: "Spring Final Examinations & 3rd Installment Clearance", category: "Exam", critical: true },
    // Summer Term
    { id: `${year}-su-1`, date: `${year}-05-10`, semester: "Summer", title: "Summer Course Advising & Registration", category: "Academic" },
    { id: `${year}-su-2`, date: `${year}-05-18`, semester: "Summer", title: "Summer Classes Begin", category: "Academic" },
    { id: `${year}-su-3`, date: `${year}-06-15`, semester: "Summer", title: "1st Installment Tuition Deadline (40%)", category: "Payment", critical: true },
    { id: `${year}-su-4`, date: `${year}-07-12`, semester: "Summer", title: "Summer Midterm Examinations Begin", category: "Exam", critical: true },
    { id: `${year}-su-5`, date: `${year}-07-25`, semester: "Summer", title: "2nd Installment Tuition Deadline (30%)", category: "Payment", critical: true },
    { id: `${year}-su-6`, date: `${year}-08-22`, semester: "Summer", title: "Summer Final Examinations & Grade Submission", category: "Exam", critical: true },
    // Fall Term
    { id: `${year}-fa-1`, date: `${year}-09-12`, semester: "Fall", title: "Fall Course Advising & Registration", category: "Academic" },
    { id: `${year}-fa-2`, date: `${year}-09-20`, semester: "Fall", title: "Fall Classes Begin", category: "Academic" },
    { id: `${year}-fa-3`, date: `${year}-10-15`, semester: "Fall", title: "1st Installment Tuition Deadline (40%)", category: "Payment", critical: true },
    { id: `${year}-fa-4`, date: `${year}-11-08`, semester: "Fall", title: "Fall Midterm Examinations Begin", category: "Exam", critical: true },
    { id: `${year}-fa-5`, date: `${year}-11-22`, semester: "Fall", title: "2nd Installment Tuition Deadline (30%)", category: "Payment", critical: true },
    { id: `${year}-fa-6`, date: `${year}-12-16`, semester: "Fall", title: "Victory Day of Bangladesh (Holiday)", category: "Holiday" },
    { id: `${year}-fa-7`, date: `${year}-12-19`, semester: "Fall", title: "Fall Final Examinations & Semester Closing", category: "Exam", critical: true },
  ];
}

const OFFICIAL_PORTALS = [
  {
    name: "SEU UMS Student Portal",
    desc: "Advising, course registration, grade sheets, billing ledger, and attendance",
    url: "https://ums.seu.edu.bd/",
    tag: "Daily Essential",
  },
  {
    name: "Southeast University Official Website",
    desc: "Official notices, academic calendar PDFs, faculty profiles, and admissions",
    url: "https://www.seu.edu.bd/",
    tag: "Official",
  },
  {
    name: "SEU Notice Board",
    desc: "Latest exam schedules, holiday announcements, and administrative circulars",
    url: "https://www.seu.edu.bd/notice",
    tag: "Notices",
  },
  {
    name: "SEU Admissions Portal",
    desc: "Undergraduate & graduate admission requirements, waivers, and tuition schedules",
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

function exportIcsCalendar(events: CalendarEventItem[], year: number) {
  if (events.length === 0) {
    toast.info("No matching calendar events to export.");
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
  for (const ev of events) {
    const dt = ev.date.replace(/-/g, "");
    const dtEnd = nextCalendarDayCompact(ev.date);
    lines.push(
      "BEGIN:VEVENT",
      `UID:${ev.id}@seu-companion.vercel.app`,
      `DTSTAMP:${nowStamp}`,
      `DTSTART;VALUE=DATE:${dt}`,
      `DTEND;VALUE=DATE:${dtEnd}`,
      `SUMMARY:[SEU ${ev.semester}] ${ev.title}`,
      `DESCRIPTION:Estimated/indicative ${ev.category} milestone for Southeast University (${ev.semester} ${year}). Confirm exact date on UMS.`,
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
  toast.success(`Downloaded ${events.length} SEU ${year} calendar event(s) (.ics)!`);
}

export function SeuHubClient() {
  const [tab, setTab] = useState<HubTab>("calendar");
  const [semFilter, setSemFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [viewYear, setViewYear] = useState(2026);
  const [viewMonth, setViewMonth] = useState(0); // 0-indexed
  const [todayIso, setTodayIso] = useState("");
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  useEffect(() => {
    const iso = getDhakaIsoDate();
    const [y, m] = iso.split("-").map(Number);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setViewYear(y);
    setViewMonth(m - 1);
    setTodayIso(iso);
  }, []);

  const allEvents = useMemo(() => buildTrimesterEvents(viewYear), [viewYear]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEventItem[]>();
    for (const ev of allEvents) {
      const list = map.get(ev.date) ?? [];
      list.push(ev);
      map.set(ev.date, list);
    }
    return map;
  }, [allEvents]);

  const filteredEvents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allEvents.filter((m) => {
      if (semFilter !== "ALL" && m.semester !== semFilter) return false;
      if (
        q &&
        !m.title.toLowerCase().includes(q) &&
        !m.category.toLowerCase().includes(q) &&
        !m.semester.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [allEvents, semFilter, search]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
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
      new Date(viewYear, viewMonth, 1).toLocaleDateString("en-US", {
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
      setSelectedDate(null);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
      setSelectedDate(null);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    const iso = getDhakaIsoDate();
    const [y, m] = iso.split("-").map(Number);
    setViewYear(y);
    setViewMonth(m - 1);
    setTodayIso(iso);
    setSelectedDate(iso);
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div>
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-accent mb-2">
          <Compass className="w-3.5 h-3.5" /> Interactive Southeast University Reference Hub
        </span>
        <h1 className="text-2xl sm:text-4xl font-bold">SEU Quick Hub</h1>
        <p className="text-sm text-text-secondary mt-1">
          Interactive monthly academic calendar with .ics export, official UMS/Library links,
          department contacts, and Tejgaon permanent campus guide.
        </p>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-2 sm:inline-flex w-full sm:w-auto rounded-xl border border-border bg-bg-card p-1 gap-1">
        {(
          [
            { key: "calendar", label: "Academic Calendar", icon: Calendar },
            { key: "portals", label: "Portals & Links", icon: Globe },
            { key: "contacts", label: "Important Contacts", icon: Phone },
            { key: "campus", label: "Campus Info", icon: Building2 },
          ] as const
        ).map((item) => (
          <button
            key={item.key}
            type="button"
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

      {/* Tab 1: Interactive Monthly Academic Calendar */}
      {tab === "calendar" && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
            {/* Monthly Grid */}
            <div className="md:col-span-7 glass-card p-4 sm:p-5 space-y-4 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="min-w-0 text-sm sm:text-base font-bold text-text-primary">{monthHeading}</h2>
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
                    return <div key={`empty-${idx}`} className="h-10 sm:h-11 md:aspect-square md:h-auto md:max-h-14" />;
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
                      className={`h-10 sm:h-11 md:aspect-square md:h-auto md:max-h-14 rounded-xl flex flex-col items-center justify-center gap-0.5 text-xs font-mono tabular-nums transition-all border ${
                        isSelected
                          ? "bg-accent text-slate-950 border-accent font-bold"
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
                      No scheduled SEU milestone on this date. Confirm live notices on{" "}
                      <a
                        href="https://www.seu.edu.bd/notice"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-accent underline"
                      >
                        seu.edu.bd/notice
                      </a>
                      .
                    </p>
                  ) : (
                    selectedDayEvents.map((ev) => (
                      <div key={ev.id} className="p-2.5 rounded-xl bg-bg-dark/60 border border-border">
                        <span className="text-[10px] font-bold uppercase text-accent">
                          {ev.semester} · {ev.category}
                        </span>
                        <p className="text-sm font-semibold text-text-primary">{ev.title}</p>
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
                    className="w-full rounded-xl bg-bg-dark/60 border border-border pl-8 pr-3 py-2 text-xs text-text-primary focus:outline-none focus:border-accent"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {["ALL", "Spring", "Summer", "Fall"].map((s) => (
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
                  Estimated / indicative SEU trimester milestones for {viewYear}. Always confirm
                  exact circular dates on UMS.
                </p>
              </div>
            </div>
          </div>

          {/* Full Milestone List */}
          {filteredEvents.length === 0 ? (
            <div className="glass-card p-8 text-center space-y-2.5">
              <p className="text-sm font-semibold text-text-primary">No matching calendar milestones</p>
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
                  const [y, mo] = m.date.split("-").map(Number);
                  setViewYear(y);
                  setViewMonth(mo - 1);
                  setSelectedDate(m.date);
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
                    {m.semester} · {m.category}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-mono tabular-nums px-2 py-0.5 rounded-full flex-shrink-0 whitespace-nowrap ${
                      m.critical
                        ? "bg-danger/15 text-danger"
                        : "bg-bg-dark/60 text-text-secondary"
                    }`}
                  >
                    <Clock className="w-3 h-3" /> {m.date}
                  </span>
                </div>
                <p className="text-sm font-medium text-text-primary">{m.title}</p>
              </button>
            ))}
          </div>
          )}
        </div>
      )}

      {/* Tab 2: Portals & Links */}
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

      {/* Tab 3: Important Contacts */}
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

      {/* Tab 4: Campus Info */}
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
