"use client";

import { useState, useMemo } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Bus, Clock, MapPin, Navigation, Search, Radio, ArrowRight, X } from "lucide-react";
import { SEU_BUS_SCHEDULES } from "@/lib/bus-schedules";

function getBadgeInk(hex: string): string {
  const m = /^#([0-9a-fA-F]{6})$/.exec(hex);
  if (!m) return "#ffffff";
  const r = parseInt(m[1].slice(0, 2), 16);
  const g = parseInt(m[1].slice(2, 4), 16);
  const b = parseInt(m[1].slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.55 ? "#0f172a" : "#ffffff";
}

const LiveRouteMap = dynamic(() => import("@/components/Map"), {
  ssr: false,
  loading: () => (
    <div className="h-[min(340px,62dvh)] sm:h-[min(430px,68dvh)] w-full rounded-xl bg-bg-card border border-border animate-pulse flex items-center justify-center text-xs text-text-muted">
      Loading interactive Dhaka route map...
    </div>
  ),
});

export interface PublicBusMarker {
  id: string;
  routeId: string;
  routeName: string;
  latitude: number;
  longitude: number;
  speed: number | null;
}

export function PublicBusClient({
  initialLiveBuses = [],
}: {
  initialLiveBuses?: PublicBusMarker[];
}) {
  const [activeRouteId, setActiveRouteId] = useState(SEU_BUS_SCHEDULES[0].id);
  const [stopQuery, setStopQuery] = useState("");

  const activeRoute = useMemo(
    () => SEU_BUS_SCHEDULES.find((r) => r.id === activeRouteId) ?? SEU_BUS_SCHEDULES[0],
    [activeRouteId]
  );

  const routePolyline = useMemo(
    () => ({
      id: activeRoute.id,
      color: activeRoute.color,
      stops: activeRoute.stops,
    }),
    [activeRoute]
  );

  const searchMatches = useMemo(() => {
    const q = stopQuery.trim().toLowerCase();
    if (!q) return [];
    const results: Array<{ routeId: string; routeName: string; color: string; stopName: string; time: string }> = [];
    for (const r of SEU_BUS_SCHEDULES) {
      for (const s of r.stops) {
        if (
          s.name.toLowerCase().includes(q) ||
          (s.location || "").toLowerCase().includes(q)
        ) {
          results.push({
            routeId: r.id,
            routeName: r.name,
            color: r.color,
            stopName: s.name,
            time: s.time,
          });
        }
      }
    }
    return results.slice(0, 12);
  }, [stopQuery]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <span className="inline-flex flex-wrap items-center gap-2 text-xs font-medium text-accent mb-2">
            <span className="inline-flex items-center gap-1.5">
              <Bus className="w-3.5 h-3.5" /> 8 Dhaka Shuttle Corridors · Zero Login Required
            </span>
            {initialLiveBuses.length > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 text-[11px] font-bold">
                <Radio className="w-3 h-3 animate-pulse" />
                {initialLiveBuses.length} Bus{initialLiveBuses.length > 1 ? "es" : ""} Live Now
              </span>
            )}
          </span>
          <h1 className="text-2xl sm:text-4xl font-bold">SEU Shuttle Bus Routes &amp; Map</h1>
          <p className="text-sm text-text-secondary mt-1 max-w-2xl">
            Explore every Southeast University shuttle stop on an interactive Dhaka map with morning
            pickup timestamps, landmarks, and evening return departures from Tejgaon.
          </p>
        </div>

        <Link
          href="/dashboard/bus"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold hover:opacity-95 self-start lg:self-auto flex-shrink-0 whitespace-nowrap"
        >
          <Radio className="w-4 h-4" />
          Open Live GPS Tracker
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Find Your Nearest Stop */}
      <div className="glass-card p-4 space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={stopQuery}
            onChange={(e) => setStopQuery(e.target.value)}
            placeholder="Find your stop (e.g. Mirpur-10, Uttara, Farmgate, Bosila, Nilkhet, Rampura)..."
            className="w-full rounded-xl bg-bg-dark/60 border border-border pl-10 pr-11 py-2.5 text-xs sm:text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
          />
          {stopQuery && (
            <button
              type="button"
              onClick={() => setStopQuery("")}
              aria-label="Clear stop search"
              className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex items-center justify-center min-w-10 min-h-10 rounded-lg text-text-muted hover:text-text-primary"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        {stopQuery.trim() && searchMatches.length === 0 ? (
          <p className="text-xs text-text-muted">
            No matching shuttle stops found for &ldquo;{stopQuery.trim()}&rdquo;. Try searching a
            major area like Uttara, Mirpur, Farmgate, Bosila, or Rampura.
          </p>
        ) : (
          searchMatches.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {searchMatches.map((m, idx) => (
                <button
                  key={`${m.routeId}-${m.stopName}-${idx}`}
                  type="button"
                  onClick={() => {
                    setActiveRouteId(m.routeId);
                    setStopQuery("");
                  }}
                  className="inline-flex items-center gap-2 max-w-full px-3 py-1.5 rounded-xl border border-border bg-bg-dark/50 hover:border-accent text-xs text-text-primary transition-colors"
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                    style={{ backgroundColor: m.color }}
                  />
                  <span className="font-semibold truncate">{m.stopName}</span>
                  <span className="font-mono text-accent flex-shrink-0 whitespace-nowrap">{m.time}</span>
                  <span className="text-[10px] text-text-muted flex-shrink-0">R{m.routeId}</span>
                </button>
              ))}
            </div>
          )
        )}
      </div>

      {/* Route Selector Pills */}
      <div className="flex flex-wrap gap-2">
        {SEU_BUS_SCHEDULES.map((route) => {
          const active = route.id === activeRoute.id;
          return (
            <button
              key={route.id}
              type="button"
              onClick={() => setActiveRouteId(route.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-all ${
                active
                  ? "bg-primary text-white border-primary shadow-md"
                  : "bg-bg-card border-border text-text-secondary hover:text-text-primary hover:border-border-hover"
              }`}
            >
              <span
                className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                style={{ backgroundColor: route.color }}
              />
              <span>R{route.id}</span>
              <span className="opacity-85 truncate max-w-[110px] sm:max-w-none">
                · {route.shortName}
              </span>
            </button>
          );
        })}
      </div>

      {/* Route Summary + Interactive Map */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 min-w-0 space-y-3">
          <LiveRouteMap
            locations={initialLiveBuses}
            routePolyline={routePolyline}
            showLocateMe
            heightClass="h-[min(340px,62dvh)] sm:h-[min(430px,68dvh)]"
          />
          <div className="glass-card p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
              <span
                className="w-3 h-3 rounded-full flex-shrink-0"
                style={{ backgroundColor: activeRoute.color }}
              />
              <strong className="text-text-primary break-words">{activeRoute.name}</strong>
              <span className="text-text-muted whitespace-nowrap">({activeRoute.stops.length} stops)</span>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-text-secondary">
              <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                <Clock className="w-3.5 h-3.5 text-accent" />
                First pickup: {activeRoute.stops[0].time}
              </span>
              <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                <Navigation className="w-3.5 h-3.5 text-accent" />
                Return: {activeRoute.returnTime} ({activeRoute.returnLocation})
              </span>
            </div>
          </div>
        </div>

        {/* Stop-by-Stop Timetable */}
        <div className="lg:col-span-5 min-w-0 glass-card p-4 sm:p-5 space-y-3 lg:max-h-[505px] lg:overflow-y-auto">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <h2 className="text-sm font-bold text-text-primary">Stop-by-Stop Pickup Schedule</h2>
            <span className="text-[11px] font-mono text-accent font-semibold">
              {activeRoute.stops.length} Stops
            </span>
          </div>

          <ol className="space-y-2">
            {activeRoute.stops.map((stop, idx) => {
              const isLast = idx === activeRoute.stops.length - 1;
              return (
                <li
                  key={`${activeRoute.id}-${idx}-${stop.name}`}
                  className={`flex items-start justify-between gap-3 p-2.5 rounded-xl border ${
                    isLast
                      ? "bg-primary/10 border-primary/30"
                      : "bg-bg-dark/45 border-border/80"
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span
                      className="w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center flex-shrink-0 mt-0.5"
                      style={{
                        backgroundColor: isLast ? "#1e3a5f" : activeRoute.color,
                        color: isLast ? "#ffffff" : getBadgeInk(activeRoute.color),
                      }}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-text-primary truncate">{stop.name}</p>
                      {stop.location && (
                        <p className="text-[11px] text-text-muted flex items-center gap-1 mt-0.5">
                          <MapPin className="w-3 h-3 flex-shrink-0" />
                          <span className="truncate">{stop.location}</span>
                        </p>
                      )}
                    </div>
                  </div>
                  <span className="text-xs font-mono font-bold tabular-nums text-accent flex-shrink-0 whitespace-nowrap">
                    {stop.time}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </div>
  );
}
