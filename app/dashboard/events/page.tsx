"use client";
import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Calendar, Bell, MapPin, Clock, Users } from "lucide-react";
import { getEvents } from "./actions";

function getTypeColor(type: string) {
  if (type === "URGENT") return "#ef4444";
  if (type === "EVENT") return "#f59e0b";
  return "#3b82f6";
}

export default function EventsPage() {
  const [events, setEvents] = useState<unknown[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    getEvents().then((res) => {
      if (res.data) setEvents(res.data);
      setIsLoading(false);
    });
  }, []);

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Events & Announcements</h1>
        <p className="text-text-secondary text-sm mt-1">Stay updated with campus happenings</p>
      </div>
      
      {isLoading ? (
        <div className="flex items-center justify-center p-12">
          <div className="w-8 h-8 border-4 border-accent border-t-transparent rounded-full animate-spin"></div>
        </div>
      ) : (
      <div className="space-y-4">
        {events.map((event: any, i) => (
          <motion.div key={event.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="glass-card p-5">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0" style={{ backgroundColor: `${getTypeColor(event.type)}15` }}>
                {event.type === "EVENT" ? <Calendar className="w-5 h-5" style={{ color: getTypeColor(event.type) }} /> : <Bell className="w-5 h-5" style={{ color: getTypeColor(event.type) }} />}
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase" style={{ backgroundColor: `${getTypeColor(event.type)}20`, color: getTypeColor(event.type) }}>{event.type}</span>
                </div>
                <h3 className="font-semibold">{event.title}</h3>
                <p className="text-sm text-text-secondary mt-1">{event.description}</p>
                <div className="flex flex-wrap gap-3 mt-2 text-xs text-text-muted">
                  <span className="flex items-center gap-1"><Clock className="w-3 h-3" />{event.date} {event.time && `• ${event.time}`}</span>
                  {event.location && <span className="flex items-center gap-1"><MapPin className="w-3 h-3" />{event.location}</span>}
                  {event.attendees > 0 && event.type === "EVENT" && <span className="flex items-center gap-1"><Users className="w-3 h-3" />{event.attendees} going</span>}
                </div>
              </div>
              {event.type === "EVENT" && (
                <button className="px-4 py-2 rounded-xl bg-primary/15 text-primary-light text-xs font-medium hover:bg-primary/25 transition-all flex-shrink-0">RSVP</button>
              )}
            </div>
          </motion.div>
        ))}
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
