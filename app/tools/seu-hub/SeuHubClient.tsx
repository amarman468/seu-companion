"use client";

import { useState } from "react";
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
} from "lucide-react";

type HubTab = "calendar" | "portals" | "contacts" | "campus";

const ACADEMIC_MILESTONES = [
  { semester: "Spring", date: "Jan – Feb", details: "Course Advising, Registration & Classes Begin", critical: false },
  { semester: "Spring", date: "Mid Feb", details: "1st Installment Tuition Payment Deadline (40%)", critical: true },
  { semester: "Spring", date: "Early Mar", details: "Midterm Examinations & 2nd Installment (30%)", critical: true },
  { semester: "Spring", date: "Mid Apr", details: "Final Examinations & 3rd Installment Clearance", critical: true },
  { semester: "Summer", date: "May – Jun", details: "Summer Course Advising & Classes Begin", critical: false },
  { semester: "Summer", date: "Mid Jun", details: "1st Installment Tuition Payment Deadline (40%)", critical: true },
  { semester: "Summer", date: "Mid Jul", details: "Midterm Examinations & 2nd Installment (30%)", critical: true },
  { semester: "Summer", date: "Late Aug", details: "Final Examinations & Grade Submission", critical: true },
  { semester: "Fall", date: "Sep – Oct", details: "Fall Course Advising, Registration & Classes Begin", critical: false },
  { semester: "Fall", date: "Mid Oct", details: "1st Installment Tuition Payment Deadline (40%)", critical: true },
  { semester: "Fall", date: "Early Nov", details: "Midterm Examinations & 2nd Installment (30%)", critical: true },
  { semester: "Fall", date: "Mid Dec", details: "Final Examinations & Semester Closing", critical: true },
];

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
    name: "SEU Companion Live Bus Tracker",
    desc: "Real-time GPS tracking and route schedules for Tejgaon permanent campus",
    url: "/dashboard/bus",
    tag: "Internal",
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
  { title: "Student Shuttle Network", desc: "6+ Dhaka shuttle routes connecting Azimpur, Mirpur, Uttara, Tongi, and Signboard to Tejgaon" },
  { title: "Prayer Room & Cafeteria", desc: "Dedicated prayer facilities and multi-floor student cafeteria on campus" },
];

export function SeuHubClient() {
  const [tab, setTab] = useState<HubTab>("calendar");
  const [semFilter, setSemFilter] = useState("ALL");

  const filteredMilestones = ACADEMIC_MILESTONES.filter(
    (m) => semFilter === "ALL" || m.semester === semFilter
  );

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div>
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-accent mb-2">
          <Compass className="w-3.5 h-3.5" /> Official Southeast University Reference Hub
        </span>
        <h1 className="text-2xl sm:text-4xl font-bold">SEU Quick Hub</h1>
        <p className="text-sm text-text-secondary mt-1">
          Academic calendar milestones, official UMS/Library links, department contacts, and Tejgaon
          permanent campus guide—all in one place.
        </p>
      </div>

      {/* Tabs */}
      <div className="inline-flex flex-wrap rounded-xl border border-border bg-bg-card p-1 gap-1">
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
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
              tab === item.key
                ? "bg-accent text-slate-950"
                : "text-text-secondary hover:text-text-primary"
            }`}
          >
            <item.icon className="w-3.5 h-3.5" />
            {item.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Academic Calendar */}
      {tab === "calendar" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-text-secondary">
              Standard SEU trimester schedule milestones (confirm exact dates each term on UMS /
              seu.edu.bd).
            </p>
            <div className="flex gap-1.5">
              {["ALL", "Spring", "Summer", "Fall"].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSemFilter(s)}
                  className={`px-3 py-1 rounded-lg text-xs font-medium border transition-colors ${
                    semFilter === s
                      ? "bg-accent/15 border-accent text-accent"
                      : "border-border text-text-muted hover:text-text-primary"
                  }`}
                >
                  {s === "ALL" ? "All Semesters" : s}
                </button>
              ))}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            {filteredMilestones.map((m, i) => (
              <div
                key={i}
                className={`glass-card p-4 border-l-4 ${
                  m.critical ? "border-l-danger" : "border-l-accent"
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-accent">
                    {m.semester} Term
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-mono px-2 py-0.5 rounded-full ${
                      m.critical
                        ? "bg-danger/15 text-danger"
                        : "bg-bg-dark/60 text-text-secondary"
                    }`}
                  >
                    <Clock className="w-3 h-3" /> {m.date}
                  </span>
                </div>
                <p className="text-sm font-medium text-text-primary">{m.details}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 2: Portals & Links */}
      {tab === "portals" && (
        <div className="grid sm:grid-cols-2 gap-4">
          {OFFICIAL_PORTALS.map((portal) =>
            portal.internal ? (
              <Link
                key={portal.name}
                href={portal.url}
                className="glass-card p-5 flex items-start justify-between gap-3 group"
              >
                <div className="space-y-1.5">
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
                <div className="space-y-1.5">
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
        <div className="grid sm:grid-cols-2 gap-4">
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
                    className="font-mono font-medium text-accent hover:underline"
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
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-slate-950 text-xs font-semibold hover:opacity-90 self-start sm:self-auto"
            >
              <MapPin className="w-3.5 h-3.5" /> Open in Google Maps
            </a>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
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
