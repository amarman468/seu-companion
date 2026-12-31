"use strict";

(function () {
  const ALLOWED_ORIGINS = new Set([
    "https://seu-companion.vercel.app",
    "http://localhost:3000",
  ]);

  if (!ALLOWED_ORIGINS.has(window.location.origin)) return;

  const VERSION = chrome.runtime.getManifest().version || "1.0.0";

  window.addEventListener("message", (event) => {
    if (event.source !== window || event.origin !== window.location.origin) return;
    const msg = event.data;
    if (!msg || typeof msg !== "object") return;

    if (msg.type === "SEU_UMS_EXT_PING") {
      window.postMessage(
        { type: "SEU_UMS_EXT_PONG", version: VERSION },
        window.location.origin
      );
      return;
    }

    if (msg.type === "SEU_UMS_EXT_PAIR" && typeof msg.token === "string") {
      chrome.runtime.sendMessage(
        {
          type: "SEU_PAIR_TOKEN",
          token: msg.token,
          expiresAt: msg.expiresAt,
          apiBase: window.location.origin,
          studentId: msg.studentId,
        },
        (res) => {
          if (res && res.ok) {
            window.postMessage(
              { type: "SEU_UMS_EXT_PAIRED", version: VERSION },
              window.location.origin
            );
          }
        }
      );
      return;
    }

    if (msg.type === "SEU_UMS_EXT_CLEAR") {
      chrome.runtime.sendMessage({ type: "SEU_CLEAR_TOKEN" });
    }
  });

  chrome.runtime.onMessage.addListener((message) => {
    if (message && message.type === "SEU_NOTIFY_SYNCED") {
      window.postMessage(
        { type: "SEU_UMS_EXT_SYNCED", result: message.result },
        window.location.origin
      );
    }
  });

  // Proactively announce presence once loaded on /dashboard/ums-sync
  window.postMessage({ type: "SEU_UMS_EXT_PONG", version: VERSION }, window.location.origin);
})();
