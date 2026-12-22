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
import {
  StudioEmptyState,
  StudioPageHeader,
  StudioToolbar,
} from "@/components/studio/StudioUI";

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
    <div className="space-y-5">
      <StudioPageHeader
        routePath="/tools/hackathons"
        icon={<Rocket className="w-5 h-5" />}
        iconAccent="from-violet-400 to-purple-500"
        title="Hackathon & Contest Tracker"
        subtitle="Discover upcoming and past hackathons, ICPC/CP contests, AI datathons, and cyber CTFs across Bangladesh open to Southeast University students."
        badge={
          <span className="studio-pill font-mono tabular-nums">
            {events.length} Events
          </span>
        }
        actions={
          <Link
            href="/tools/cp-leaderboard"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-border bg-bg-card hover:border-border-hover text-xs font-semibold text-text-primary transition-colors whitespace-nowrap"
          >
            <Trophy className="w-3.5 h-3.5 text-accent" />
            SEU CP Leaderboard →
          </Link>
        }
      />

      {/* Filters */}
      <StudioToolbar className="flex-col sm:flex-col items-stretch sm:items-stretch gap-3 p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl border border-border/80 bg-bg-sidebar/60 p-1 gap-1">
            <button
              type="button"
              onClick={() => setTab("upcoming")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors font-mono tabular-nums ${
                tab === "upcoming"
                  ? "bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 shadow-sm"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              Upcoming ({upcoming.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("past")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors font-mono tabular-nums ${
                tab === "past"
                  ? "bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 shadow-sm"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              Past Archive ({past.length})
            </button>
          </div>

          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search hackathon, organizer, city, tag..."
              className="studio-input w-full pl-8 pr-8 py-2 text-base sm:text-xs"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-text-muted hover:text-text-primary transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border/60">
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                  category === c
                    ? "bg-accent/15 text-accent border-accent/40"
                    : "border-border/80 bg-bg-sidebar/40 text-text-secondary hover:text-text-primary hover:border-border-hover"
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
                    : "border-border/80 bg-bg-sidebar/40 text-text-muted hover:text-text-primary hover:border-border-hover"
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
      </StudioToolbar>

      {/* Cards Grid */}
      {filtered.length === 0 ? (
        <StudioEmptyState
          icon={<Sparkles className="w-6 h-6" />}
          iconAccent="from-violet-400 to-purple-500"
          title="No matching competitions"
          description="Try switching between Upcoming and Past Archive or clearing your active category and mode filters."
          action={
            query || category !== "All" || mode !== "All" ? (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setCategory("All");
                  setMode("All");
                }}
                className="inline-flex items-center px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold hover:opacity-95 transition-opacity"
              >
                Clear Filters
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((ev) => (
            <div key={ev.id} className="studio-card p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2.5 py-0.5 rounded-full bg-violet-500/15 border border-violet-500/25 text-violet-700 dark:text-violet-300 text-[11px] font-bold">
                      {ev.category}
                    </span>
                    <span className="studio-pill">
                      {ev.mode === "Online" ? (
                        <Globe className="w-3 h-3" />
                      ) : (
                        <Building2 className="w-3 h-3" />
                      )}
                      {ev.mode}
                    </span>
                  </div>
                  {ev.prizePool && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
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
                  <span className="inline-flex items-center gap-1 font-mono tabular-nums font-medium">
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
                      className="px-2 py-0.5 rounded-full bg-bg-sidebar/60 border border-border/80 text-[10px] font-mono text-text-muted"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-border/80 flex items-center justify-between gap-2">
                <Link
                  href="/tools/codeshare"
                  className="text-xs font-medium text-text-muted hover:text-accent transition-colors"
                >
                  Team CodeShare →
                </Link>
                {ev.registrationUrl ? (
                  <a
                    href={ev.registrationUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold hover:opacity-95 transition-opacity"
                  >
                    Visit Event <ExternalLink className="w-3 h-3" />
                  </a>
                ) : (
                  <span className="studio-pill text-text-muted">Link TBA</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
