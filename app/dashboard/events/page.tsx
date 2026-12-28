"use client";

import { useState, useEffect, useMemo } from "react";
import { motion } from "framer-motion";
import {
  Calendar,
  Bell,
  MapPin,
  Clock,
  Check,
  ExternalLink,
  CheckCircle2,
  Search,
  Newspaper,
  BookmarkCheck,
  RotateCcw,
} from "lucide-react";
import { usePageOverride } from "@/components/studio/StudioContext";
import {
  StudioPageHeader,
  StudioStatCard,
  StudioToolbar,
  StudioEmptyState,
} from "@/components/studio/StudioUI";
import { getEvents, type UnifiedCampusEvent } from "./actions";

function isSafeHttpsUrl(raw?: string | null): raw is string {
  if (!raw || !/^https:\/\//i.test(raw.trim())) return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === "https:" && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

function getTypeClasses(type: string) {
  if (type === "URGENT") {
    return {
      iconBox: "bg-danger/12 text-danger border border-danger/25",
      badge: "bg-danger/12 text-danger border border-danger/25",
    };
  }
  if (type === "EVENT") {
    return {
      iconBox: "bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/25",
      badge: "bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/25",
    };
  }
  if (type === "NEWS") {
    return {
      iconBox: "bg-cyan-500/12 text-cyan-700 dark:text-cyan-400 border border-cyan-500/25",
      badge: "bg-cyan-500/12 text-cyan-700 dark:text-cyan-400 border border-cyan-500/25",
    };
  }
  return {
    iconBox: "bg-blue-500/12 text-blue-700 dark:text-blue-400 border border-blue-500/25",
    badge: "bg-blue-500/12 text-blue-700 dark:text-blue-400 border border-blue-500/25",
  };
}

export default function EventsPage() {
  const page = usePageOverride("/dashboard/events");
  const [events, setEvents] = useState<UnifiedCampusEvent[]>([]);
  const [officialLive, setOfficialLive] = useState(false);
  const [sourceFilter, setSourceFilter] = useState<"ALL" | "OFFICIAL_SEU" | "CAMPUS_ADMIN">("ALL");
  const [query, setQuery] = useState("");
  const [rsvpSet, setRsvpSet] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    let cancelled = false;
    try {
      const parsed = JSON.parse(localStorage.getItem("seu_rsvp_events") || "[]");
      const saved = Array.isArray(parsed)
        ? parsed.filter((x): x is string => typeof x === "string")
        : [];
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setRsvpSet(new Set(saved));
    } catch {
      // ignore storage errors
    }

    getEvents()
      .then((res) => {
        if (cancelled) return;
        if (res.data) {
          setEvents(res.data);
          setOfficialLive(Boolean(res.meta?.officialLive));
          setLoadError("");
        } else if (res.error) {
          setLoadError(res.error);
        }
      })
      .catch(() => {
        if (!cancelled) setLoadError("Failed to load campus events. Please refresh.");
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const toggleRsvp = (id: string) => {
    if (page.isReadOnlyForUser) return;
    const next = new Set(rsvpSet);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setRsvpSet(next);
    try {
      localStorage.setItem("seu_rsvp_events", JSON.stringify([...next]));
    } catch {
      // ignore storage errors
    }
  };

  const filteredEvents = useMemo(() => {
    const q = query.trim().toLowerCase();
    return events.filter((ev) => {
      if (sourceFilter !== "ALL" && ev.source !== sourceFilter) return false;
      if (q && !ev.title.toLowerCase().includes(q) && !ev.description.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [events, sourceFilter, query]);

  const officialCount = useMemo(
    () => events.filter((e) => e.source === "OFFICIAL_SEU").length,
    [events]
  );
  const adminCount = events.length - officialCount;
  const activeRsvpCount = useMemo(
    () => events.filter((e) => e.type === "EVENT" && rsvpSet.has(e.id)).length,
    [events, rsvpSet]
  );
  const hasFilters = query.trim() !== "" || sourceFilter !== "ALL";

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <StudioPageHeader
        routePath="/dashboard/events"
        icon={<Calendar className="w-5 h-5" />}
        iconAccent="from-rose-400 to-pink-500"
        title="Campus Events & Notices"
        subtitle="Live official SEU notices synced from seu.edu.bd + campus announcements"
        statusPill={
          officialLive ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/12 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-[11px] font-semibold">
              <CheckCircle2 className="w-3 h-3" />
              Live seu.edu.bd sync
            </span>
          ) : !isLoading && officialCount === 0 ? (
            <span className="studio-pill">Official feed offline</span>
          ) : null
        }
        actions={
          <a
            href="https://seu.edu.bd/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-primary transition-colors"
          >
            <span>Open seu.edu.bd</span>
            <ExternalLink className="w-3.5 h-3.5 text-accent" />
          </a>
        }
      />

      {/* Executive Studio Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <StudioStatCard
          icon={<Bell className="w-5 h-5" />}
          iconClassName="bg-rose-500/12 text-rose-600 dark:text-rose-400"
          label="Total Updates"
          value={isLoading ? "—" : events.length}
          hint={`${adminCount} campus announcements`}
        />
        <StudioStatCard
          icon={<Newspaper className="w-5 h-5" />}
          iconClassName="bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
          label="Official SEU Feed"
          value={isLoading ? "—" : officialCount}
          hint={officialLive ? "Synced from seu.edu.bd" : "Cached university feed"}
        />
        <StudioStatCard
          icon={<BookmarkCheck className="w-5 h-5" />}
          iconClassName="bg-amber-500/12 text-amber-600 dark:text-amber-400"
          label="Your RSVPs"
          value={activeRsvpCount}
          hint="Saved campus events"
        />
      </div>

      {/* Filter & Search Toolbar */}
      <StudioToolbar>
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search notices, exams, payment deadlines, events..."
            className="studio-input w-full pl-10 pr-4 py-2.5 text-base sm:text-sm"
          />
        </div>
        <div className="inline-flex p-1 rounded-xl bg-bg-sidebar/70 border border-border/80 flex-wrap gap-1 self-start sm:self-auto">
          {(
            [
              { key: "ALL", label: "All", count: events.length },
              { key: "OFFICIAL_SEU", label: "Official SEU", count: officialCount },
              { key: "CAMPUS_ADMIN", label: "Campus", count: adminCount },
            ] as const
          ).map((tab) => {
            const active = sourceFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setSourceFilter(tab.key)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  active
                    ? "bg-bg-card text-text-primary shadow-sm border border-border/80"
                    : "text-text-muted hover:text-text-primary border border-transparent"
                }`}
              >
                <span>{tab.label}</span>
                <span className="font-mono tabular-nums text-[10px] px-1.5 py-0.5 rounded-full bg-bg-sidebar text-text-muted">
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </StudioToolbar>

      {loadError && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-danger/10 border border-danger/25 text-danger text-sm"
        >
          {loadError}
        </div>
      )}

      {isLoading ? (
        <div className="space-y-3.5 animate-pulse" aria-busy="true" aria-label="Loading events">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="studio-card p-4 sm:p-5 flex items-start gap-3.5 sm:gap-4">
              <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-bg-card-hover flex-shrink-0" />
              <div className="flex-1 min-w-0 space-y-2.5">
                <div className="h-4 w-20 rounded-full bg-bg-card-hover" />
                <div className="h-5 w-2/3 rounded bg-bg-card-hover" />
                <div className="h-3.5 w-full rounded bg-bg-card-hover/70" />
                <div className="h-3.5 w-3/4 rounded bg-bg-card-hover/60" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-3.5">
          {filteredEvents.map((event, i) => {
            const isGoing = rsvpSet.has(event.id);
            const styles = getTypeClasses(event.type);
            return (
              <motion.article
                key={event.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.16, delay: Math.min(i * 0.02, 0.16) }}
                className="studio-card studio-card-interactive p-4 sm:p-5"
              >
                <div className="flex flex-col sm:flex-row sm:items-start gap-3.5 sm:gap-4">
                  <div className="flex items-start gap-3 sm:gap-3.5 flex-1 min-w-0">
                    <div
                      className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center flex-shrink-0 ${styles.iconBox}`}
                    >
                      {event.type === "EVENT" ? (
                        <Calendar className="w-4 h-4 sm:w-5 sm:h-5" />
                      ) : event.type === "NEWS" ? (
                        <Newspaper className="w-4 h-4 sm:w-5 sm:h-5" />
                      ) : (
                        <Bell className="w-4 h-4 sm:w-5 sm:h-5" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${styles.badge}`}
                        >
                          {event.type}
                        </span>
                        {event.source === "OFFICIAL_SEU" && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/12 border border-emerald-500/25 text-emerald-700 dark:text-emerald-400">
                            Official seu.edu.bd
                          </span>
                        )}
                      </div>

                      <h3 className="text-sm sm:text-base font-bold text-text-primary leading-snug [overflow-wrap:anywhere]">
                        {event.title}
                      </h3>

                      <p className="text-xs sm:text-sm text-text-secondary mt-1.5 leading-relaxed whitespace-pre-line [overflow-wrap:anywhere]">
                        {event.description}
                      </p>

                      <div className="flex flex-wrap gap-x-3.5 gap-y-1.5 mt-3 pt-2.5 border-t border-border/70 text-xs text-text-muted">
                        <span className="inline-flex items-center gap-1.5 font-mono tabular-nums text-[11px]">
                          <Clock className="w-3.5 h-3.5 flex-shrink-0 text-accent" />
                          {event.date}
                          {event.time ? ` · ${event.time}` : ""}
                        </span>
                        {event.location && (
                          <span className="inline-flex items-center gap-1.5 min-w-0 text-[11px]">
                            <MapPin className="w-3.5 h-3.5 flex-shrink-0 text-text-muted" />
                            <span className="break-words">{event.location}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex sm:flex-col gap-2 flex-shrink-0">
                    {isSafeHttpsUrl(event.externalUrl) && (
                      <a
                        href={event.externalUrl.trim()}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 sm:flex-none justify-center px-3.5 py-2 rounded-xl bg-bg-sidebar/70 border border-border hover:border-border-hover text-xs font-semibold text-text-primary transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <span>{event.type === "NEWS" ? "Read Article" : "Read Notice"}</span>
                        <ExternalLink className="w-3.5 h-3.5 text-accent" />
                      </a>
                    )}
                    {event.type === "EVENT" && (
                      <button
                        type="button"
                        disabled={page.isReadOnlyForUser}
                        onClick={() => toggleRsvp(event.id)}
                        title={
                          page.isReadOnlyForUser
                            ? "Events is currently read-only"
                            : isGoing
                              ? "Cancel RSVP"
                              : "RSVP to this event"
                        }
                        className={`flex-1 sm:flex-none justify-center px-4 py-2 rounded-xl text-xs font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed ${
                          isGoing
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35"
                            : "bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 hover:brightness-105"
                        }`}
                      >
                        {isGoing && <Check className="w-3.5 h-3.5" />}
                        {isGoing ? "Going" : "RSVP"}
                      </button>
                    )}
                  </div>
                </div>
              </motion.article>
            );
          })}

          {filteredEvents.length === 0 && (
            <StudioEmptyState
              icon={<Calendar className="w-6 h-6" />}
              iconAccent="from-rose-400 to-pink-500"
              title="No matching notices or events"
              description={
                hasFilters
                  ? "No announcements matched your search or filter selection."
                  : "Check back soon for new official SEU notices and campus events."
              }
              action={
                hasFilters ? (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      setSourceFilter("ALL");
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-primary transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset Filters
                  </button>
                ) : null
              }
            />
          )}
        </div>
      )}
    </div>
  );
}
