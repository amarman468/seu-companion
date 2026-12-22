"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Rocket,
  Calendar,
  MapPin,
  ExternalLink,
  Trophy,
  Search,
  Globe,
  Building2,
  Sparkles,
  X,
} from "lucide-react";
import {
  BANGLADESH_HACKATHONS,
  splitHackathonsByDate,
  type HackathonCategory,
  type HackathonEvent,
  type HackathonMode,
} from "@/lib/hackathons-data";
import { getDhakaIsoDate } from "@/lib/timezone";

const CATEGORIES: Array<"All" | HackathonCategory> = [
  "All",
  "Hackathon",
  "ICPC / CP",
  "AI / ML",
  "Datathon",
  "CTF / Cyber",
];

const MODES: Array<"All" | HackathonMode> = ["All", "In-Person", "Online", "Hybrid"];

function formatEventDate(start: string, end?: string): string {
  const fmt = (iso: string) =>
    new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", {
      timeZone: "UTC",
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  return end && end !== start ? `${fmt(start)} – ${fmt(end)}` : fmt(start);
}

export function HackathonsClient({
  initialTodayIso,
  events = BANGLADESH_HACKATHONS,
}: {
  initialTodayIso?: string;
  events?: HackathonEvent[];
}) {
  const [todayIso, setTodayIso] = useState<string>(initialTodayIso || "2026-12-16");
  const initialSplit = useMemo(
    () => splitHackathonsByDate(events, initialTodayIso || "2026-12-16"),
    [events, initialTodayIso]
  );
  const [tab, setTab] = useState<"upcoming" | "past">(
    initialSplit.upcoming.length > 0 ? "upcoming" : "past"
  );
  const [category, setCategory] = useState<"All" | HackathonCategory>("All");
  const [mode, setMode] = useState<"All" | HackathonMode>("All");
  const [query, setQuery] = useState("");

  useEffect(() => {
    const t = window.setTimeout(() => {
      const live = getDhakaIsoDate();
      setTodayIso((prev) => (prev === live ? prev : live));
    }, 0);
    return () => window.clearTimeout(t);
  }, []);

  const { upcoming, past } = useMemo(
    () => splitHackathonsByDate(events, todayIso),
    [events, todayIso]
  );

  const list = tab === "upcoming" ? upcoming : past;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return list.filter((ev) => {
      if (category !== "All" && ev.category !== category) return false;
      if (mode !== "All" && ev.mode !== mode) return false;
      if (!q) return true;
      return (
        ev.title.toLowerCase().includes(q) ||
        ev.organizer.toLowerCase().includes(q) ||
        ev.venue.toLowerCase().includes(q) ||
        ev.summary.toLowerCase().includes(q) ||
        ev.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [list, category, mode, query]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs font-semibold mb-2">
            <Rocket className="w-3.5 h-3.5" /> Student Tech Competitions · Bangladesh
          </span>
          <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-text-primary">
            Hackathon &amp; Contest Tracker
          </h1>
          <p className="text-sm text-text-secondary mt-1 max-w-2xl">
            Discover upcoming and past hackathons, ICPC/CP contests, AI datathons, and cyber CTFs
            across Bangladesh open to Southeast University students.
          </p>
        </div>

        <Link
          href="/tools/cp-leaderboard"
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-border bg-bg-card hover:border-accent text-xs font-semibold text-text-primary self-start md:self-auto whitespace-nowrap"
        >
          <Trophy className="w-3.5 h-3.5 text-accent" />
          SEU CP Leaderboard →
        </Link>
      </div>

      {/* Filters */}
      <div className="glass-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl border border-border bg-bg-dark/60 p-1 gap-1">
            <button
              type="button"
              onClick={() => setTab("upcoming")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                tab === "upcoming"
                  ? "bg-amber-400 text-slate-950"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              Upcoming ({upcoming.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("past")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                tab === "past"
                  ? "bg-amber-400 text-slate-950"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              Past Archive ({past.length})
            </button>
          </div>

          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search hackathon, organizer, city, tag..."
              className="w-full pl-8 pr-8 py-2 rounded-xl bg-bg-dark/60 border border-border text-xs text-text-primary focus:outline-none focus:border-accent"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-text-muted hover:text-text-primary"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                  category === c
                    ? "bg-accent/15 text-accent border-accent/40"
                    : "border-border text-text-secondary hover:text-text-primary"
                }`}
              >
                {c}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {MODES.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
                  mode === m
                    ? "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/40"
                    : "border-border text-text-muted hover:text-text-primary"
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Cards Grid */}
      {filtered.length === 0 ? (
        <div className="glass-card p-10 text-center space-y-2.5">
          <Sparkles className="w-8 h-8 text-text-muted mx-auto" />
          <p className="text-sm font-semibold text-text-primary">No matching competitions</p>
          <p className="text-xs text-text-muted">
            Try switching between Upcoming and Past Archive or clearing filters.
          </p>
          {(query || category !== "All" || mode !== "All") && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setCategory("All");
                setMode("All");
              }}
              className="inline-flex items-center px-3.5 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold hover:opacity-95"
            >
              Clear Filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((ev) => (
            <div key={ev.id} className="glass-card p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-md bg-accent/15 text-accent text-[11px] font-bold">
                      {ev.category}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-bg-dark/60 border border-border text-[11px] text-text-secondary">
                      {ev.mode === "Online" ? (
                        <Globe className="w-3 h-3" />
                      ) : (
                        <Building2 className="w-3 h-3" />
                      )}
                      {ev.mode}
                    </span>
                  </div>
                  {ev.prizePool && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                      <Trophy className="w-3 h-3" /> {ev.prizePool}
                    </span>
                  )}
                </div>

                <div>
                  <h2 className="text-base font-bold text-text-primary leading-snug">{ev.title}</h2>
                  <p className="text-xs text-text-muted mt-0.5">Hosted by {ev.organizer}</p>
                </div>

                <p className="text-xs text-text-secondary leading-relaxed">{ev.summary}</p>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-secondary pt-1">
                  <span className="inline-flex items-center gap-1 font-medium">
                    <Calendar className="w-3.5 h-3.5 text-accent" />
                    {formatEventDate(ev.dateStart, ev.dateEnd)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-accent" />
                    {ev.venue}
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5 pt-1">
                  {ev.tags.map((tag) => (
                    <span
                      key={tag}
                      className="px-2 py-0.5 rounded-full bg-bg-dark/60 border border-border/70 text-[10px] text-text-muted"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-border/60 flex items-center justify-between gap-2">
                <Link
                  href="/tools/codeshare"
                  className="text-xs font-medium text-text-muted hover:text-accent"
                >
                  Team CodeShare →
                </Link>
                {ev.registrationUrl ? (
                  <a
                    href={ev.registrationUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold hover:opacity-95"
                  >
                    Visit Event <ExternalLink className="w-3 h-3" />
                  </a>
                ) : (
                  <span className="inline-flex items-center px-3 py-1.5 rounded-xl bg-bg-dark/60 border border-border text-text-muted text-[11px] font-semibold">
                    Link TBA
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
