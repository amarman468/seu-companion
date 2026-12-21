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
} from "lucide-react";
import { getEvents, type UnifiedCampusEvent } from "./actions";

function getTypeClasses(type: string) {
  if (type === "URGENT") {
    return {
      iconBox: "bg-danger/15 text-danger",
      badge: "bg-danger/15 text-danger",
    };
  }
  if (type === "EVENT") {
    return {
      iconBox: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
      badge: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
    };
  }
  if (type === "NEWS") {
    return {
      iconBox: "bg-cyan-500/15 text-cyan-700 dark:text-cyan-400",
      badge: "bg-cyan-500/15 text-cyan-700 dark:text-cyan-400",
    };
  }
  return {
    iconBox: "bg-blue-500/15 text-blue-700 dark:text-blue-400",
    badge: "bg-blue-500/15 text-blue-700 dark:text-blue-400",
  };
}

export default function EventsPage() {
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

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold">Events &amp; Announcements</h1>
          <p className="text-text-secondary text-sm mt-1">
            Live official SEU notices synced from seu.edu.bd + campus announcements
          </p>
        </div>
        {officialLive ? (
          <a
            href="https://seu.edu.bd/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-xs font-semibold self-start sm:self-auto"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Synced from seu.edu.bd
            <ExternalLink className="w-3 h-3" />
          </a>
        ) : !isLoading && officialCount === 0 ? (
          <a
            href="https://seu.edu.bd/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-bg-card border border-border text-text-muted hover:text-accent text-xs font-medium self-start sm:self-auto"
          >
            Official feed temporarily offline · Open seu.edu.bd
            <ExternalLink className="w-3 h-3" />
          </a>
        ) : null}
      </div>

      {/* Filter & Search Bar */}
      <div className="glass-card p-3.5 flex flex-col sm:flex-row gap-2.5 sm:items-center justify-between">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search notices, exams, payment deadlines, events..."
            className="w-full rounded-xl bg-bg-dark/60 border border-border pl-9 pr-3 py-2 text-xs sm:text-sm text-text-primary focus:outline-none focus:border-accent"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { key: "ALL", label: `All (${events.length})` },
              { key: "OFFICIAL_SEU", label: `Official SEU (${officialCount})` },
              { key: "CAMPUS_ADMIN", label: `Campus (${adminCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setSourceFilter(tab.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                sourceFilter === tab.key
                  ? "bg-amber-400 text-slate-950 border-amber-400"
                  : "border-border text-text-secondary hover:text-text-primary"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {loadError && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-danger/10 border border-danger/20 text-danger text-sm"
        >
          {loadError}
        </div>
      )}

      {isLoading ? (
        <div className="space-y-4 animate-pulse" aria-busy="true" aria-label="Loading events">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="glass-card p-4 sm:p-5 flex items-start gap-3.5 sm:gap-4">
              <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-xl bg-bg-card-hover flex-shrink-0" />
              <div className="flex-1 min-w-0 space-y-2.5">
                <div className="h-4 w-16 rounded-md bg-bg-card-hover" />
                <div className="h-5 w-2/3 rounded bg-bg-card-hover" />
                <div className="h-3.5 w-full rounded bg-bg-card-hover/70" />
                <div className="h-3.5 w-3/4 rounded bg-bg-card-hover/60" />
                <div className="flex gap-3 pt-1">
                  <div className="h-3.5 w-28 rounded bg-bg-card-hover/70" />
                  <div className="h-3.5 w-32 rounded bg-bg-card-hover/60" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredEvents.map((event, i) => {
            const isGoing = rsvpSet.has(event.id);
            const styles = getTypeClasses(event.type);
            return (
              <motion.div
                key={event.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(i * 0.02, 0.2) }}
                className="glass-card p-4 sm:p-5"
              >
                <div className="flex flex-col sm:flex-row sm:items-start gap-3.5 sm:gap-4">
                  <div className="flex items-start gap-3 sm:gap-3.5 flex-1 min-w-0">
                    <div
                      className={`w-9 h-9 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center flex-shrink-0 ${styles.iconBox}`}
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
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${styles.badge}`}
                        >
                          {event.type}
                        </span>
                        {event.source === "OFFICIAL_SEU" && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                            Official seu.edu.bd
                          </span>
                        )}
                      </div>
                      <h3 className="font-semibold [overflow-wrap:anywhere]">{event.title}</h3>
                      <p className="text-sm text-text-secondary mt-1 whitespace-pre-line [overflow-wrap:anywhere]">
                        {event.description}
                      </p>
                      <div className="flex flex-wrap gap-x-3 gap-y-1.5 mt-2 text-xs text-text-muted">
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3 flex-shrink-0" />
                          {event.date} {event.time && `• ${event.time}`}
                        </span>
                        {event.location && (
                          <span className="flex items-center gap-1 min-w-0">
                            <MapPin className="w-3 h-3 flex-shrink-0" />
                            <span className="break-words">{event.location}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex sm:flex-col gap-2 flex-shrink-0">
                    {event.externalUrl && (
                      <a
                        href={event.externalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 sm:flex-none justify-center px-3.5 py-2 rounded-xl border border-border hover:border-accent text-xs font-semibold text-accent transition-colors inline-flex items-center gap-1.5"
                      >
                        {event.type === "NEWS" ? "Read Article" : "Read Notice"}{" "}
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                    {event.type === "EVENT" && (
                      <button
                        onClick={() => toggleRsvp(event.id)}
                        className={`flex-1 sm:flex-none justify-center px-4 py-2 rounded-xl text-xs font-medium transition-all flex items-center gap-1.5 ${
                          isGoing
                            ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                            : "bg-primary/15 text-primary-light dark:text-sky-300 hover:bg-primary/25"
                        }`}
                      >
                        {isGoing && <Check className="w-3.5 h-3.5" />}
                        {isGoing ? "Going" : "RSVP"}
                      </button>
                    )}
                  </div>
                </div>
              </motion.div>
            );
          })}
          {filteredEvents.length === 0 && (
            <div className="text-center p-8 text-text-muted text-sm glass-card">
              No events or announcements match your filter.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
