"use client";
import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Calendar, Bell, MapPin, Clock, Check } from "lucide-react";
import { getEvents } from "./actions";

interface CampusEvent {
  id: string;
  title: string;
  description: string;
  date: string;
  time?: string;
  location?: string;
  type: string;
}

function getTypeColor(type: string) {
  if (type === "URGENT") return "#ef4444";
  if (type === "EVENT") return "#f59e0b";
  return "#3b82f6";
}

export default function EventsPage() {
  const [events, setEvents] = useState<CampusEvent[]>([]);
  const [rsvpSet, setRsvpSet] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    getEvents().then((res) => {
      try {
        const parsed = JSON.parse(localStorage.getItem("seu_rsvp_events") || "[]");
        const saved = Array.isArray(parsed)
          ? parsed.filter((x): x is string => typeof x === "string")
          : [];
        setRsvpSet(new Set(saved));
      } catch {
        // ignore storage errors
      }
      if (res.data) setEvents(res.data);
      setIsLoading(false);
    });
  }, []);

  const toggleRsvp = (id: string) => {
    setRsvpSet((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      try {
        localStorage.setItem("seu_rsvp_events", JSON.stringify([...next]));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Events &amp; Announcements</h1>
        <p className="text-text-secondary text-sm mt-1">Stay updated with campus happenings</p>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center p-12">
          <div className="w-8 h-8 border-4 border-accent border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        <div className="space-y-4">
          {events.map((event, i) => {
            const isGoing = rsvpSet.has(event.id);
            return (
              <motion.div
                key={event.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
                className="glass-card p-4 sm:p-5"
              >
                <div className="flex flex-col sm:flex-row sm:items-start gap-3.5 sm:gap-4">
                  <div className="flex items-start gap-3.5 flex-1 min-w-0">
                    <div
                      className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center flex-shrink-0"
                      style={{ backgroundColor: `${getTypeColor(event.type)}15` }}
                    >
                      {event.type === "EVENT" ? (
                        <Calendar className="w-5 h-5" style={{ color: getTypeColor(event.type) }} />
                      ) : (
                        <Bell className="w-5 h-5" style={{ color: getTypeColor(event.type) }} />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span
                          className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase"
                          style={{
                            backgroundColor: `${getTypeColor(event.type)}20`,
                            color: getTypeColor(event.type),
                          }}
                        >
                          {event.type}
                        </span>
                      </div>
                      <h3 className="font-semibold break-words">{event.title}</h3>
                      <p className="text-sm text-text-secondary mt-1 whitespace-pre-line break-words">
                        {event.description}
                      </p>
                      <div className="flex flex-wrap gap-3 mt-2 text-xs text-text-muted">
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3 flex-shrink-0" />
                          {event.date} {event.time && `• ${event.time}`}
                        </span>
                        {event.location && (
                          <span className="flex items-center gap-1">
                            <MapPin className="w-3 h-3 flex-shrink-0" />
                            <span className="break-words">{event.location}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  {event.type === "EVENT" && (
                    <button
                      onClick={() => toggleRsvp(event.id)}
                      className={`w-full sm:w-auto justify-center px-4 py-2 rounded-xl text-xs font-medium transition-all flex items-center gap-1.5 flex-shrink-0 ${
                        isGoing
                          ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                          : "bg-primary/15 text-primary-light hover:bg-primary/25"
                      }`}
                    >
                      {isGoing && <Check className="w-3.5 h-3.5" />}
                      {isGoing ? "Going" : "RSVP"}
                    </button>
                  )}
                </div>
              </motion.div>
            );
          })}
          {events.length === 0 && (
            <div className="text-center p-8 text-text-muted text-sm glass-card">
              No events or announcements found.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
