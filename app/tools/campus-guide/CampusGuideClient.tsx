"use client";

import { useMemo, useState } from "react";
import {
  Building2,
  Phone,
  Mail,
  ExternalLink,
  HelpCircle,
  Users,
  Search,
  ChevronDown,
  MapPin,
  Clock,
  Sparkles,
} from "lucide-react";
import {
  SEU_CAMPUS_PLACES,
  SEU_CLUBS,
  SEU_IMPORTANT_CONTACTS,
  SEU_POLICY_FAQ,
  type CampusPlace,
  type SeuClubInfo,
  type SeuPolicyFaqItem,
} from "@/lib/campus-guide-data";
import { PrayerTimesCard } from "@/components/PrayerTimesCard";

type GuideTab = "rooms" | "contacts" | "faq" | "clubs";

export function CampusGuideClient() {
  const [tab, setTab] = useState<GuideTab>("rooms");
  const [query, setQuery] = useState("");
  const [roomCategory, setRoomCategory] = useState<"All" | CampusPlace["category"]>("All");
  const [faqCategory, setFaqCategory] = useState<"All" | SeuPolicyFaqItem["category"]>("All");
  const [clubCategory, setClubCategory] = useState<"All" | SeuClubInfo["category"]>("All");
  const [openFaqIds, setOpenFaqIds] = useState<Set<string>>(() => new Set(["drop-semester-waiver"]));

  const q = query.trim().toLowerCase();

  const filteredPlaces = useMemo(
    () =>
      SEU_CAMPUS_PLACES.filter((p) => {
        if (roomCategory !== "All" && p.category !== roomCategory) return false;
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.floor.toLowerCase().includes(q) ||
          p.room.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q)
        );
      }),
    [roomCategory, q]
  );

  const filteredContacts = useMemo(
    () =>
      SEU_IMPORTANT_CONTACTS.filter((c) => {
        if (!q) return true;
        return (
          c.office.toLowerCase().includes(q) ||
          c.handles.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q)
        );
      }),
    [q]
  );

  const filteredFaq = useMemo(
    () =>
      SEU_POLICY_FAQ.filter((f) => {
        if (faqCategory !== "All" && f.category !== faqCategory) return false;
        if (!q) return true;
        return f.question.toLowerCase().includes(q) || f.answer.toLowerCase().includes(q);
      }),
    [faqCategory, q]
  );

  const filteredClubs = useMemo(
    () =>
      SEU_CLUBS.filter((c) => {
        if (clubCategory !== "All" && c.category !== clubCategory) return false;
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          c.shortName.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q) ||
          c.activities.some((a) => a.toLowerCase().includes(q))
        );
      }),
    [clubCategory, q]
  );

  const toggleFaq = (id: string) => {
    setOpenFaqIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-teal-500/15 text-teal-700 dark:text-teal-300 text-xs font-semibold mb-2">
          <Building2 className="w-3.5 h-3.5" /> SEU Tejgaon Permanent Campus Guide
        </span>
        <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-text-primary">
          Campus Directory, Contacts, FAQ &amp; Clubs
        </h1>
        <p className="text-sm text-text-secondary mt-1 max-w-2xl">
          Find Tejgaon campus rooms &amp; offices, important SEU office contacts, waiver &amp; drop
          policy answers, all student clubs, and live Dhaka prayer times in one free page.
        </p>
      </div>

      {/* Live Dhaka / SEU Prayer Times */}
      <PrayerTimesCard compact />

      {/* Tab Bar + Search */}
      <div className="glass-card p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "rooms", label: `Campus Rooms (${SEU_CAMPUS_PLACES.length})`, icon: MapPin },
                { id: "contacts", label: `Important Contacts (${SEU_IMPORTANT_CONTACTS.length})`, icon: Phone },
                { id: "faq", label: `SEU Policy FAQ (${SEU_POLICY_FAQ.length})`, icon: HelpCircle },
                { id: "clubs", label: `SEU Clubs (${SEU_CLUBS.length})`, icon: Users },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-colors ${
                  tab === t.id
                    ? "bg-amber-400 text-slate-950 border-amber-400"
                    : "bg-bg-dark/45 border-border text-text-secondary hover:text-text-primary"
                }`}
              >
                <t.icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            ))}
          </div>

          <div className="relative md:w-64">
            <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search rooms, offices, FAQs, clubs..."
              className="w-full pl-8 pr-3 py-2 rounded-xl bg-bg-dark/60 border border-border text-xs text-text-primary focus:outline-none focus:border-accent"
            />
          </div>
        </div>
      </div>

      {/* Tab 1: Campus Rooms & Floors */}
      {tab === "rooms" && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {(["All", "Administration", "Student Facilities", "Academic & Labs", "Support"] as const).map(
              (cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setRoomCategory(cat)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                    roomCategory === cat
                      ? "bg-accent/15 text-accent border-accent/40"
                      : "border-border text-text-secondary hover:text-text-primary"
                  }`}
                >
                  {cat}
                </button>
              )
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {filteredPlaces.map((place) => (
              <div key={place.id} className="glass-card p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-sm font-bold text-text-primary">{place.name}</h2>
                  <span className="px-2 py-0.5 rounded-md bg-primary/12 text-primary-light text-[10px] font-semibold whitespace-nowrap">
                    {place.category}
                  </span>
                </div>
                <p className="text-xs text-accent font-semibold flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 flex-shrink-0" />
                  {place.floor} · {place.room}
                </p>
                <p className="text-xs text-text-secondary leading-relaxed">{place.description}</p>
                {place.hours && (
                  <p className="text-[11px] text-text-muted flex items-center gap-1 pt-0.5">
                    <Clock className="w-3 h-3" /> {place.hours}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 2: Important Contacts */}
      {tab === "contacts" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filteredContacts.map((c) => (
            <div key={c.id} className="glass-card p-4 sm:p-5 flex flex-col justify-between gap-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm sm:text-base font-bold text-text-primary">{c.office}</h2>
                  <span className="px-2 py-0.5 rounded-md bg-accent/12 text-accent text-[10px] font-bold whitespace-nowrap">
                    {c.category}
                  </span>
                </div>
                <p className="text-xs text-text-secondary leading-relaxed">{c.handles}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border/60">
                {c.phone && (
                  <a
                    href={`tel:${c.phone}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-500/25"
                  >
                    <Phone className="w-3.5 h-3.5" /> {c.phone}
                  </a>
                )}
                {c.email && (
                  <a
                    href={`mailto:${c.email}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary/15 text-primary-light text-xs font-semibold hover:bg-primary/25"
                  >
                    <Mail className="w-3.5 h-3.5" /> {c.email}
                  </a>
                )}
                {c.url && (
                  <a
                    href={c.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border text-xs font-medium text-text-secondary hover:text-accent hover:border-accent"
                  >
                    Official Page <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tab 3: SEU Policy FAQ */}
      {tab === "faq" && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {(
              ["All", "Waivers & Tuition", "Registration & Drop", "Exams & Grading", "Campus & Records"] as const
            ).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setFaqCategory(cat)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                  faqCategory === cat
                    ? "bg-accent/15 text-accent border-accent/40"
                    : "border-border text-text-secondary hover:text-text-primary"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="space-y-2.5">
            {filteredFaq.map((item) => {
              const isOpen = openFaqIds.has(item.id);
              return (
                <div key={item.id} className="glass-card overflow-hidden">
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
                      <h2 className="text-sm font-bold text-text-primary mt-0.5">
                        {item.question}
                      </h2>
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 text-text-muted flex-shrink-0 transition-transform ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-4 pb-4 pt-1 text-xs sm:text-sm text-text-secondary leading-relaxed border-t border-border/50">
                      {item.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tab 4: SEU Clubs */}
      {tab === "clubs" && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {(
              ["All", "Tech & Engineering", "Culture & Debate", "Sports & Welfare", "Business & Law"] as const
            ).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setClubCategory(cat)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                  clubCategory === cat
                    ? "bg-accent/15 text-accent border-accent/40"
                    : "border-border text-text-secondary hover:text-text-primary"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredClubs.map((club) => (
              <div key={club.id} className="glass-card p-4 sm:p-5 flex flex-col justify-between gap-3">
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary-light to-amber-500 text-white font-bold text-xs flex items-center justify-center flex-shrink-0">
                      {club.shortName.slice(0, 4)}
                    </div>
                    <span className="px-2 py-0.5 rounded-md bg-bg-dark/60 border border-border text-[10px] font-semibold text-text-secondary">
                      {club.category}
                    </span>
                  </div>
                  <h2 className="text-sm sm:text-base font-bold text-text-primary leading-snug">
                    {club.name}
                  </h2>
                  <p className="text-xs text-text-secondary leading-relaxed">{club.description}</p>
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
                  <div className="pt-2.5 border-t border-border/60 flex items-center gap-2">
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
        </div>
      )}
    </div>
  );
}
