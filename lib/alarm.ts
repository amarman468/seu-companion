/**
 * SEU Companion — Web Audio Alarm & Browser/SW Notification Scheduler
 */

import { getDhakaNow } from "@/lib/timezone";

export interface SchedulableClass {
  id: string;
  courseName: string;
  courseCode?: string | null;
  room?: string | null;
  dayOfWeek: number;
  startTime: string;
  alarmEnabled: boolean;
  alarmMinutesBefore: number;
}

export function playAlarmSound() {
  if (typeof window === "undefined") return;

  try {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;

    const ctx = new AudioContextClass();

    const notes = [
      { freq: 587.33, start: 0, duration: 0.25 },
      { freq: 739.99, start: 0.22, duration: 0.25 },
      { freq: 880.0, start: 0.44, duration: 0.5 },
    ];

    notes.forEach(({ freq, start, duration }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, ctx.currentTime + start);

      gain.gain.setValueAtTime(0.001, ctx.currentTime + start);
      gain.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + start + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(ctx.currentTime + start);
      osc.stop(ctx.currentTime + start + duration + 0.05);
    });

    // Always close the AudioContext once playback finishes to avoid browser context exhaustion
    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1200);
  } catch (err) {
    console.error("Failed to play alarm audio:", err);
  }
}

export async function registerServiceWorker() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    return null;
  }

  try {
    const reg = await navigator.serviceWorker.register("/sw.js");
    return reg;
  } catch (err) {
    console.error("[SEU Companion] Service Worker registration failed:", err);
    return null;
  }
}

export async function requestNotificationPermission(): Promise<NotificationPermission> {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "denied";
  }

  if (Notification.permission === "granted") {
    return "granted";
  }

  return await Notification.requestPermission();
}

export async function showClassAlarmNotification(
  courseName: string,
  room: string,
  minutesRemaining: number
) {
  playAlarmSound();

  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;

  const title = `Class Starting Soon: ${courseName}`;
  const body = `Room: ${room || "TBA"} • Starts in ${minutesRemaining} min.`;

  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.showNotification(title, {
          body,
          icon: "/favicon.ico",
          badge: "/favicon.ico",
          data: { url: "/dashboard/routine" },
        });
        return;
      }
    }
    try {
      new Notification(title, { body, icon: "/favicon.ico" });
    } catch {
      // Browser notification APIs may be unavailable in embedded/mobile contexts.
    }
  } catch {
    try {
      new Notification(title, { body, icon: "/favicon.ico" });
    } catch {
      // Ignore permission and platform errors.
    }
  }
}

export function triggerAlarmDemo(courseName: string, room: string) {
  void showClassAlarmNotification(courseName, room, 15);
}

/**
 * Evaluates a user's schedule against current Dhaka time and triggers any due
 * class alarms once per calendar day.
 */
export function evaluateDueClassAlarms(classes: SchedulableClass[]) {
  if (typeof window === "undefined" || classes.length === 0) return;

  const now = new Date();
  const dhaka = getDhakaNow(now);
  const nowTotalMin = dhaka.hour * 60 + dhaka.minute;
  const dateKey = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);

  for (const cls of classes) {
    if (!cls.alarmEnabled || cls.dayOfWeek !== dhaka.dayOfWeek) continue;

    const [hStr, mStr] = cls.startTime.split(":");
    const startTotalMin = Number(hStr) * 60 + Number(mStr);
    if (!Number.isFinite(startTotalMin)) continue;

    const diffMin = startTotalMin - nowTotalMin;
    if (diffMin >= 0 && diffMin <= cls.alarmMinutesBefore) {
      const storageKey = `seu_alarm_fired:${cls.id}:${dateKey}:${cls.startTime}`;
      try {
        if (!localStorage.getItem(storageKey)) {
          localStorage.setItem(storageKey, "1");
          void showClassAlarmNotification(
            cls.courseName || cls.courseCode || "Class",
            cls.room || "TBA",
            diffMin
          );
        }
        if (Math.random() < 0.02) {
          const staleKeys: string[] = [];
          for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key?.startsWith("seu_alarm_fired:") && key !== storageKey) staleKeys.push(key);
          }
          staleKeys.slice(0, 100).forEach((key) => localStorage.removeItem(key));
        }
      } catch {
        // Storage can be disabled; allow the alarm to be retried on the next check.
      }
    }
  }
}
