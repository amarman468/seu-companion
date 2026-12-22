/**
 * SEU Companion — Web Audio Alarm & Browser/SW Notification Scheduler
 */

import { getDhakaIsoDate, getDhakaNow } from "@/lib/timezone";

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

let sharedAudioContext: AudioContext | null = null;
const firedAlarmKeysInMemory = new Set<string>();

function getOrCreateAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioContextClass =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextClass) return null;

  if (!sharedAudioContext || sharedAudioContext.state === "closed") {
    sharedAudioContext = new AudioContextClass();
  }
  return sharedAudioContext;
}

/**
 * Unlocks the shared Web Audio context on a user gesture so scheduled alarms
 * triggered later from `setInterval` are not blocked by browser autoplay rules.
 * Returns true once the AudioContext is running.
 */
export function unlockAlarmAudio(): boolean {
  try {
    const ctx = getOrCreateAudioContext();
    if (!ctx) return false;
    if (ctx.state === "running") return true;
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
    return false;
  } catch {
    return false;
  }
}

export async function playAlarmSound() {
  if (typeof window === "undefined") return;

  try {
    const ctx = getOrCreateAudioContext();
    if (!ctx) return;

    if (ctx.state === "suspended") {
      await ctx.resume().catch(() => {});
    }
    if (ctx.state !== "running") return;

    const now = ctx.currentTime;
    const notes = [
      { freq: 587.33, start: 0, duration: 0.25 },
      { freq: 739.99, start: 0.22, duration: 0.25 },
      { freq: 880.0, start: 0.44, duration: 0.5 },
    ];

    notes.forEach(({ freq, start, duration }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + start);

      gain.gain.setValueAtTime(0.001, now + start);
      gain.gain.exponentialRampToValueAtTime(0.3, now + start + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + start + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + start);
      osc.stop(now + start + duration + 0.05);
    });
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

async function showClassAlarmNotification(
  courseName: string,
  room: string,
  minutesRemaining: number
) {
  playAlarmSound();

  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;

  const title = `Class Starting Soon: ${courseName}`;
  const timingText =
    minutesRemaining <= 0 ? "Starting now." : `Starts in ${minutesRemaining} min.`;
  const body = `Room: ${room || "TBA"} • ${timingText}`;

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
  const dateKey = getDhakaIsoDate(now);

  for (const cls of classes) {
    if (!cls.alarmEnabled || cls.dayOfWeek !== dhaka.dayOfWeek) continue;

    const [hStr, mStr] = cls.startTime.split(":");
    const startTotalMin = Number(hStr) * 60 + Number(mStr);
    if (!Number.isFinite(startTotalMin)) continue;

    const diffMin = startTotalMin - nowTotalMin;
    if (diffMin >= 0 && diffMin <= cls.alarmMinutesBefore) {
      const storageKey = `seu_alarm_fired:${cls.id}:${dateKey}:${cls.startTime}:${cls.alarmMinutesBefore}`;
      if (firedAlarmKeysInMemory.has(storageKey)) continue;

      let alreadyFiredInStorage = false;
      try {
        alreadyFiredInStorage = Boolean(localStorage.getItem(storageKey));
      } catch {
        // Storage unavailable (e.g. Safari Private Mode) — rely on in-memory dedup
      }

      if (alreadyFiredInStorage) {
        firedAlarmKeysInMemory.add(storageKey);
        continue;
      }

      firedAlarmKeysInMemory.add(storageKey);
      try {
        localStorage.setItem(storageKey, "1");
        if (Math.random() < 0.02) {
          const staleKeys: string[] = [];
          for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key?.startsWith("seu_alarm_fired:") && !key.includes(`:${dateKey}:`)) {
              staleKeys.push(key);
            }
          }
          staleKeys.slice(0, 100).forEach((key) => localStorage.removeItem(key));
        }
      } catch {
        // Always still ring the alarm even when localStorage throws QuotaExceededError
      }

      void showClassAlarmNotification(
        cls.courseName || cls.courseCode || "Class",
        cls.room || "TBA",
        diffMin
      );
    }
  }
}
