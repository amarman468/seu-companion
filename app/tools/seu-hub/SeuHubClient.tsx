"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import Link from "next/link";
import {
  Compass,
  Calendar,
  ExternalLink,
  Phone,
  MapPin,
  Building2,
  Bus,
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
  Copy,
  Check,
  Mail,
  GraduationCap,
  Calculator,
  Sparkles,
  Code2,
  Rocket,
  HelpCircle,
  Users,
  ChevronDown,
} from "lucide-react";
import { toast } from "sonner";
import { getDhakaIsoDate } from "@/lib/timezone";
import { PrayerTimesCard } from "@/components/PrayerTimesCard";
import {
  StudioEmptyState,
  StudioPageHeader,
  StudioToolbar,
} from "@/components/studio/StudioUI";
import {
  SEU_CAMPUS_PLACES,
  SEU_CLUBS,
  SEU_POLICY_FAQ,
  type CampusPlace,
  type SeuClubInfo,
  type SeuPolicyFaqItem,
} from "@/lib/campus-guide-data";
import type {
  OfficialCalendarItem,
  OfficialSeuCalendarPayload,
  OfficialSeuNoticesPayload,
} from "@/lib/seu-live-sync";

type HubTab = "notices" | "calendar" | "portals" | "contacts" | "campus" | "clubs" | "faq";
type CalendarCategoryFilter = "ALL" | "Exam" | "Payment" | "Academic" | "Holiday";

const VALID_TABS: ReadonlySet<HubTab> = new Set([
  "notices",
  "calendar",
  "portals",
  "contacts",
  "campus",
  "clubs",
  "faq",
]);

interface OfficialPortalItem {
  name: string;
  desc: string;
  url: string;
  tag: string;
}

const OFFICIAL_PORTALS: OfficialPortalItem[] = [
  {
    name: "SEU UMS Student Portal",
    desc: "Advising, course registration, grade sheets, billing ledger, and class attendance",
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
    desc: "Published Trimester and Bi-Semester (Pharmacy & Law) schedules from the Registrar",
    url: "https://seu.edu.bd/academic-calendar",
    tag: "Calendar",
  },
  {
    name: "SEU Tuition Fees & Structure",
    desc: "Official per-credit tuition rates, lab/activity fees, and admission fee breakdown",
    url: "https://seu.edu.bd/tuitions-fees",
    tag: "Billing",
  },
  {
    name: "Scholarships & Merit Waivers",
    desc: "SSC/HSC admission waivers, semester TGPA merit slabs, and sibling/freedom fighter rules",
    url: "https://seu.edu.bd/scholarship-and-waiver",
    tag: "Waivers",
  },
  {
    name: "SEU Admissions Portal",
    desc: "Undergraduate & graduate admission requirements, eligibility, and online application",
    url: "https://admission.seu.edu.bd/",
    tag: "Admissions",
  },
  {
    name: "SEU Central Library Catalog",
    desc: "Digital OPAC catalog, e-journals, research databases, and borrowing portal",
    url: "https://library.seu.edu.bd/",
    tag: "Library",
  },
  {
    name: "Official Degree Verification",
    desc: "Online verification portal for SEU transcripts, provisional certificates, and degrees",
    url: "https://degree-verify.seu.edu.bd/",
    tag: "Verification",
  },
  {
    name: "Office of the Registrar",
    desc: "Academic regulations, transcripts, certificates, credit transfer, and student records",
    url: "https://seu.edu.bd/office-of-the-registrar",
    tag: "Registrar",
  },
  {
    name: "Office of the Proctor",
    desc: "Campus safety, student code of conduct, disciplinary support, and campus welfare",
    url: "https://seu.edu.bd/office-of-the-proctor",
    tag: "Student Welfare",
  },
  {
    name: "Undergraduate & Graduate Programs",
    desc: "Official program directory across Engineering, IT, Business, Science, Law, and Arts",
    url: "https://seu.edu.bd/programs",
    tag: "Programs",
  },
  {
    name: "SEU Convocation & Alumni",
    desc: "Convocation registration, updates, and official Southeast University graduate services",
    url: "https://convocation.seu.edu.bd/",
    tag: "Convocation",
  },
];

const COMPANION_SHORTCUTS = [
  {
    name: "SEU Bus Routes & Interactive Map",
    desc: "All 8 Dhaka shuttle routes, pickup times, and Tejgaon drop-off map — no sign-in needed",
    url: "/tools/bus",
    tag: "Public Map",
    icon: Bus,
  },
  {
    name: "20-Program Curriculum Explorer",
    desc: "Browse official credit structures, prerequisites, and course catalogs for every SEU degree",
    url: "/tools/curriculum",
    tag: "Curricula",
    icon: GraduationCap,
  },
  {
    name: "Tuition & Waiver Estimator",
    desc: "Calculate semester fees, merit waivers, and 40/30/30 installment breakdowns instantly",
    url: "/tools/tuition",
    tag: "Calculator",
    icon: Calculator,
  },
  {
    name: "CGPA & Semester GPA Calculator",
    desc: "Official UGC 4.00 grading scale planner, retake simulator, and target CGPA calculator",
    url: "/tools/cgpa",
    tag: "Free Tool",
    icon: Sparkles,
  },
  {
    name: "Instant CodeShare (Lab Sharing)",
    desc: "Share C++, Python, Java, or SQL code across lab PCs with auto-expiring short links",
    url: "/tools/codeshare",
    tag: "No Login",
    icon: Code2,
  },
  {
    name: "Bangladesh Hackathon & Contest Tracker",
    desc: "Upcoming and past Bangladesh university hackathons, ICPC, NCPC & AI datathons",
    url: "/tools/hackathons",
    tag: "BD Contests",
    icon: Rocket,
  },
];

interface ContactEntry {
  office: string;
  detail: string;
  phones?: string[];
  email?: string;
  website?: string;
  hours: string;
  urgent?: boolean;
}

const CONTACTS: ContactEntry[] = [
  {
    office: "General Information & Campus Reception",
    detail: "Permanent Campus PABX (Lines 3610–3617) & General Inquiries",
    phones: ["+880 2 226603610"],
    email: "info@seu.edu.bd",
    hours: "Sun – Thu · 9:00 AM – 5:00 PM",
  },
  {
    office: "Admissions Office Hotlines",
    detail: "Undergraduate & Graduate Program Admission Queries",
    phones: ["+880 1766-348518", "+880 1632-261081"],
    email: "admission@seu.edu.bd",
    website: "https://admission.seu.edu.bd/",
    hours: "Sat – Thu · 9:00 AM – 6:00 PM",
  },
  {
    office: "Office of the Registrar",
    detail: "Transcripts, Certificates, Course Drop, Migration & Academic Records",
    phones: ["+880 2 226603610"],
    email: "registrar@seu.edu.bd",
    website: "https://seu.edu.bd/office-of-the-registrar",
    hours: "Sun – Thu · 9:00 AM – 5:00 PM",
  },
  {
    office: "Office of the Controller of Examinations",
    detail: "Exam Schedules, Admit Cards, Exam Clash Applications, Transcripts & Degree Verification",
    phones: ["+880 2 226603610"],
    email: "exam@seu.edu.bd",
    website: "https://seu.edu.bd/controller-of-examinations-office",
    hours: "Sun – Thu · 9:00 AM – 5:00 PM",
  },
  {
    office: "Accounts & Finance Office",
    detail: "Tuition Billing, 40/30/30 Installments, Waivers, Registration Holds & Payment Verification",
    phones: ["+880 2 226603610"],
    email: "accounts@seu.edu.bd",
    website: "https://seu.edu.bd/accounts-and-finance-office",
    hours: "Sun – Thu · 9:00 AM – 4:30 PM",
  },
  {
    office: "Office of Information Technology (IT)",
    detail: "UMS Password Recovery, @seu.edu.bd Student Email Setup & Campus Wi-Fi Support",
    email: "it@seu.edu.bd",
    website: "https://seu.edu.bd/office-of-the-information-technology-(IT)",
    hours: "Sun – Thu · 9:00 AM – 5:00 PM",
  },
  {
    office: "Respective Department / Program Offices",
    detail: "Advising Permissions, Prerequisite Overrides, Internship Letters & Testimonials",
    phones: ["+880 2 226603610"],
    email: "info@seu.edu.bd",
    website: "https://seu.edu.bd/programs",
    hours: "Sun – Thu · 9:00 AM – 5:00 PM",
  },
  {
    office: "SEU Central Library",
    detail: "Library Card Activation, Book Borrowing, E-Journals, Research Databases & Clearance",
    email: "librarian@seu.edu.bd",
    website: "https://library.seu.edu.bd/",
    hours: "Sat – Thu · 8:30 AM – 8:00 PM",
  },
  {
    office: "Office of the Proctor",
    detail: "Campus Discipline, Student Safety, Lost & Found & Campus Welfare Support",
    phones: ["+880 2 226603610"],
    website: "https://seu.edu.bd/office-of-the-proctor",
    hours: "Sun – Thu · 9:00 AM – 5:00 PM",
  },
  {
    office: "International Affairs & Career Planning (IACP)",
    detail: "Internships, Career Fairs, Resume Guidance, Exchange Programs & Alumni Networking",
    website: "https://seu.edu.bd/office-of-the-international-affairs-career-planning",
    hours: "Sun – Thu · 9:00 AM – 5:00 PM",
  },
  {
    office: "National Emergency Service (Bangladesh)",
    detail: "Police, Fire Service, and Ambulance",
    phones: ["999"],
    hours: "24/7 Emergency",
    urgent: true,
  },
];

const PERMANENT_CAMPUS_ADDRESS = "251/A & 252, Tejgaon Industrial Area, Dhaka-1208, Bangladesh";

const OFFICIAL_SOCIALS = [
  { label: "Facebook", url: "https://www.facebook.com/seu.official.info" },
  { label: "YouTube", url: "https://www.youtube.com/@seuedubd" },
  { label: "LinkedIn", url: "https://www.linkedin.com/company/seuedubd" },
  { label: "X (Twitter)", url: "https://x.com/seuedubd" },
  { label: "Alumni Portal", url: "https://alumni.seu.edu.bd/alumni" },
  { label: "Careers", url: "https://jobs.seu.edu.bd/" },
];

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function nextCalendarDayCompact(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  return `${next.getUTCFullYear()}${String(next.getUTCMonth() + 1).padStart(2, "0")}${String(
    next.getUTCDate()
  ).padStart(2, "0")}`;
}

function expandIsoDateRange(startIso: string, endIso: string | null): string[] {
  if (!endIso || endIso <= startIso) return [startIso];
  const [sy, sm, sd] = startIso.split("-").map(Number);
  const [ey, em, ed] = endIso.split("-").map(Number);
  const startMs = Date.UTC(sy, sm - 1, sd);
  const endMs = Date.UTC(ey, em - 1, ed);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return [startIso];
  }
  const days: string[] = [];
  const maxSteps = 61;
  for (let i = 0; i < maxSteps; i++) {
    const cur = startMs + i * 86_400_000;
    if (cur > endMs) break;
    const d = new Date(cur);
    days.push(
      `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(
        d.getUTCDate()
      ).padStart(2, "0")}`
    );
  }
  return days.length > 0 ? days : [startIso];
}

function diffIsoDays(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split("-").map(Number);
  const [ty, tm, td] = toIso.split("-").map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000);
}

function formatIsoDisplay(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function escapeIcsText(raw: string): string {
  return raw
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

function exportIcsCalendar(
  events: OfficialCalendarItem[],
  year: number,
  systemLabel: string,
  semFilter: string
) {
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
    const dtEnd = nextCalendarDayCompact(ev.isoEndDate || ev.isoDate);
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
  const sysPart = systemLabel.replace(/[^a-z0-9]+/gi, "_");
  const semPart = semFilter !== "ALL" ? `_${semFilter}` : "";
  a.href = url;
  a.download = `SEU_${sysPart}${semPart}_Calendar_${year}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  toast.success(`Downloaded ${dated.length} SEU ${systemLabel} event(s) (.ics)!`);
}

function formatNoticeDate(iso: string): string {
  try {
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime()) || parsed.getUTCFullYear() < 2000) {
      return "Undated";
    }
    return parsed.toLocaleDateString("en-US", {
      timeZone: "Asia/Dhaka",
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return "Undated";
  }
}

function getNoticeDhakaIso(iso: string): string {
  try {
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime()) || parsed.getUTCFullYear() < 2000) {
      return "";
    }
    return getDhakaIsoDate(parsed);
  } catch {
    return "";
  }
}

export function SeuHubClient({
  noticesData,
  calendarData,
  campusGuide,
  initialTodayIso,
}: {
  noticesData: OfficialSeuNoticesPayload;
  calendarData: OfficialSeuCalendarPayload;
  campusGuide?: {
    places: CampusPlace[];
    clubs: SeuClubInfo[];
    faqs: SeuPolicyFaqItem[];
  };
  initialTodayIso?: string;
}) {
  const campusPlaces = campusGuide?.places ?? SEU_CAMPUS_PLACES;
  const campusClubs = campusGuide?.clubs ?? SEU_CLUBS;
  const policyFaqs = campusGuide?.faqs ?? SEU_POLICY_FAQ;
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
  const [catFilter, setCatFilter] = useState<CalendarCategoryFilter>("ALL");
  const [search, setSearch] = useState("");
  const [viewYear, setViewYear] = useState(parsedInit.year);
  const [viewMonth, setViewMonth] = useState(parsedInit.month); // 0-indexed
  const [todayIso, setTodayIso] = useState(parsedInit.iso);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Unified Campus Guide filters (Contacts, Rooms, Clubs, FAQ)
  const [contactSearch, setContactSearch] = useState("");
  const [roomSearch, setRoomSearch] = useState("");
  const [roomCategory, setRoomCategory] = useState<"All" | CampusPlace["category"]>("All");
  const [clubSearch, setClubSearch] = useState("");
  const [clubCategory, setClubCategory] = useState<"All" | SeuClubInfo["category"]>("All");
  const [faqSearch, setFaqSearch] = useState("");
  const [faqCategory, setFaqCategory] = useState<"All" | SeuPolicyFaqItem["category"]>("All");
  const [openFaqIds, setOpenFaqIds] = useState<Set<string>>(() => new Set(["drop-semester-waiver"]));

  const toggleFaq = (id: string) => {
    setOpenFaqIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const filteredContacts = useMemo(() => {
    const q = contactSearch.trim().toLowerCase();
    if (!q) return CONTACTS;
    return CONTACTS.filter(
      (c) =>
        c.office.toLowerCase().includes(q) ||
        c.detail.toLowerCase().includes(q) ||
        (c.email || "").toLowerCase().includes(q) ||
        (c.phones || []).some((p) => p.toLowerCase().includes(q))
    );
  }, [contactSearch]);

  const filteredPlaces = useMemo(() => {
    const q = roomSearch.trim().toLowerCase();
    return campusPlaces.filter((p) => {
      if (roomCategory !== "All" && p.category !== roomCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.floor.toLowerCase().includes(q) ||
        p.room.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
      );
    });
  }, [campusPlaces, roomCategory, roomSearch]);

  const filteredClubs = useMemo(() => {
    const q = clubSearch.trim().toLowerCase();
    return campusClubs.filter((c) => {
      if (clubCategory !== "All" && c.category !== clubCategory) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.shortName.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.activities.some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [campusClubs, clubCategory, clubSearch]);

  const filteredFaq = useMemo(() => {
    const q = faqSearch.trim().toLowerCase();
    return policyFaqs.filter((f) => {
      if (faqCategory !== "All" && f.category !== faqCategory) return false;
      if (!q) return true;
      return f.question.toLowerCase().includes(q) || f.answer.toLowerCase().includes(q);
    });
  }, [policyFaqs, faqCategory, faqSearch]);

  const calendarTopRef = useRef<HTMLDivElement | null>(null);

  // Read optional ?tab= query param on mount without opting out of static ISR rendering
  useEffect(() => {
    if (typeof window === "undefined") return;
    const rawTab = new URLSearchParams(window.location.search).get("tab") as HubTab | null;
    if (rawTab && VALID_TABS.has(rawTab)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setTab(rawTab);
    }
  }, []);

  useEffect(() => {
    const iso = getDhakaIsoDate();
    if (iso === parsedInit.iso) return;
    const [y, m] = iso.split("-").map(Number);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setViewYear(y);
    setViewMonth(m - 1);
    setTodayIso(iso);
  }, [parsedInit.iso]);

  const switchTab = (nextTab: HubTab) => {
    setTab(nextTab);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", nextTab);
      window.history.replaceState(null, "", url.pathname + url.search);
    }
  };

  const copyValue = async (value: string, label: string, key: string = value) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      toast.success(`Copied ${label}`);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      toast.error("Could not copy to clipboard.");
    }
  };

  const hasBiSemester = useMemo(
    () => calendarData.items.some((e) => e.system === "Bi-Semester"),
    [calendarData.items]
  );

  const systemEvents = useMemo(
    () => calendarData.items.filter((e) => e.system === systemFilter),
    [calendarData.items, systemFilter]
  );

  const filteredEvents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return systemEvents.filter((m) => {
      if (semFilter !== "ALL" && m.semester !== semFilter) return false;
      if (catFilter !== "ALL" && m.category !== catFilter) return false;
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
  }, [systemEvents, semFilter, catFilter, search]);

  // Expand multi-day milestones (e.g., Dec 07 - 19 Midterm Exams, Eid Holidays) across every active day
  const eventsByDate = useMemo(() => {
    const map = new Map<string, OfficialCalendarItem[]>();
    const source = semFilter === "ALL" && catFilter === "ALL" && !search.trim()
      ? systemEvents
      : filteredEvents;
    for (const ev of source) {
      if (!ev.isoDate) continue;
      const days = expandIsoDateRange(ev.isoDate, ev.isoEndDate);
      for (const iso of days) {
        const list = map.get(iso) ?? [];
        if (!list.some((existing) => existing.id === ev.id)) {
          list.push(ev);
        }
        map.set(iso, list);
      }
    }
    return map;
  }, [systemEvents, filteredEvents, semFilter, catFilter, search]);

  // Next 3 ongoing or upcoming milestones relative to Asia/Dhaka today
  const upcomingMilestones = useMemo(() => {
    if (!todayIso) return [];
    return systemEvents
      .filter((ev) => {
        if (!ev.isoDate) return false;
        const end = ev.isoEndDate || ev.isoDate;
        return end >= todayIso;
      })
      .slice(0, 3);
  }, [systemEvents, todayIso]);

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

  const datedFilteredEvents = useMemo(
    () => filteredEvents.filter((e) => Boolean(e.isoDate)),
    [filteredEvents]
  );

  const exportYear = useMemo(() => {
    const firstIso = datedFilteredEvents[0]?.isoDate;
    const parsedYear = firstIso ? Number(firstIso.slice(0, 4)) : NaN;
    return Number.isFinite(parsedYear) && parsedYear >= 2000 ? parsedYear : viewYear;
  }, [datedFilteredEvents, viewYear]);

  const selectedDayEvents = selectedDate ? eventsByDate.get(selectedDate) ?? [] : [];

  const jumpToMilestone = (ev: OfficialCalendarItem, scrollToGrid = true) => {
    if (!ev.isoDate) return;
    // Clear conflicting filters if the clicked milestone is currently filtered out
    if (!filteredEvents.some((item) => item.id === ev.id)) {
      if (semFilter !== "ALL" && ev.semester !== semFilter) setSemFilter("ALL");
      if (catFilter !== "ALL" && ev.category !== catFilter) setCatFilter("ALL");
      if (search.trim()) setSearch("");
    }
    // If today is inside an ongoing multi-day event, land on today; otherwise land on its start date
    const targetIso =
      todayIso && ev.isoEndDate && todayIso >= ev.isoDate && todayIso <= ev.isoEndDate
        ? todayIso
        : ev.isoDate;
    const [y, mo] = targetIso.split("-").map(Number);
    setViewYear(y);
    setViewMonth(mo - 1);
    setSelectedDate(targetIso);
    if (scrollToGrid) {
      calendarTopRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  };

  const handleSemesterFilter = (nextSem: string) => {
    setSemFilter(nextSem);
    if (nextSem === "ALL") return;
    const semEvents = systemEvents.filter((e) => e.semester === nextSem && e.isoDate);
    if (semEvents.length === 0) return;
    const curPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}`;
    const hasCurrentMonth = semEvents.some((e) =>
      expandIsoDateRange(e.isoDate!, e.isoEndDate).some((d) => d.startsWith(curPrefix))
    );
    if (!hasCurrentMonth) {
      const target =
        semEvents.find((e) => todayIso && (e.isoEndDate || e.isoDate!) >= todayIso) ?? semEvents[0];
      if (target?.isoDate) {
        const [y, mo] = target.isoDate.split("-").map(Number);
        setViewYear(y);
        setViewMonth(mo - 1);
        setSelectedDate(null);
      }
    }
  };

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
  const hasCalendarFilters = semFilter !== "ALL" || catFilter !== "ALL" || search.trim() !== "";
  const hasOfficialNotices =
    noticesData.isLive ||
    noticesData.dataSource === "database" ||
    noticesData.dataSource === "snapshot";
  const hasOfficialCalendar =
    calendarData.isLive ||
    calendarData.dataSource === "database" ||
    calendarData.dataSource === "snapshot";
  const hasOfficialData = hasOfficialNotices || hasOfficialCalendar;
  const latestSyncedAt = hasOfficialNotices ? noticesData.syncedAt : calendarData.syncedAt;

  const getTimingBadge = (ev: OfficialCalendarItem): { label: string; tone: string } | null => {
    if (!todayIso || !ev.isoDate) return null;
    const end = ev.isoEndDate || ev.isoDate;
    if (todayIso >= ev.isoDate && todayIso <= end) {
      return {
        label: ev.isoEndDate ? "Ongoing" : "Today",
        tone: ev.critical
          ? "bg-danger/15 text-danger border border-danger/30"
          : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30",
      };
    }
    const diff = diffIsoDays(todayIso, ev.isoDate);
    if (diff === 1) {
      return {
        label: "Tomorrow",
        tone: "bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30",
      };
    }
    if (diff > 1 && diff <= 30) {
      return {
        label: `In ${diff} days`,
        tone: "bg-bg-dark/60 text-text-secondary border border-border",
      };
    }
    return null;
  };

  return (
    <div className="space-y-5 max-w-5xl mx-auto">
      <StudioPageHeader
        routePath="/tools/seu-hub"
        icon={<Compass className="w-5 h-5" />}
        iconAccent="from-amber-400 to-amber-500"
        title="SEU Quick Hub & Campus Guide"
        subtitle="Auto-synced official notices, academic calendars (.ics export), portals, contacts, Tejgaon campus rooms, prayer times, student clubs, and SEU policy FAQ in one hub."
        actions={
          hasOfficialData ? (
            <a
              href="https://seu.edu.bd/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-500/20 transition-colors whitespace-nowrap font-mono tabular-nums"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span className="font-sans">
                {noticesData.isLive || calendarData.isLive
                  ? "Live from seu.edu.bd"
                  : "Synced from seu.edu.bd"}
              </span>
              · {formatNoticeDate(latestSyncedAt)}
              <ExternalLink className="w-3 h-3" />
            </a>
          ) : undefined
        }
      />

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="SEU Quick Hub sections"
        className="studio-card p-1.5 flex flex-wrap gap-1"
      >
        {(
          [
            { key: "notices", label: `Notices (${noticesData.items.length})`, icon: Bell },
            { key: "calendar", label: "Calendar", icon: Calendar },
            { key: "portals", label: "Portals", icon: Globe },
            { key: "contacts", label: `Contacts (${CONTACTS.length})`, icon: Phone },
            { key: "campus", label: "Campus & Rooms", icon: Building2 },
            { key: "clubs", label: `Clubs (${campusClubs.length})`, icon: Users },
            { key: "faq", label: `Policy FAQ (${policyFaqs.length})`, icon: HelpCircle },
          ] as const
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={tab === item.key}
            onClick={() => switchTab(item.key)}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors flex-1 sm:flex-initial min-w-[110px] sm:min-w-0 ${
              tab === item.key
                ? "bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 shadow-sm"
                : "text-text-secondary hover:text-text-primary hover:bg-bg-subtle"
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
          <StudioToolbar className="justify-between">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={noticeSearch}
                onChange={(e) => {
                  setNoticeSearch(e.target.value);
                  setNoticeLimit(16);
                }}
                placeholder="Search official notices, exams, payment deadlines, holidays..."
                className="studio-input w-full pl-9 pr-9 py-2 text-base sm:text-sm"
              />
              {noticeSearch && (
                <button
                  type="button"
                  onClick={() => {
                    setNoticeSearch("");
                    setNoticeLimit(16);
                  }}
                  aria-label="Clear notice search"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-text-muted hover:text-text-primary transition-colors"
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
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors font-mono tabular-nums ${
                    noticeCategory === f.key
                      ? "bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 border-amber-400 shadow-sm"
                      : "border-border/80 bg-bg-sidebar/40 text-text-secondary hover:text-text-primary hover:border-border-hover"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </StudioToolbar>

          {filteredNotices.length === 0 ? (
            <StudioEmptyState
              icon={<Bell className="w-6 h-6" />}
              iconAccent="from-amber-400 to-amber-500"
              title={
                hasOfficialNotices
                  ? "No official notices match your search"
                  : "Official seu.edu.bd notice feed is temporarily unreachable"
              }
              description="Try clearing your search or category filter, or open the official Southeast University portal directly."
              action={
                <div className="flex flex-wrap items-center justify-center gap-3">
                  {(noticeSearch || noticeCategory !== "ALL") && (
                    <button
                      type="button"
                      onClick={() => {
                        setNoticeSearch("");
                        setNoticeCategory("ALL");
                        setNoticeLimit(16);
                      }}
                      className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold hover:opacity-95 transition-opacity"
                    >
                      Clear Search &amp; Filters
                    </button>
                  )}
                  <a
                    href="https://seu.edu.bd/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline"
                  >
                    Open seu.edu.bd directly <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              }
            />
          ) : (
            <div className="space-y-3">
              {(noticeSearch.trim() || noticeCategory !== "ALL") && (
                <p className="text-xs text-text-muted px-1 font-mono tabular-nums">
                  Showing {Math.min(noticeLimit, filteredNotices.length)} of{" "}
                  {filteredNotices.length} matching post{filteredNotices.length === 1 ? "" : "s"}
                </p>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {filteredNotices.slice(0, noticeLimit).map((item) => {
                  const isNotice = item.category === "Notice";
                  const noticeIso = getNoticeDhakaIso(item.publishedAt);
                  const ageDays = todayIso && noticeIso ? diffIsoDays(noticeIso, todayIso) : 999;
                  const isRecent = ageDays >= 0 && ageDays <= 7;

                  return (
                    <a
                      key={item.id}
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="studio-card p-4 flex flex-col justify-between gap-2.5 group"
                    >
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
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
                            {isRecent && (
                              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                                {ageDays === 0 ? "Today" : "New"}
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] font-mono tabular-nums text-text-muted">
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
                    className="px-4 py-2 rounded-xl bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-primary transition-colors font-mono tabular-nums"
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
          <div className="flex flex-wrap items-center justify-between gap-3">
            {hasBiSemester ? (
              <div className="flex flex-wrap rounded-xl border border-border/80 bg-bg-card p-1 gap-1">
                {(["Trimester", "Bi-Semester"] as const).map((sys) => (
                  <button
                    key={sys}
                    type="button"
                    onClick={() => {
                      setSystemFilter(sys);
                      setSemFilter("ALL");
                      setCatFilter("ALL");
                      setSelectedDate(null);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      systemFilter === sys
                        ? "bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 shadow-sm"
                        : "text-text-secondary hover:text-text-primary"
                    }`}
                  >
                    {sys === "Trimester"
                      ? "Trimester (Eng / BBA / Arts)"
                      : "Bi-Semester (Pharmacy & Law)"}
                  </button>
                ))}
              </div>
            ) : (
              <span className="text-xs font-semibold text-text-secondary">
                SEU Trimester Academic Calendar
              </span>
            )}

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

          {/* Upcoming / Ongoing Highlight Strip */}
          {upcomingMilestones.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-text-muted px-0.5">
                Next Up · {systemFilter} Schedule
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {upcomingMilestones.map((ev) => {
                  const badge = getTimingBadge(ev);
                  return (
                    <button
                      key={`upcoming-${ev.id}`}
                      type="button"
                      onClick={() => jumpToMilestone(ev, false)}
                      className={`text-left studio-card p-3.5 border-l-4 transition-colors space-y-1.5 ${
                        ev.critical
                          ? "border-l-danger"
                          : ev.category === "Holiday"
                            ? "border-l-success"
                            : "border-l-accent"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase text-accent truncate">
                          {ev.semesterLabel} · {ev.category}
                        </span>
                        {badge && (
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap flex-shrink-0 ${badge.tone}`}
                          >
                            {badge.label}
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-semibold text-text-primary line-clamp-2 leading-snug">
                        {ev.title}
                      </p>
                      <p className="text-[11px] font-mono tabular-nums text-text-muted">
                        {ev.dateLabel}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div
            ref={calendarTopRef}
            className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start scroll-mt-24"
          >
            {/* Monthly Grid */}
            <div className="md:col-span-7 studio-card p-4 sm:p-5 space-y-4 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="min-w-0 text-sm sm:text-base font-bold text-text-primary">
                  {monthHeading}
                </h2>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <button
                    type="button"
                    onClick={goToday}
                    className="px-2.5 py-1 rounded-lg border border-border/80 bg-bg-sidebar/40 text-[11px] font-semibold text-text-secondary hover:text-accent hover:border-accent transition-colors"
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={goPrevMonth}
                    aria-label="Previous month"
                    className="p-1.5 rounded-lg border border-border/80 bg-bg-sidebar/40 text-text-muted hover:text-text-primary transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={goNextMonth}
                    aria-label="Next month"
                    className="p-1.5 rounded-lg border border-border/80 bg-bg-sidebar/40 text-text-muted hover:text-text-primary transition-colors"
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
                  const hasAcademic = dayEvents.some(
                    (e) => !e.critical && e.category !== "Holiday"
                  );

                  return (
                    <button
                      key={cell.iso}
                      type="button"
                      onClick={() => setSelectedDate(cell.iso)}
                      aria-label={`${cell.iso}${dayEvents.length > 0 ? `, ${dayEvents.length} event${dayEvents.length > 1 ? "s" : ""}` : ""}`}
                      aria-pressed={isSelected}
                      className={`h-10 sm:h-11 md:aspect-square md:h-auto md:max-h-14 rounded-xl flex flex-col items-center justify-center gap-0.5 text-xs font-mono tabular-nums transition-colors border ${
                        isSelected
                          ? "bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 border-amber-400 font-bold shadow-sm"
                          : isToday
                            ? "border-accent/70 bg-accent/15 text-accent font-bold"
                            : dayEvents.length > 0
                              ? "border-border/80 bg-bg-sidebar/60 text-text-primary hover:border-accent/50 font-semibold"
                              : "border-transparent text-text-secondary hover:bg-bg-card-hover"
                      }`}
                    >
                      <span>{cell.day}</span>
                      {dayEvents.length > 0 && (
                        <span className="flex gap-0.5">
                          {hasCritical && (
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                isSelected ? "bg-slate-950" : "bg-danger"
                              }`}
                            />
                          )}
                          {hasAcademic && (
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                isSelected ? "bg-slate-950" : "bg-accent"
                              }`}
                            />
                          )}
                          {hasHoliday && (
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                isSelected ? "bg-slate-950" : "bg-success"
                              }`}
                            />
                          )}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-border/80 text-[11px] text-text-muted">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-danger" /> Exam / Tuition / Deadline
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
                  disabled={datedFilteredEvents.length === 0}
                  onClick={() =>
                    exportIcsCalendar(datedFilteredEvents, exportYear, systemFilter, semFilter)
                  }
                  className="inline-flex items-center gap-1 text-accent font-semibold hover:underline disabled:opacity-40 disabled:no-underline font-mono tabular-nums"
                >
                  <Download className="w-3.5 h-3.5" /> Export .ics ({datedFilteredEvents.length})
                </button>
              </div>
            </div>

            {/* Selected Day + Filters */}
            <div className="md:col-span-5 space-y-4 min-w-0">
              {selectedDate && (
                <div className="studio-card p-4 border-accent/40 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-accent">
                      {formatIsoDisplay(selectedDate)}
                    </p>
                    <button
                      type="button"
                      onClick={() => setSelectedDate(null)}
                      aria-label="Clear selected date"
                      className="p-1 rounded-lg text-text-muted hover:text-text-primary transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {selectedDayEvents.length === 0 ? (
                    <p className="text-xs text-text-secondary">
                      No scheduled SEU milestone on this date. Check the{" "}
                      <button
                        type="button"
                        onClick={() => switchTab("notices")}
                        className="text-accent underline font-semibold"
                      >
                        Live Notices
                      </button>{" "}
                      tab for recent circulars.
                    </p>
                  ) : (
                    selectedDayEvents.map((ev) => (
                      <div
                        key={ev.id}
                        className="p-2.5 rounded-xl bg-bg-sidebar/50 border border-border/80 space-y-0.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="text-[10px] font-bold uppercase text-accent">
                            {ev.semesterLabel} · {ev.category}
                          </span>
                          {ev.isoEndDate && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-accent/15 text-accent">
                              Multi-day
                            </span>
                          )}
                        </div>
                        <p className="text-sm font-semibold text-text-primary">{ev.title}</p>
                        <p className="text-[11px] font-mono tabular-nums text-text-muted">
                          {ev.dateLabel}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              )}

              <div className="studio-card p-4 space-y-3">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search deadlines, exams, holidays..."
                    className="studio-input w-full pl-8 pr-8 py-2 text-base sm:text-xs"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch("")}
                      aria-label="Clear calendar search"
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded text-text-muted hover:text-text-primary transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Term Filter */}
                <div className="space-y-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
                    Term
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {(systemFilter === "Bi-Semester"
                      ? ["ALL", "Spring", "Fall"]
                      : ["ALL", "Spring", "Summer", "Fall"]
                    ).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => handleSemesterFilter(s)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                          semFilter === s
                            ? "bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 border-amber-400 font-semibold shadow-sm"
                            : "border-border/80 bg-bg-sidebar/40 text-text-muted hover:text-text-primary"
                        }`}
                      >
                        {s === "ALL" ? "All Terms" : s}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Category Filter */}
                <div className="space-y-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
                    Category
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {(["ALL", "Exam", "Payment", "Academic", "Holiday"] as const).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCatFilter(cat)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                          catFilter === cat
                            ? "bg-accent/15 border-accent text-accent font-semibold"
                            : "border-border/80 bg-bg-sidebar/40 text-text-muted hover:text-text-primary"
                        }`}
                      >
                        {cat === "ALL" ? "All Types" : cat}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/80 text-[11px] text-text-muted font-mono tabular-nums">
                  <span>
                    Showing {filteredEvents.length} of {systemEvents.length} milestones
                  </span>
                  {hasCalendarFilters && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearch("");
                        setSemFilter("ALL");
                        setCatFilter("ALL");
                      }}
                      className="text-accent font-sans font-semibold hover:underline"
                    >
                      Reset
                    </button>
                  )}
                </div>

                <p className="text-[11px] text-text-muted">
                  {hasOfficialCalendar
                    ? `Official SEU ${systemFilter} Academic Calendar synced from seu.edu.bd (lunar holidays subject to moon sighting).`
                    : `Indicative SEU trimester milestones for ${viewYear}. Live feed will auto-refresh when seu.edu.bd is reachable.`}
                </p>
              </div>
            </div>
          </div>

          {/* Full Chronological Milestone List */}
          {filteredEvents.length === 0 ? (
            <StudioEmptyState
              icon={<Calendar className="w-6 h-6" />}
              iconAccent="from-amber-400 to-amber-500"
              title="No matching calendar milestones"
              description="Try clearing your search text or selecting All Terms & All Types."
              action={
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setSemFilter("ALL");
                    setCatFilter("ALL");
                  }}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold hover:opacity-95 transition-opacity"
                >
                  Clear Filters
                </button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filteredEvents.map((m) => {
                const badge = getTimingBadge(m);
                const isSelectedEvent =
                  Boolean(selectedDate && m.isoDate) &&
                  selectedDate! >= m.isoDate! &&
                  selectedDate! <= (m.isoEndDate || m.isoDate!);

                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => jumpToMilestone(m, true)}
                    className={`text-left studio-card p-4 border-l-4 transition-colors ${
                      m.critical
                        ? "border-l-danger"
                        : m.category === "Holiday"
                          ? "border-l-success"
                          : "border-l-accent"
                    } ${isSelectedEvent ? "ring-1 ring-accent" : ""}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-accent">
                        {m.semesterLabel} · {m.category}
                      </span>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        {badge && (
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap ${badge.tone}`}
                          >
                            {badge.label}
                          </span>
                        )}
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-mono tabular-nums px-2 py-0.5 rounded-full whitespace-nowrap ${
                            m.critical
                              ? "bg-danger/15 text-danger"
                              : "bg-bg-sidebar/60 border border-border/60 text-text-secondary"
                          }`}
                        >
                          <Clock className="w-3 h-3" /> {m.dateLabel}
                        </span>
                      </div>
                    </div>
                    <p className="text-sm font-medium text-text-primary">{m.title}</p>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Verified Official Portals & Links */}
      {tab === "portals" && (
        <div className="space-y-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-text-muted font-mono tabular-nums">
                Official Southeast University Portals ({OFFICIAL_PORTALS.length})
              </h2>
              <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
                All links verified live
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {OFFICIAL_PORTALS.map((portal) => (
                <a
                  key={portal.name}
                  href={portal.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="studio-card p-5 flex items-start justify-between gap-3 group"
                >
                  <div className="space-y-1.5 min-w-0">
                    <span className="inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-primary/15 text-accent">
                      {portal.tag}
                    </span>
                    <h3 className="text-base font-semibold text-text-primary group-hover:text-accent transition-colors">
                      {portal.name}
                    </h3>
                    <p className="text-xs text-text-secondary leading-relaxed">{portal.desc}</p>
                  </div>
                  <ExternalLink className="w-4 h-4 text-text-muted group-hover:text-accent transition-colors flex-shrink-0 mt-1" />
                </a>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-text-muted">
              SEU Companion Quick Tools (Free · No Sign-In)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {COMPANION_SHORTCUTS.map((tool) => (
                <Link
                  key={tool.name}
                  href={tool.url}
                  className="studio-card p-5 flex items-start justify-between gap-3 group"
                >
                  <div className="space-y-1.5 min-w-0">
                    <span className="inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-accent/15 text-accent">
                      {tool.tag}
                    </span>
                    <h3 className="text-base font-semibold text-text-primary group-hover:text-accent transition-colors">
                      {tool.name}
                    </h3>
                    <p className="text-xs text-text-secondary leading-relaxed">{tool.desc}</p>
                  </div>
                  <tool.icon className="w-5 h-5 text-accent flex-shrink-0 mt-1" />
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: Official SEU Contacts */}
      {tab === "contacts" && (
        <div className="space-y-4">
          <StudioToolbar>
            <div className="relative flex-1 w-full">
              <Search className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={contactSearch}
                onChange={(e) => setContactSearch(e.target.value)}
                placeholder="Search office, department, email, or phone (e.g. Registrar, IT, Accounts, IACP)..."
                className="studio-input w-full pl-10 pr-10 py-2 text-base sm:text-sm"
              />
              {contactSearch && (
                <button
                  type="button"
                  onClick={() => setContactSearch("")}
                  aria-label="Clear contact search"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-text-muted hover:text-text-primary transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </StudioToolbar>

          {filteredContacts.length === 0 ? (
            <StudioEmptyState
              icon={<Phone className="w-6 h-6" />}
              iconAccent="from-amber-400 to-amber-500"
              title={`No offices match "${contactSearch.trim()}"`}
              description="Try searching by office name like Registrar, IT, Accounts, Library, or Proctor."
              action={
                <button
                  type="button"
                  onClick={() => setContactSearch("")}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold hover:opacity-95 transition-opacity"
                >
                  Clear Search
                </button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {filteredContacts.map((c) => {
                const emailCopyKey = c.email ? `${c.office}-${c.email}` : "";
                return (
                  <div
                    key={c.office}
                    className={`studio-card p-5 space-y-3 ${c.urgent ? "border-danger/40" : ""}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold text-text-primary">{c.office}</h3>
                      {c.urgent && <ShieldAlert className="w-4 h-4 text-danger flex-shrink-0" />}
                    </div>
                    <p className="text-xs text-text-secondary">{c.detail}</p>

                    <div className="space-y-2 pt-0.5 text-xs">
                      {c.phones?.map((phone) => {
                        const phoneCopyKey = `${c.office}-${phone}`;
                        return (
                          <div key={phone} className="flex items-center justify-between gap-2">
                            <a
                              href={`tel:${phone.replace(/[^+\d]/g, "")}`}
                              className="inline-flex items-center gap-1.5 font-mono tabular-nums font-semibold text-accent hover:underline"
                            >
                              <Phone className="w-3.5 h-3.5 flex-shrink-0" /> {phone}
                            </a>
                            <button
                              type="button"
                              onClick={() => copyValue(phone, phone, phoneCopyKey)}
                              aria-label={`Copy ${phone}`}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-border/80 bg-bg-sidebar/40 text-[10px] font-semibold text-text-muted hover:text-text-primary hover:border-accent/50 transition-colors"
                            >
                              {copiedKey === phoneCopyKey ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-500" /> Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" /> Copy
                                </>
                              )}
                            </button>
                          </div>
                        );
                      })}

                      {c.email && (
                        <div className="flex items-center justify-between gap-2">
                          <a
                            href={`mailto:${c.email}`}
                            className="inline-flex items-center gap-1.5 font-mono font-medium text-accent hover:underline break-all"
                          >
                            <Mail className="w-3.5 h-3.5 flex-shrink-0" /> {c.email}
                          </a>
                          <button
                            type="button"
                            onClick={() => copyValue(c.email!, c.email!, emailCopyKey)}
                            aria-label={`Copy ${c.email}`}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-border/80 bg-bg-sidebar/40 text-[10px] font-semibold text-text-muted hover:text-text-primary hover:border-accent/50 transition-colors flex-shrink-0"
                          >
                            {copiedKey === emailCopyKey ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-500" /> Copied
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" /> Copy
                              </>
                            )}
                          </button>
                        </div>
                      )}

                      {c.website && (
                        <div>
                          <a
                            href={c.website}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-text-secondary hover:text-accent transition-colors"
                          >
                            Official Office Page <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      )}
                    </div>

                    <p className="text-[11px] text-text-muted pt-2 border-t border-border/80">
                      {c.hours}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
          <p className="text-[11px] text-text-muted text-center">
            Contact numbers &amp; emails verified against{" "}
            <a
              href="https://seu.edu.bd/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent hover:underline"
            >
              seu.edu.bd
            </a>{" "}
            and{" "}
            <a
              href="https://admission.seu.edu.bd/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent hover:underline"
            >
              admission.seu.edu.bd
            </a>
            .
          </p>
        </div>
      )}

      {/* Tab 5: Campus Info */}
      {tab === "campus" && (
        <div className="space-y-4">
          <div className="studio-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-accent/15 text-accent flex items-center justify-center flex-shrink-0">
                <MapPin className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-text-primary">
                  Southeast University — Permanent Campus
                </h2>
                <p className="text-xs text-text-secondary mt-0.5">{PERMANENT_CAMPUS_ADDRESS}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto flex-shrink-0">
              <button
                type="button"
                onClick={() => copyValue(PERMANENT_CAMPUS_ADDRESS, "campus address")}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-bg-card hover:border-border-hover text-xs font-semibold text-text-primary whitespace-nowrap transition-colors"
              >
                {copiedKey === PERMANENT_CAMPUS_ADDRESS ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-500" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" /> Copy Address
                  </>
                )}
              </button>
              <a
                href="https://www.google.com/maps/search/?api=1&query=23.7693568,90.4048154"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold hover:opacity-95 transition-opacity whitespace-nowrap"
              >
                <MapPin className="w-3.5 h-3.5" /> Open in Google Maps
              </a>
            </div>
          </div>

          <PrayerTimesCard compact />

          {/* Searchable Permanent Campus Floor & Room Directory */}
          <div className="space-y-3">
            <StudioToolbar className="flex-col sm:flex-col items-stretch sm:items-stretch gap-3 p-3.5 sm:p-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div>
                  <h3 className="text-sm font-bold text-text-primary">
                    Tejgaon Campus Floor &amp; Room Directory ({filteredPlaces.length})
                  </h3>
                  <p className="text-xs text-text-muted font-mono tabular-nums">
                    GPS: 23.7694° N, 90.4048° E (Near Nabisco / Love Road, Tejgaon)
                  </p>
                </div>
                <div className="relative sm:w-64">
                  <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={roomSearch}
                    onChange={(e) => setRoomSearch(e.target.value)}
                    placeholder="Find room, floor, lab, office..."
                    className="studio-input w-full pl-8 pr-8 py-2 text-base sm:text-xs"
                  />
                  {roomSearch && (
                    <button
                      type="button"
                      onClick={() => setRoomSearch("")}
                      aria-label="Clear room search"
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded text-text-muted hover:text-text-primary transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 pt-1 border-t border-border/60">
                {(
                  [
                    "All",
                    "Administration",
                    "Student Facilities",
                    "Academic & Labs",
                    "Support",
                  ] as const
                ).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setRoomCategory(cat)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                      roomCategory === cat
                        ? "bg-accent/15 text-accent border-accent/40"
                        : "border-border/80 bg-bg-sidebar/40 text-text-secondary hover:text-text-primary hover:border-border-hover"
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </StudioToolbar>

            {filteredPlaces.length === 0 ? (
              <StudioEmptyState
                icon={<Building2 className="w-6 h-6" />}
                iconAccent="from-amber-400 to-amber-500"
                title="No campus rooms or facilities match your filter"
                description="Try clearing your search or selecting All categories."
                action={
                  <button
                    type="button"
                    onClick={() => {
                      setRoomSearch("");
                      setRoomCategory("All");
                    }}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold hover:opacity-95 transition-opacity"
                  >
                    Clear Filters
                  </button>
                }
              />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {filteredPlaces.map((place) => (
                  <div key={place.id} className="studio-card p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-sm font-bold text-text-primary">{place.name}</h4>
                      <span className="px-2 py-0.5 rounded-md bg-sky-500/12 text-sky-700 dark:text-sky-300 text-[10px] font-semibold whitespace-nowrap">
                        {place.category}
                      </span>
                    </div>
                    <p className="text-xs text-accent font-semibold flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 flex-shrink-0" />
                      {place.floor} · {place.room}
                    </p>
                    <p className="text-xs text-text-secondary leading-relaxed">
                      {place.description}
                    </p>
                    {place.hours && (
                      <p className="text-[11px] text-text-muted flex items-center gap-1 pt-0.5 font-mono">
                        <Clock className="w-3 h-3" /> {place.hours}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="studio-card p-4 sm:p-5 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-text-muted">
              Official SEU Channels &amp; Community Links
            </h3>
            <div className="flex flex-wrap gap-2">
              {OFFICIAL_SOCIALS.map((social) => (
                <a
                  key={social.label}
                  href={social.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border/80 bg-bg-sidebar/40 hover:border-accent text-xs font-semibold text-text-primary hover:text-accent transition-colors"
                >
                  {social.label}
                  <ExternalLink className="w-3 h-3" />
                </a>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tab 6: SEU Student Clubs */}
      {tab === "clubs" && (
        <div className="space-y-4">
          <StudioToolbar className="justify-between">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  "All",
                  "Tech & Engineering",
                  "Culture & Debate",
                  "Sports & Welfare",
                  "Business & Law",
                ] as const
              ).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setClubCategory(cat)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                    clubCategory === cat
                      ? "bg-accent/15 text-accent border-accent/40"
                      : "border-border/80 bg-bg-sidebar/40 text-text-secondary hover:text-text-primary hover:border-border-hover"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="relative sm:w-64">
              <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={clubSearch}
                onChange={(e) => setClubSearch(e.target.value)}
                placeholder="Search clubs or activities..."
                className="studio-input w-full pl-8 pr-8 py-2 text-base sm:text-xs"
              />
              {clubSearch && (
                <button
                  type="button"
                  onClick={() => setClubSearch("")}
                  aria-label="Clear club search"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded text-text-muted hover:text-text-primary transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </StudioToolbar>

          {filteredClubs.length === 0 ? (
            <StudioEmptyState
              icon={<Users className="w-6 h-6" />}
              iconAccent="from-amber-400 to-amber-500"
              title="No student clubs match your search"
              description="Try clearing your search or choosing All club categories."
              action={
                <button
                  type="button"
                  onClick={() => {
                    setClubSearch("");
                    setClubCategory("All");
                  }}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold hover:opacity-95 transition-opacity"
                >
                  Clear Filters
                </button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredClubs.map((club) => (
                <div
                  key={club.id}
                  className="studio-card p-4 sm:p-5 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary-light to-amber-500 text-white font-bold text-xs flex items-center justify-center flex-shrink-0 shadow-sm">
                        {club.badge}
                      </div>
                      <span className="studio-pill text-[10px]">{club.category}</span>
                    </div>
                    <h3 className="text-sm sm:text-base font-bold text-text-primary leading-snug">
                      {club.name}
                    </h3>
                    <p className="text-xs text-text-secondary leading-relaxed">
                      {club.description}
                    </p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {club.activities.map((act) => (
                        <span
                          key={act}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-accent/10 text-accent text-[10px] font-medium"
                        >
                          <Sparkles className="w-2.5 h-2.5" /> {act}
                        </span>
                      ))}
                    </div>
                  </div>

                  {(club.facebookUrl || club.websiteUrl) && (
                    <div className="pt-2.5 border-t border-border/80 flex items-center gap-2">
                      {club.facebookUrl && (
                        <a
                          href={club.facebookUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
                        >
                          Official Facebook Page <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      {club.websiteUrl && (
                        <a
                          href={club.websiteUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
                        >
                          Website <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 7: SEU Policy FAQ */}
      {tab === "faq" && (
        <div className="space-y-4">
          <StudioToolbar className="justify-between">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  "All",
                  "Waivers & Tuition",
                  "Registration & Drop",
                  "Exams & Grading",
                  "Campus & Records",
                ] as const
              ).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFaqCategory(cat)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                    faqCategory === cat
                      ? "bg-accent/15 text-accent border-accent/40"
                      : "border-border/80 bg-bg-sidebar/40 text-text-secondary hover:text-text-primary hover:border-border-hover"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="relative sm:w-64">
              <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={faqSearch}
                onChange={(e) => setFaqSearch(e.target.value)}
                placeholder="Search waiver, drop, retake, exam..."
                className="studio-input w-full pl-8 pr-8 py-2 text-base sm:text-xs"
              />
              {faqSearch && (
                <button
                  type="button"
                  onClick={() => setFaqSearch("")}
                  aria-label="Clear FAQ search"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded text-text-muted hover:text-text-primary transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </StudioToolbar>

          {filteredFaq.length === 0 ? (
            <StudioEmptyState
              icon={<HelpCircle className="w-6 h-6" />}
              iconAccent="from-amber-400 to-amber-500"
              title="No policy answers match your filter"
              description="Try clearing your search or choosing All FAQ categories."
              action={
                <button
                  type="button"
                  onClick={() => {
                    setFaqSearch("");
                    setFaqCategory("All");
                  }}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold hover:opacity-95 transition-opacity"
                >
                  Clear Filters
                </button>
              }
            />
          ) : (
            <div className="space-y-2.5">
              {filteredFaq.map((item) => {
                const isOpen = openFaqIds.has(item.id);
                return (
                  <div key={item.id} className="studio-card overflow-hidden">
                    <button
                      type="button"
                      onClick={() => toggleFaq(item.id)}
                      aria-expanded={isOpen}
                      className="w-full text-left p-4 flex items-center justify-between gap-3 hover:bg-bg-card-hover/50 transition-colors"
                    >
                      <div className="min-w-0">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-accent">
                          {item.category}
                        </span>
                        <h3 className="text-sm font-bold text-text-primary mt-0.5">
                          {item.question}
                        </h3>
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 text-text-muted flex-shrink-0 transition-transform duration-150 ${
                          isOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-4 pb-4 pt-2 text-xs sm:text-sm text-text-secondary leading-relaxed border-t border-border/80 bg-bg-sidebar/30">
                        {item.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
