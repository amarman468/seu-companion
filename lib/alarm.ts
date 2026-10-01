/**
 * SEU Companion — Web Audio Alarm & Push Notification Utility
 */

export function playAlarmSound() {
  if (typeof window === "undefined") return;

  try {
    const AudioContextClass =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;

    const ctx = new AudioContextClass();

    // Gentle 3-note ascending chime: D5 (587Hz) -> F#5 (739Hz) -> A5 (880Hz)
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

      // Envelope: smooth attack & exponential decay
      gain.gain.setValueAtTime(0.001, ctx.currentTime + start);
      gain.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + start + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(ctx.currentTime + start);
      osc.stop(ctx.currentTime + start + duration + 0.05);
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
    console.log("[SEU Companion] Service Worker registered:", reg.scope);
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

export function triggerAlarmDemo(courseName: string, room: string) {
  playAlarmSound();

  if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
    new Notification(`🔔 Class Starting Soon: ${courseName}`, {
      body: `Room: ${room} • Starts in 15 minutes. Grab your notebook and slides!`,
      icon: "/favicon.ico",
    });
  }
}
