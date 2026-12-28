"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Bus,
  MapPin,
  Clock,
  Navigation,
  CalendarClock,
  ArrowRight,
  MessageSquarePlus,
  X,
  Send,
  Radio,
  Lock,
  Route,
  RefreshCw,
} from "lucide-react";
import { getLiveBusLocations, getBusUpdates, reportBusLocation } from "./actions";
import { SEU_BUS_SCHEDULES, type BusRoute } from "@/lib/bus-schedules";
import { getDhakaNow, formatDhakaTime } from "@/lib/timezone";
import { acquireBodyScrollLock } from "@/lib/scroll-lock";
import { usePageOverride } from "@/components/studio/StudioContext";
import {
  StudioPageHeader,
  StudioStatCard,
  StudioSection,
  StudioEmptyState,
} from "@/components/studio/StudioUI";
import { toast } from "sonner";
import dynamic from "next/dynamic";

const Map = dynamic(() => import("@/components/Map"), { ssr: false });

interface LiveBusLocation {
  id?: string;
  routeId: string;
  routeName?: string;
  latitude: number;
  longitude: number;
  speed?: number | null;
}

interface CrowdBusUpdate {
  id: string;
  route: string;
  location: string;
  reporter: string;
  time: string;
  direction: string;
  note?: string;
}

interface BusTrackerClientProps {
  routes: BusRoute[];
  liveTrackingEnabled: boolean;
}

export default function BusTrackerClient({
  routes,
  liveTrackingEnabled,
}: BusTrackerClientProps) {
  const effectiveRoutes = routes.length > 0 ? routes : SEU_BUS_SCHEDULES;
  const validRouteIds = useMemo(
    () => new Set(["all", ...effectiveRoutes.map((r) => r.id)]),
    [effectiveRoutes]
  );

  const page = usePageOverride("/dashboard/bus");
  const isTrackingPaused = !liveTrackingEnabled && !page.isAdmin;

  const [activeTab, setActiveTab] = useState<"tracker" | "schedules">(
    isTrackingPaused ? "schedules" : "tracker"
  );

  const [updates, setUpdates] = useState<LiveBusLocation[]>([]);
  const [crowdUpdates, setCrowdUpdates] = useState<CrowdBusUpdate[]>([]);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [trackerRouteId, setTrackerRouteId] = useState<string>("all");
  const [trackerError, setTrackerError] = useState("");
  const [activeRouteId, setActiveRouteId] = useState(effectiveRoutes[0]?.id ?? "");

  // Crowdsourced update modal
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportForm, setReportForm] = useState({
    route: effectiveRoutes[0]?.name ?? "",
    location: "",
    direction: "Towards Campus",
    note: "",
  });
  const [reportError, setReportError] = useState("");
  const [isReporting, setIsReporting] = useState(false);
  const requestSeqRef = useRef(0);
  const mountedRef = useRef(true);
  const pollInFlightRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    const { hour } = getDhakaNow();
    if (isTrackingPaused || hour < 6 || hour >= 23) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setActiveTab("schedules");
    }
    try {
      const savedTrackerRoute = localStorage.getItem("seu_tracker_route");
      if (savedTrackerRoute && validRouteIds.has(savedTrackerRoute)) {
        setTrackerRouteId(savedTrackerRoute);
      }
    } catch {
      // Storage may be unavailable in private browsing.
    }
    return () => {
      mountedRef.current = false;
    };
  }, [isTrackingPaused, validRouteIds]);

  const handleTrackerRouteSelect = (routeId: string) => {
    if (!validRouteIds.has(routeId)) return;
    setTrackerRouteId(routeId);
    try {
      localStorage.setItem("seu_tracker_route", routeId);
    } catch {
      // Keep the selection for this page session even when storage is disabled.
    }
  };

  const fetchUpdates = useCallback(async (force = false) => {
    if (isTrackingPaused) return;
    if (!force && typeof document !== "undefined" && document.hidden) return;
    const reqId = ++requestSeqRef.current;
    try {
      const [live, crowd] = await Promise.all([getLiveBusLocations(), getBusUpdates()]);
      if (!mountedRef.current || reqId !== requestSeqRef.current) return;
      if (live.success && live.data) {
        setUpdates(live.data);
        setLastSyncedAt(new Date());
        setTrackerError(crowd.error ?? "");
      } else if (live.error) {
        setTrackerError(live.error);
      } else if (crowd.error) {
        setTrackerError(crowd.error);
      }
      if (crowd.data) setCrowdUpdates(crowd.data);
    } catch (err) {
      console.error("Failed to refresh bus updates:", err);
      if (mountedRef.current && reqId === requestSeqRef.current) {
        setTrackerError("Unable to refresh live GPS locations. Retrying...");
      }
    }
  }, [isTrackingPaused]);

  useEffect(() => {
    if (activeTab !== "tracker" || isTrackingPaused) return;
    let cancelled = false;
    let timerId: number | null = null;

    const scheduleNext = (delayMs: number) => {
      if (cancelled) return;
      if (timerId !== null) window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        timerId = null;
        void runPoll();
      }, delayMs);
    };

    const runPoll = async () => {
      if (cancelled) return;
      if (pollInFlightRef.current) {
        scheduleNext(8000);
        return;
      }
      pollInFlightRef.current = true;
      try {
        await fetchUpdates();
      } finally {
        pollInFlightRef.current = false;
        scheduleNext(8000);
      }
    };

    scheduleNext(0);
    const onVisible = () => {
      if (!document.hidden && !cancelled) {
        if (timerId !== null) {
          window.clearTimeout(timerId);
          timerId = null;
        }
        void runPoll();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [activeTab, fetchUpdates, isTrackingPaused]);

  useEffect(() => {
    if (!showReportModal) return;
    const releaseLock = acquireBodyScrollLock();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowReportModal(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      releaseLock();
    };
  }, [showReportModal]);

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportForm.location.trim() || page.isReadOnlyForUser || isTrackingPaused) return;
    setIsReporting(true);
    setReportError("");
    try {
      const res = await reportBusLocation(reportForm);
      if (res.success) {
        setShowReportModal(false);
        setReportForm((prev) => ({ ...prev, location: "", note: "" }));
        toast.success("Bus sighting shared with SEU students!");
        void fetchUpdates(true);
      } else {
        setReportError(res.error || "Failed to submit update");
      }
    } catch {
      setReportError("Could not submit your update. Please try again.");
    } finally {
      setIsReporting(false);
    }
  };

  const activeRoute =
    effectiveRoutes.find((r) => r.id === activeRouteId) ?? effectiveRoutes[0];
  const selectedTrackerRoute = useMemo(
    () =>
      trackerRouteId === "all"
        ? null
        : effectiveRoutes.find((r) => r.id === trackerRouteId) ?? null,
    [trackerRouteId, effectiveRoutes]
  );

  const routePolyline = useMemo(
    () =>
      selectedTrackerRoute
        ? {
            id: selectedTrackerRoute.id,
            color: selectedTrackerRoute.color,
            stops: selectedTrackerRoute.stops,
          }
        : null,
    [selectedTrackerRoute]
  );

  const filteredUpdates =
    trackerRouteId === "all"
      ? updates
      : updates.filter((u) => u.routeId === trackerRouteId);

  const reportingDisabled = page.isReadOnlyForUser || isTrackingPaused;

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      <StudioPageHeader
        routePath="/dashboard/bus"
        icon={<Bus className="w-5 h-5" />}
        iconAccent="from-cyan-400 to-blue-500"
        title="Live Bus Tracker"
        subtitle="Real-time SEU shuttle telemetry, crowdsourced sightings, and official schedules"
        statusPill={
          isTrackingPaused ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/12 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[11px] font-semibold">
              <Lock className="w-3 h-3" />
              Live GPS paused
            </span>
          ) : updates.length > 0 ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/12 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-[11px] font-semibold font-mono tabular-nums">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              {updates.length} Live GPS
            </span>
          ) : (
            <span className="studio-pill font-mono tabular-nums">6 AM – 11 PM BST</span>
          )
        }
        actions={
          <button
            type="button"
            disabled={reportingDisabled}
            onClick={() => {
              setReportError("");
              setShowReportModal(true);
            }}
            title={
              isTrackingPaused
                ? "Live bus tracking is temporarily paused"
                : page.isReadOnlyForUser
                  ? "Bus reporting is currently read-only"
                  : "Report a shuttle sighting"
            }
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs sm:text-sm font-semibold hover:brightness-105 transition-colors disabled:opacity-45 disabled:cursor-not-allowed shadow-sm"
          >
            {reportingDisabled ? (
              <Lock className="w-4 h-4" />
            ) : (
              <MessageSquarePlus className="w-4 h-4" />
            )}
            Report Sighting
          </button>
        }
      />

      {isTrackingPaused && (
        <div
          role="status"
          className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs sm:text-sm flex items-center gap-2.5"
        >
          <Lock className="w-4 h-4 flex-shrink-0" />
          <span>
            Live GPS tracking and crowdsourced sightings are currently paused by Campus Admin. Official route schedules remain available below.
          </span>
        </div>
      )}

      {/* Live Telemetry Status Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StudioStatCard
          icon={<Radio className="w-4 h-4" />}
          iconClassName={
            updates.length > 0
              ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
              : "bg-bg-sidebar text-text-muted"
          }
          label="Live GPS Shuttles"
          value={isTrackingPaused ? "Paused" : updates.length}
          hint={
            isTrackingPaused
              ? "Paused by Campus Admin"
              : updates.length > 0
                ? "Broadcasting now"
                : "Standby mode"
          }
        />
        <StudioStatCard
          icon={<MapPin className="w-4 h-4" />}
          iconClassName="bg-amber-500/12 text-amber-600 dark:text-amber-400"
          label="Student Reports"
          value={crowdUpdates.length}
          hint="Active last 2 hours"
        />
        <StudioStatCard
          icon={<Route className="w-4 h-4" />}
          iconClassName="bg-cyan-500/12 text-cyan-600 dark:text-cyan-400"
          label="Official Routes"
          value={effectiveRoutes.length}
          hint="SEU Permanent Campus"
        />
        <StudioStatCard
          icon={<RefreshCw className="w-4 h-4" />}
          iconClassName="bg-blue-500/12 text-blue-600 dark:text-blue-400"
          label="Telemetry Sync"
          value={isTrackingPaused ? "Off" : lastSyncedAt ? formatDhakaTime(lastSyncedAt) : "Ready"}
          hint={isTrackingPaused ? "Schedules active" : "Auto-polls every 8s"}
        />
      </div>

      {trackerError && activeTab === "tracker" && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-danger/10 border border-danger/25 text-danger text-xs font-medium"
        >
          {trackerError}
        </div>
      )}

      {/* Segmented Tracker <-> Schedules Tabs */}
      <div
        role="tablist"
        aria-label="Bus workspace views"
        className="inline-flex p-1 bg-bg-sidebar/70 rounded-xl border border-border/80 w-full max-w-sm"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "tracker"}
          disabled={isTrackingPaused}
          onClick={() => setActiveTab("tracker")}
          className={`flex-1 py-2 px-3 text-xs sm:text-sm font-semibold rounded-lg transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
            activeTab === "tracker"
              ? "bg-bg-card text-text-primary shadow-sm border border-border/80"
              : "text-text-muted hover:text-text-primary border border-transparent"
          }`}
        >
          <span className="inline-flex items-center justify-center gap-2">
            <Navigation className="w-4 h-4 text-accent" />
            Live Tracker
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "schedules"}
          onClick={() => setActiveTab("schedules")}
          className={`flex-1 py-2 px-3 text-xs sm:text-sm font-semibold rounded-lg transition-colors ${
            activeTab === "schedules"
              ? "bg-bg-card text-text-primary shadow-sm border border-border/80"
              : "text-text-muted hover:text-text-primary border border-transparent"
          }`}
        >
          <span className="inline-flex items-center justify-center gap-2">
            <CalendarClock className="w-4 h-4 text-accent" />
            Schedules
          </span>
        </button>
      </div>

      <AnimatePresence mode="wait">
        {activeTab === "tracker" && !isTrackingPaused ? (
          <motion.div
            key="tracker"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="space-y-5"
          >
            {/* Route Selector Pills / Cards */}
            <div className="flex overflow-x-auto snap-x snap-mandatory pb-2 -mx-3.5 px-3.5 sm:mx-0 sm:px-0 sm:pb-0 sm:grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5 hide-scrollbar">
              {effectiveRoutes.map((route) => {
                const isSelected = trackerRouteId === route.id;
                const isLive = updates.some((u) => u.routeId === route.id);
                return (
                  <button
                    key={route.id}
                    type="button"
                    onClick={() => handleTrackerRouteSelect(isSelected ? "all" : route.id)}
                    className={`min-w-[215px] sm:min-w-0 flex-shrink-0 studio-card studio-card-interactive p-3.5 text-left transition-colors focus:outline-none ${
                      isSelected ? "ring-2 ring-accent border-accent/60 bg-bg-card-hover" : ""
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                          style={{ backgroundColor: route.color }}
                        />
                        <h3
                          className={`font-bold text-xs sm:text-sm truncate ${
                            isSelected ? "text-accent" : "text-text-primary"
                          }`}
                        >
                          {route.shortName || route.name}
                        </h3>
                      </div>
                      <span
                        className={`text-[10px] uppercase tracking-wider font-bold px-2 py-0.5 rounded-full flex-shrink-0 ${
                          isLive
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30"
                            : "bg-bg-sidebar text-text-muted border border-border/80"
                        }`}
                      >
                        {isLive ? "Live" : "Offline"}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 text-[11px] text-text-muted">
                      <MapPin
                        className={`w-3 h-3 flex-shrink-0 ${isSelected ? "text-accent" : ""}`}
                      />
                      <span className="truncate">{route.stops[0]?.name || "Start"}</span>
                      <ArrowRight className="w-3 h-3 mx-0.5 flex-shrink-0" />
                      <span className="font-semibold text-text-secondary">SEU</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Unified Live GPS Map */}
            <StudioSection
              title={
                selectedTrackerRoute
                  ? selectedTrackerRoute.name
                  : `All Routes Radar (${updates.length} active)`
              }
              subtitle={
                selectedTrackerRoute
                  ? `${selectedTrackerRoute.stops.length} official stops · Return ${selectedTrackerRoute.returnTime}`
                  : "Live telemetry markers + Locate Me"
              }
              badge={
                filteredUpdates.length > 0 ? (
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-500/12 border border-emerald-500/30 px-2.5 py-0.5 rounded-full">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    Live
                  </span>
                ) : null
              }
              actions={
                trackerRouteId !== "all" ? (
                  <button
                    type="button"
                    onClick={() => handleTrackerRouteSelect("all")}
                    className="px-3 py-1.5 rounded-lg bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-accent transition-colors"
                  >
                    Show all routes
                  </button>
                ) : null
              }
              bodyClassName="p-3.5 sm:p-4 space-y-3"
            >
              <div className="relative">
                <Map
                  locations={filteredUpdates}
                  routePolyline={routePolyline}
                  showLocateMe
                />

                {filteredUpdates.length === 0 && (
                  <div className="pointer-events-none absolute inset-x-3 bottom-3 z-20 flex justify-center">
                    <div className="pointer-events-auto max-w-md w-full px-4 py-3 rounded-2xl bg-bg-card/95 backdrop-blur-md border border-border shadow-lg flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-cyan-500/12 border border-cyan-500/25 text-cyan-600 dark:text-cyan-400 flex items-center justify-center flex-shrink-0">
                        <Bus className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-bold text-text-primary leading-snug">
                          {trackerRouteId === "all"
                            ? "No buses broadcasting live GPS right now"
                            : "This route is not currently broadcasting GPS"}
                        </p>
                        <p className="text-[11px] text-text-muted mt-0.5 leading-snug">
                          Shuttles operate 6:00 AM – 11:00 PM BST. Check student sightings below or tap route stops on the map.
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </StudioSection>

            {/* Crowdsourced Student Updates Feed */}
            <StudioSection
              title="Crowdsourced Student Sightings"
              subtitle="Live updates shared by SEU commuters over the last 2 hours"
              badge={
                <span className="studio-pill font-mono tabular-nums">
                  {crowdUpdates.length} active
                </span>
              }
            >
              {crowdUpdates.length === 0 ? (
                <StudioEmptyState
                  icon={<MapPin className="w-6 h-6" />}
                  iconAccent="from-cyan-400 to-blue-500"
                  title="No recent sightings reported"
                  description="Spotted an SEU shuttle along your route? Share a quick landmark sighting to help fellow students time their commute."
                  className="border-0 shadow-none bg-transparent py-8"
                  action={
                    !reportingDisabled ? (
                      <button
                        type="button"
                        onClick={() => {
                          setReportError("");
                          setShowReportModal(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-semibold hover:brightness-105 transition-colors"
                      >
                        <MessageSquarePlus className="w-3.5 h-3.5" />
                        Report First Sighting
                      </button>
                    ) : null
                  }
                />
              ) : (
                <div className="space-y-2.5">
                  {crowdUpdates.map((item) => (
                    <div
                      key={item.id}
                      className="p-3.5 rounded-xl bg-bg-sidebar/50 border border-border/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-accent">{item.route}</span>
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-cyan-500/12 border border-cyan-500/25 text-cyan-700 dark:text-cyan-400">
                            {item.direction}
                          </span>
                        </div>
                        <p className="text-sm font-medium text-text-primary mt-1 break-words">
                          Spotted near <span className="text-accent font-semibold">{item.location}</span>
                        </p>
                        {item.note && (
                          <p className="text-xs text-text-secondary mt-0.5 break-words">
                            {item.note}
                          </p>
                        )}
                      </div>
                      <div className="text-xs text-text-muted sm:text-right flex-shrink-0">
                        <div className="font-mono tabular-nums font-semibold text-text-secondary">
                          {item.time}
                        </div>
                        <div className="text-[11px] mt-0.5">by {item.reporter}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </StudioSection>
          </motion.div>
        ) : (
          <motion.div
            key="schedules"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.16 }}
            className="space-y-5"
          >
            {/* Route Selector Pills */}
            <div className="flex overflow-x-auto sm:flex-wrap sm:overflow-visible pb-2 sm:pb-0 -mx-3.5 px-3.5 sm:mx-0 sm:px-0 hide-scrollbar gap-2">
              {effectiveRoutes.map((route) => {
                const active = activeRoute?.id === route.id;
                return (
                  <button
                    key={route.id}
                    type="button"
                    onClick={() => setActiveRouteId(route.id)}
                    className={`flex-shrink-0 px-3.5 py-2.5 rounded-xl border text-left transition-colors ${
                      active
                        ? "bg-accent/12 border-accent/40 text-accent"
                        : "bg-bg-card border-border/80 text-text-secondary hover:border-border-hover hover:text-text-primary"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2 h-2 rounded-full flex-shrink-0"
                        style={{ backgroundColor: route.color }}
                      />
                      <span className="font-bold text-xs sm:text-sm whitespace-nowrap">
                        {route.shortName || route.name}
                      </span>
                    </div>
                    <div className="text-[10px] font-mono tabular-nums opacity-80 mt-0.5 pl-4">
                      {route.stops.length} stops
                    </div>
                  </button>
                );
              })}
            </div>

            {activeRoute && (
              <StudioSection
                title={activeRoute.name}
                subtitle={`Official morning pickup schedule · ${activeRoute.stops.length} stops`}
                badge={
                  <span
                    className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                    style={{ backgroundColor: activeRoute.color }}
                  />
                }
                actions={
                  <div className="flex items-center gap-2.5 bg-bg-card px-3 py-2 rounded-xl border border-border/80">
                    <div className="w-7 h-7 rounded-lg bg-danger/12 text-danger flex items-center justify-center flex-shrink-0">
                      <Bus className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] text-text-muted font-semibold uppercase tracking-wider leading-none">
                        Return Bus
                      </p>
                      <p className="font-bold font-mono tabular-nums text-xs text-text-primary mt-0.5">
                        {activeRoute.returnTime}{" "}
                        <span className="font-sans text-text-muted font-normal">
                          · {activeRoute.returnLocation}
                        </span>
                      </p>
                    </div>
                  </div>
                }
              >
                <div className="relative pl-7 space-y-3">
                  <div className="absolute left-2.5 top-3 bottom-3 w-0.5 bg-border/80 rounded-full" />

                  {activeRoute.stops.map((stop, index) => {
                    const isStart = index === 0;
                    const isEnd = index === activeRoute.stops.length - 1;
                    return (
                      <div key={`${stop.name}-${index}`} className="relative flex items-start gap-3">
                        <div
                          className={`absolute -left-[25px] top-3.5 w-4 h-4 rounded-full border-[3px] border-bg-card flex items-center justify-center ${
                            isStart
                              ? "bg-accent"
                              : isEnd
                                ? "bg-emerald-500"
                                : "bg-border-hover"
                          }`}
                        />

                        <div className="flex-1 min-w-0 bg-bg-sidebar/45 border border-border/80 hover:border-border-hover p-3.5 rounded-xl transition-colors">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-[10px] font-mono tabular-nums font-bold text-text-muted">
                                  #{String(index + 1).padStart(2, "0")}
                                </span>
                                <h4 className="font-bold text-sm text-text-primary break-words">
                                  {stop.name}
                                </h4>
                              </div>
                              {stop.location && (
                                <p className="text-xs text-text-muted mt-0.5 break-words pl-6">
                                  {stop.location}
                                </p>
                              )}
                            </div>
                            <div className="inline-flex items-center gap-1.5 text-accent font-mono tabular-nums text-xs font-bold bg-accent/10 border border-accent/25 px-2.5 py-1 rounded-lg w-fit flex-shrink-0 whitespace-nowrap">
                              <Clock className="w-3.5 h-3.5 flex-shrink-0" />
                              {stop.time}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </StudioSection>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Report Crowdsourced Bus Location Modal */}
      <AnimatePresence>
        {showReportModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm modal-safe"
            onClick={() => setShowReportModal(false)}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Report Bus Sighting"
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={(e) => e.stopPropagation()}
              className="modal-surface w-full max-w-md max-h-[90dvh] flex flex-col overflow-hidden"
            >
              <div className="flex items-center justify-between px-5 py-4 border-b border-border/80 bg-bg-sidebar/40 flex-shrink-0">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-text-primary">
                    Report Bus Sighting
                  </h2>
                  <p className="text-[11px] text-text-muted mt-0.5">
                    Visible to SEU commuters for 2 hours
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowReportModal(false)}
                  aria-label="Close report modal"
                  className="p-2 -mr-1 rounded-xl hover:bg-bg-card-hover text-text-muted hover:text-text-primary transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-4">
                {reportError && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-danger/10 border border-danger/25 text-danger text-xs font-medium"
                  >
                    {reportError}
                  </div>
                )}

                <form onSubmit={handleReportSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                      Route
                    </label>
                    <select
                      value={reportForm.route}
                      onChange={(e) => setReportForm({ ...reportForm, route: e.target.value })}
                      className="studio-input w-full min-w-0 max-w-full px-3.5 py-2.5 text-base sm:text-sm"
                    >
                      {effectiveRoutes.map((r) => (
                        <option key={r.id} value={r.name}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                      Current Landmark / Stop <span className="text-danger">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Crossing Farmgate Flyover"
                      value={reportForm.location}
                      onChange={(e) => setReportForm({ ...reportForm, location: e.target.value })}
                      className="studio-input w-full min-w-0 max-w-full px-3.5 py-2.5 text-base sm:text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                      Direction
                    </label>
                    <select
                      value={reportForm.direction}
                      onChange={(e) => setReportForm({ ...reportForm, direction: e.target.value })}
                      className="studio-input w-full min-w-0 max-w-full px-3.5 py-2.5 text-base sm:text-sm"
                    >
                      <option value="Towards Campus">Towards Campus</option>
                      <option value="Return Trip">Return Trip</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                      Note (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Heavy traffic, ~10m delay"
                      value={reportForm.note}
                      onChange={(e) => setReportForm({ ...reportForm, note: e.target.value })}
                      className="studio-input w-full min-w-0 max-w-full px-3.5 py-2.5 text-base sm:text-sm"
                    />
                  </div>

                  <div className="flex gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowReportModal(false)}
                      className="flex-1 py-2.5 rounded-xl bg-bg-card border border-border hover:border-border-hover text-sm font-semibold text-text-secondary hover:text-text-primary transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isReporting || reportingDisabled}
                      className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 font-semibold text-sm inline-flex items-center justify-center gap-2 hover:brightness-105 transition-colors disabled:opacity-50"
                    >
                      <Send className="w-4 h-4" />
                      {isReporting ? "Submitting..." : "Share Sighting"}
                    </button>
                  </div>
                </form>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
