"use client";
import { useState, useEffect, useCallback, useRef } from "react";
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
} from "lucide-react";
import { getLiveBusLocations, getBusUpdates, reportBusLocation } from "./actions";
import { SEU_BUS_SCHEDULES } from "@/lib/bus-schedules";
import { getDhakaNow } from "@/lib/timezone";
import { acquireBodyScrollLock } from "@/lib/scroll-lock";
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

const VALID_ROUTE_IDS = new Set(["all", ...SEU_BUS_SCHEDULES.map((r) => r.id)]);

export default function BusPage() {
  const [activeTab, setActiveTab] = useState<"tracker" | "schedules">("tracker");

  const [updates, setUpdates] = useState<LiveBusLocation[]>([]);
  const [crowdUpdates, setCrowdUpdates] = useState<CrowdBusUpdate[]>([]);
  const [trackerRouteId, setTrackerRouteId] = useState<string>("all");
  const [trackerError, setTrackerError] = useState("");
  const [activeRouteId, setActiveRouteId] = useState(SEU_BUS_SCHEDULES[0].id);

  // Crowdsourced update modal
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportForm, setReportForm] = useState({
    route: SEU_BUS_SCHEDULES[0].name,
    location: "",
    direction: "Towards Campus",
    note: "",
  });
  const [reportError, setReportError] = useState("");
  const [isReporting, setIsReporting] = useState(false);
  const isFetchingRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    const { hour } = getDhakaNow();
    if (hour < 6 || hour >= 23) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setActiveTab("schedules");
    }
    try {
      const savedTrackerRoute = localStorage.getItem("seu_tracker_route");
      if (savedTrackerRoute && VALID_ROUTE_IDS.has(savedTrackerRoute)) {
        setTrackerRouteId(savedTrackerRoute);
      }
    } catch {
      // Storage may be unavailable in private browsing.
    }
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const handleTrackerRouteSelect = (routeId: string) => {
    if (!VALID_ROUTE_IDS.has(routeId)) return;
    setTrackerRouteId(routeId);
    try {
      localStorage.setItem("seu_tracker_route", routeId);
    } catch {
      // Keep the selection for this page session even when storage is disabled.
    }
  };

  const fetchUpdates = useCallback(async (force = false) => {
    if (!force && typeof document !== "undefined" && document.hidden) return;
    if (!force && isFetchingRef.current) return;
    isFetchingRef.current = true;
    try {
      const [live, crowd] = await Promise.all([getLiveBusLocations(), getBusUpdates()]);
      if (!mountedRef.current) return;
      if (live.success && live.data) {
        setUpdates(live.data);
        setTrackerError(crowd.error ?? "");
      } else if (live.error) {
        setTrackerError(live.error);
      } else if (crowd.error) {
        setTrackerError(crowd.error);
      }
      if (crowd.data) setCrowdUpdates(crowd.data);
    } catch (err) {
      console.error("Failed to refresh bus updates:", err);
      if (mountedRef.current) {
        setTrackerError("Unable to refresh live GPS locations. Retrying...");
      }
    } finally {
      isFetchingRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (activeTab !== "tracker") return;
    const initialTimer = window.setTimeout(() => {
      void fetchUpdates();
    }, 0);
    const interval = setInterval(() => void fetchUpdates(), 8000);
    const onVisible = () => {
      if (!document.hidden) void fetchUpdates();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(initialTimer);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [activeTab, fetchUpdates]);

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
    if (!reportForm.location.trim()) return;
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

  const activeRoute = SEU_BUS_SCHEDULES.find((r) => r.id === activeRouteId);

  const filteredUpdates =
    trackerRouteId === "all"
      ? updates
      : updates.filter((u) => u.routeId === trackerRouteId);

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
            <Bus className="w-5 h-5 sm:w-6 sm:h-6 text-info flex-shrink-0" />
            <span>University Transport</span>
          </h1>
          <p className="text-text-secondary text-sm mt-1">
            Live GPS bus tracking, student updates, and official schedules
          </p>
        </div>
        <button
          onClick={() => setShowReportModal(true)}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-primary-light to-primary text-white text-sm font-semibold hover:shadow-lg hover:shadow-primary/25 transition-all self-start sm:self-auto"
        >
          <MessageSquarePlus className="w-4 h-4" />
          Report Bus Location
        </button>
      </div>

      {/* Tabs */}
      {trackerError && activeTab === "tracker" && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-danger/10 border border-danger/20 text-danger text-xs font-medium"
        >
          {trackerError}
        </div>
      )}

      <div className="flex p-1 bg-bg-card rounded-xl border border-border/50 shadow-inner w-full max-w-sm">
        <button
          onClick={() => setActiveTab("tracker")}
          className={`flex-1 py-2 text-sm font-medium rounded-lg transition-all ${
            activeTab === "tracker"
              ? "bg-bg-dark text-text-primary shadow-sm ring-1 ring-border"
              : "text-text-muted hover:text-text-secondary"
          }`}
        >
          <div className="flex items-center justify-center gap-2">
            <Navigation className="w-4 h-4" /> Live Tracker
          </div>
        </button>
        <button
          onClick={() => setActiveTab("schedules")}
          className={`flex-1 py-2 text-sm font-medium rounded-lg transition-all ${
            activeTab === "schedules"
              ? "bg-bg-dark text-text-primary shadow-sm ring-1 ring-border"
              : "text-text-muted hover:text-text-secondary"
          }`}
        >
          <div className="flex items-center justify-center gap-2">
            <CalendarClock className="w-4 h-4" /> Schedules
          </div>
        </button>
      </div>

      <AnimatePresence>
        {activeTab === "tracker" ? (
          <motion.div
            key="tracker"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.16 }}
            className="space-y-6"
          >
            {/* Interactive Route Filter Cards */}
            <div className="flex overflow-x-auto snap-x snap-mandatory pb-2 -mx-3.5 px-3.5 sm:mx-0 sm:px-0 sm:pb-0 sm:grid sm:grid-cols-2 xl:grid-cols-3 gap-3 hide-scrollbar">
              {SEU_BUS_SCHEDULES.map((route) => {
                const isSelected = trackerRouteId === route.id;
                const isLive = updates.some((u) => u.routeId === route.id);
                return (
                  <button
                    key={route.id}
                    onClick={() => handleTrackerRouteSelect(isSelected ? "all" : route.id)}
                    className={`min-w-[220px] sm:min-w-0 flex-shrink-0 glass-card p-3.5 sm:p-4 text-left text-sm transition-all hover:bg-bg-dark hover:border-accent/50 focus:outline-none ${
                      isSelected ? "ring-2 ring-accent bg-bg-dark border-accent" : ""
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <h3 className={`font-semibold truncate ${isSelected ? "text-accent" : ""}`}>
                        {route.name}
                      </h3>
                      <span
                        className={`text-[10px] uppercase tracking-wider font-bold px-2 py-0.5 rounded-full flex-shrink-0 ${
                          isLive ? "bg-success/20 text-success" : "bg-border text-text-muted"
                        }`}
                      >
                        {isLive ? "Live" : "Offline"}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 flex-wrap text-xs text-text-muted">
                      <MapPin className={`w-3 h-3 flex-shrink-0 ${isSelected ? "text-accent" : ""}`} />
                      <span className="truncate">{route.stops[0].name}</span>{" "}
                      <ArrowRight className="w-3 h-3 mx-0.5 flex-shrink-0" /> SEU
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Unified Live GPS Map (single Leaflet instance for smooth performance) */}
            <div className="glass-card p-4 sm:p-5 border-l-4 border-l-success">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 mb-4">
                <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                  <h2 className="font-semibold text-sm sm:text-base flex items-center gap-2">
                    <Navigation className="w-4 h-4 text-success flex-shrink-0" />
                    {trackerRouteId === "all"
                      ? `All Routes (${updates.length} active)`
                      : SEU_BUS_SCHEDULES.find((r) => r.id === trackerRouteId)?.name || "Route"}
                  </h2>
                  {filteredUpdates.length > 0 && (
                    <div className="flex items-center gap-2 text-xs font-medium text-success bg-success/10 px-2.5 py-1 rounded-full animate-pulse">
                      <div className="w-2 h-2 rounded-full bg-success" /> Live
                    </div>
                  )}
                </div>
                {trackerRouteId !== "all" && (
                  <button
                    onClick={() => handleTrackerRouteSelect("all")}
                    className="text-xs text-accent hover:underline self-start sm:self-auto"
                  >
                    Show all routes
                  </button>
                )}
              </div>

              <div className="relative">
                <Map locations={filteredUpdates} />

                {filteredUpdates.length === 0 && (
                  <div className="absolute inset-0 z-20 flex items-center justify-center bg-bg-card/80 backdrop-blur-sm rounded-xl overflow-y-auto">
                    <div className="text-center p-4 sm:p-6">
                      <Bus className="w-8 h-8 text-text-muted mx-auto mb-2 opacity-50" />
                      <p className="text-text-secondary text-sm sm:text-base font-medium">
                        {trackerRouteId === "all"
                          ? "No buses are currently broadcasting live GPS."
                          : "This route is not currently broadcasting."}
                      </p>
                      <p className="text-xs text-text-muted mt-1">
                        Schedules start from 6:00 AM BST. Check crowdsourced student updates below!
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Crowdsourced Student Updates Feed */}
            <div className="glass-card p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-semibold text-sm flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-accent flex-shrink-0" />
                  <span>Crowdsourced Student Reports (Last 2 Hours)</span>
                </h2>
                <span className="text-xs text-text-muted">{crowdUpdates.length} active</span>
              </div>

              {crowdUpdates.length === 0 ? (
                <p className="text-xs text-text-muted text-center py-4">
                  No recent student sightings reported yet. Spotted a shuttle? Click &ldquo;Report Bus Location&rdquo;!
                </p>
              ) : (
                <div className="space-y-2.5">
                  {crowdUpdates.map((item) => (
                    <div
                      key={item.id}
                      className="p-3.5 rounded-xl bg-bg-card border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-accent">{item.route}</span>
                          <span className="text-[10px] px-2 py-0.5 rounded bg-primary/20 text-primary-light dark:text-sky-300">
                            {item.direction}
                          </span>
                        </div>
                        <p className="text-sm font-medium text-text-primary mt-1 break-words">
                          Spotted near <span className="text-accent">{item.location}</span>
                        </p>
                        {item.note && (
                          <p className="text-xs text-text-secondary mt-0.5 break-words">{item.note}</p>
                        )}
                      </div>
                      <div className="text-xs text-text-muted sm:text-right flex-shrink-0">
                        <div>{item.time}</div>
                        <div className="text-[11px]">by {item.reporter}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="schedules"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="space-y-6"
          >
            <div className="flex overflow-x-auto sm:flex-wrap sm:overflow-visible pb-2 sm:pb-0 -mx-3.5 px-3.5 sm:mx-0 sm:px-0 hide-scrollbar gap-2">
              {SEU_BUS_SCHEDULES.map((route) => (
                <button
                  key={route.id}
                  onClick={() => setActiveRouteId(route.id)}
                  className={`flex-shrink-0 px-4 py-2.5 rounded-xl border transition-all ${
                    activeRouteId === route.id
                      ? "bg-accent/10 border-accent/30 text-accent"
                      : "bg-bg-card border-border text-text-muted hover:border-accent/20 hover:text-text-primary"
                  }`}
                >
                  <span className="font-semibold text-sm whitespace-nowrap">
                    {route.name.split(" ")[0]} {route.name.split(" ")[1]}
                  </span>
                  <div className="text-[10px] opacity-80 mt-0.5">{route.stops.length} Stops</div>
                </button>
              ))}
            </div>

            {activeRoute && (
              <div className="glass-card p-4 sm:p-6 overflow-hidden relative">
                <div className="absolute top-0 right-0 w-32 h-32 bg-accent/5 rounded-full blur-3xl -mr-10 -mt-10 pointer-events-none" />

                <div className="flex md:items-center justify-between gap-4 mb-6 sm:mb-8 flex-col md:flex-row border-b border-border/50 pb-5 sm:pb-6">
                  <div className="min-w-0">
                    <h2 className="text-lg sm:text-xl font-bold text-accent break-words">
                      {activeRoute.name}
                    </h2>
                    <p className="text-text-muted text-sm mt-1">Official Bus Schedule</p>
                  </div>
                  <div className="flex items-center gap-3 bg-bg-card px-4 py-3 rounded-xl border border-border self-start md:self-auto flex-shrink-0">
                    <div className="w-8 h-8 rounded-full bg-danger/15 flex items-center justify-center flex-shrink-0">
                      <Bus className="w-4 h-4 text-danger" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] text-text-muted font-medium uppercase tracking-wider">
                        Return Bus
                      </p>
                      <p className="font-bold text-sm text-text-primary">
                        {activeRoute.returnTime}{" "}
                        <span className="text-text-secondary font-normal ml-1">
                          from {activeRoute.returnLocation}
                        </span>
                      </p>
                    </div>
                  </div>
                </div>

                <div className="relative pl-6 space-y-6">
                  <div className="absolute left-2.5 top-2 bottom-2 w-0.5 bg-border/50 rounded-full" />

                  {activeRoute.stops.map((stop, index) => (
                    <div key={`${stop.name}-${index}`} className="relative flex items-start gap-4 group">
                      <div
                        className={`absolute -left-[23px] w-5 h-5 rounded-full border-4 border-bg-dark flex items-center justify-center transition-colors ${
                          index === 0
                            ? "bg-accent scale-110"
                            : index === activeRoute.stops.length - 1
                              ? "bg-primary scale-110"
                              : "bg-border group-hover:bg-accent/50"
                        }`}
                      />

                      <div className="flex-1 min-w-0 bg-bg-card border border-transparent group-hover:border-border/50 p-3 -mt-2 rounded-xl transition-all">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="min-w-0">
                            <h4 className="font-semibold text-sm break-words">{stop.name}</h4>
                            {stop.location && (
                              <p className="text-xs text-text-muted mt-0.5 break-words">{stop.location}</p>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 text-accent font-mono text-sm bg-accent/5 px-2.5 py-1 rounded-md w-fit flex-shrink-0 whitespace-nowrap">
                            <Clock className="w-3.5 h-3.5 flex-shrink-0" />
                            {stop.time}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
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
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 modal-safe"
            onClick={() => setShowReportModal(false)}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Report Bus Sighting"
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="modal-surface w-full max-w-md max-h-[90dvh] flex flex-col overflow-hidden"
            >
              <div className="flex items-center justify-between px-4 sm:px-6 pt-4 sm:pt-6 pb-3 border-b border-border/60 flex-shrink-0">
                <h2 className="text-lg font-bold">Report Bus Sighting</h2>
                <button
                  onClick={() => setShowReportModal(false)}
                  aria-label="Close report modal"
                  className="p-2 -mr-1 rounded-lg hover:bg-bg-card-hover text-text-muted"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
              {reportError && (
                <div className="p-3 rounded-xl bg-danger/10 border border-danger/20 text-danger text-xs">
                  {reportError}
                </div>
              )}

              <form onSubmit={handleReportSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1.5">
                    Route
                  </label>
                  <select
                    value={reportForm.route}
                    onChange={(e) => setReportForm({ ...reportForm, route: e.target.value })}
                    className="w-full min-w-0 max-w-full px-3.5 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary focus:outline-none focus:border-accent"
                  >
                    {SEU_BUS_SCHEDULES.map((r) => (
                      <option key={r.id} value={r.name}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1.5">
                    Current Landmark / Stop *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Crossing Farmgate Flyover"
                    value={reportForm.location}
                    onChange={(e) => setReportForm({ ...reportForm, location: e.target.value })}
                    className="w-full min-w-0 max-w-full px-3.5 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1.5">
                    Direction
                  </label>
                  <select
                    value={reportForm.direction}
                    onChange={(e) => setReportForm({ ...reportForm, direction: e.target.value })}
                    className="w-full min-w-0 max-w-full px-3.5 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary focus:outline-none focus:border-accent"
                  >
                    <option value="Towards Campus">Towards Campus</option>
                    <option value="Return Trip">Return Trip</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1.5">
                    Note (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Heavy traffic, ~10m delay"
                    value={reportForm.note}
                    onChange={(e) => setReportForm({ ...reportForm, note: e.target.value })}
                    className="w-full min-w-0 max-w-full px-3.5 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isReporting}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  {isReporting ? "Submitting..." : "Share Live Update"}
                </button>
              </form>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
