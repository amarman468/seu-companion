"use client";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Bus, MapPin, Clock, Navigation, CalendarClock, ArrowRight } from "lucide-react";
import { getLiveBusLocations } from "./actions";
import { SEU_BUS_SCHEDULES } from "@/lib/bus-schedules";
import dynamic from "next/dynamic";

const Map = dynamic(() => import("@/components/Map"), { ssr: false });

export default function BusPage() {
  const [activeTab, setActiveTab] = useState<"tracker" | "schedules">(() => {
    if (typeof window !== "undefined") {
      const currentHour = new Date().getHours();
      // Default to tracker only during active driver portal hours (6 AM to 9 AM)
      if (currentHour >= 6 && currentHour < 9) {
        return "tracker";
      }
      return "schedules";
    }
    return "tracker"; // SSR fallback
  });
  
  // Tracker State
  const [updates, setUpdates] = useState<any[]>([]);
  const [, setIsLoading] = useState(true);
  const [trackerRouteId, setTrackerRouteId] = useState<string>("all");

  // Schedules State
  const [activeRouteId, setActiveRouteId] = useState(SEU_BUS_SCHEDULES[0].id);

  useEffect(() => {
    const savedTrackerRoute = localStorage.getItem("seu_tracker_route");
    if (savedTrackerRoute) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setTrackerRouteId(savedTrackerRoute);
    }
  }, []);

  const handleTrackerRouteSelect = (routeId: string) => {
    setTrackerRouteId(routeId);
    localStorage.setItem("seu_tracker_route", routeId);
  };

  const fetchUpdates = () => {
    getLiveBusLocations().then((res) => {
      if (res.data) setUpdates(res.data);
      setIsLoading(false);
    });
  };

  useEffect(() => {
    fetchUpdates();
    const interval = setInterval(fetchUpdates, 5000); // Poll every 5s for live effect
    return () => clearInterval(interval);
  }, []);

  const activeRoute = SEU_BUS_SCHEDULES.find(r => r.id === activeRouteId);
  
  const filteredUpdates = trackerRouteId === "all" 
    ? updates 
    : updates.filter((u: any) => u.routeId === trackerRouteId);

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-20">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2"><Bus className="w-6 h-6 text-info" />University Transport</h1>
        <p className="text-text-secondary text-sm mt-1">Live bus tracking and official schedules</p>
      </div>

      {/* Tabs */}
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

      <AnimatePresence mode="wait">
        {activeTab === "tracker" ? (
          <motion.div
            key="tracker"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="space-y-6"
          >
            {/* Interactive Routes Preview */}
            <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-3">
              {SEU_BUS_SCHEDULES.map((route) => {
                const isSelected = trackerRouteId === route.id;
                return (
                  <button 
                    key={route.id} 
                    onClick={() => handleTrackerRouteSelect(isSelected ? "all" : route.id)}
                    className={`glass-card p-4 text-left text-sm transition-all hover:bg-bg-dark hover:border-accent/50 focus:outline-none ${
                      isSelected ? "ring-2 ring-accent bg-bg-dark border-accent" : ""
                    }`}
                  >
                    <h3 className={`font-semibold mb-2 ${isSelected ? "text-accent" : ""}`}>{route.name}</h3>
                    <div className="flex items-center gap-1 flex-wrap text-xs text-text-muted">
                      <MapPin className={`w-3 h-3 ${isSelected ? "text-accent" : ""}`} />
                      {route.stops[0].name} <ArrowRight className="w-3 h-3 mx-1" /> SEU
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Live GPS Tracker Map(s) */}
            <div className="glass-card p-5 border-l-4 border-l-success">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
                <div className="flex items-center gap-3">
                  <h2 className="font-semibold flex items-center gap-2"><Navigation className="w-4 h-4 text-success" />Live GPS Tracking</h2>
                  <div className="flex items-center gap-2 text-xs font-medium text-success bg-success/10 px-2.5 py-1 rounded-full animate-pulse">
                    <div className="w-2 h-2 rounded-full bg-success"></div> Live
                  </div>
                </div>
              </div>
              
              {trackerRouteId === "all" ? (
                <div className="grid md:grid-cols-2 gap-6">
                  {SEU_BUS_SCHEDULES.map(route => {
                    const activeUpdate = updates.find((u: any) => u.routeId === route.id);
                    return (
                      <div key={route.id} className="relative overflow-hidden rounded-xl border border-border shadow-sm">
                        <div className="bg-bg-dark px-4 py-2.5 text-sm font-semibold border-b border-border text-accent flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Navigation className="w-4 h-4" />
                            {route.name}
                          </div>
                          <span className={`text-[10px] uppercase tracking-wider font-bold px-2 py-0.5 rounded-full ${activeUpdate ? 'bg-success/20 text-success' : 'bg-border text-text-muted'}`}>
                            {activeUpdate ? 'Live' : 'Offline'}
                          </span>
                        </div>
                        <div className="relative">
                          <Map locations={activeUpdate ? [activeUpdate] : []} />
                          {!activeUpdate && (
                            <div className="absolute inset-0 z-20 flex items-center justify-center bg-bg-card/40 backdrop-blur-[2px]">
                              <div className="text-center bg-bg-card/90 px-4 py-2 rounded-lg border border-border shadow-sm">
                                <p className="text-xs font-medium text-text-secondary">No active bus</p>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="relative">
                  <Map locations={filteredUpdates} />
                  
                  {filteredUpdates.length === 0 && (
                    <div className="absolute inset-0 z-20 flex items-center justify-center bg-bg-card/80 backdrop-blur-sm rounded-xl">
                      <div className="text-center p-6">
                        <Bus className="w-8 h-8 text-text-muted mx-auto mb-2 opacity-50" />
                        <p className="text-text-secondary font-medium">This route is not currently broadcasting.</p>
                        <p className="text-xs text-text-muted mt-1">Schedules start from 6:00 AM.</p>
                      </div>
                    </div>
                  )}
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
            {/* Route Selector Scroll */}
            <div className="flex overflow-x-auto pb-2 -mx-4 px-4 sm:mx-0 sm:px-0 hide-scrollbar gap-2">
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
                  <span className="font-semibold text-sm whitespace-nowrap">{route.name.split(" ")[0]} {route.name.split(" ")[1]}</span>
                  <div className="text-[10px] opacity-80 mt-0.5">{route.stops.length} Stops</div>
                </button>
              ))}
            </div>

            {/* Schedule View */}
            {activeRoute && (
              <div className="glass-card p-6 overflow-hidden relative">
                <div className="absolute top-0 right-0 w-32 h-32 bg-accent/5 rounded-full blur-3xl -mr-10 -mt-10 pointer-events-none" />
                
                <div className="flex sm:items-center justify-between gap-4 mb-8 flex-col sm:flex-row border-b border-border/50 pb-6">
                  <div>
                    <h2 className="text-xl font-bold text-accent">{activeRoute.name}</h2>
                    <p className="text-text-muted text-sm mt-1">Official Bus Schedule</p>
                  </div>
                  <div className="flex items-center gap-3 bg-bg-card px-4 py-3 rounded-xl border border-border self-start sm:self-auto">
                    <div className="w-8 h-8 rounded-full bg-error/15 flex items-center justify-center">
                      <Bus className="w-4 h-4 text-error" />
                    </div>
                    <div>
                      <p className="text-[10px] text-text-muted font-medium uppercase tracking-wider">Return Bus</p>
                      <p className="font-bold text-sm text-text-primary">{activeRoute.returnTime} <span className="text-text-secondary font-normal ml-1">from {activeRoute.returnLocation}</span></p>
                    </div>
                  </div>
                </div>

                <div className="relative pl-6 space-y-6">
                  {/* Timeline Line */}
                  <div className="absolute left-2.5 top-2 bottom-2 w-0.5 bg-border/50 rounded-full" />
                  
                  {activeRoute.stops.map((stop, index) => (
                    <div key={index} className="relative flex items-start gap-4 group">
                      {/* Timeline Dot */}
                      <div className={`absolute -left-[27px] w-5 h-5 rounded-full border-4 border-bg-dark flex items-center justify-center transition-colors ${
                        index === 0 ? "bg-accent scale-110" : 
                        index === activeRoute.stops.length - 1 ? "bg-primary scale-110" : "bg-border group-hover:bg-accent/50"
                      }`} />
                      
                      <div className="flex-1 bg-bg-card border border-transparent group-hover:border-border/50 p-3 -mt-2 rounded-xl transition-all">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <h4 className="font-semibold text-sm">{stop.name}</h4>
                            {stop.location && (
                              <p className="text-xs text-text-muted mt-0.5">{stop.location}</p>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 text-accent font-mono text-sm bg-accent/5 px-2.5 py-1 rounded-md w-fit">
                            <Clock className="w-3.5 h-3.5" />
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
    </div>
  );
}
