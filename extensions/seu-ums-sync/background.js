"use strict";

const DEFAULT_API_BASE = "https://seu-companion.vercel.app";
const ALLOWED_API_BASES = new Set([
  "https://seu-companion.vercel.app",
  "http://localhost:3000",
]);

function normalizeApiBase(raw) {
  if (typeof raw !== "string") return DEFAULT_API_BASE;
  const trimmed = raw.trim().replace(/\/+$/, "");
  return ALLOWED_API_BASES.has(trimmed) ? trimmed : DEFAULT_API_BASE;
}

async function getSessionState() {
  const data = await chrome.storage.session.get([
    "syncToken",
    "tokenExpiresAt",
    "apiBase",
    "studentId",
    "staged",
  ]);
  const now = Date.now();
  const expired =
    data.tokenExpiresAt && Date.parse(data.tokenExpiresAt) <= now;
  if (expired && data.syncToken) {
    await chrome.storage.session.remove(["syncToken", "tokenExpiresAt"]);
    return {
      syncToken: null,
      tokenExpiresAt: null,
      apiBase: normalizeApiBase(data.apiBase),
      studentId: data.studentId || null,
      staged: data.staged || {},
    };
  }
  return {
    syncToken: data.syncToken || null,
    tokenExpiresAt: data.tokenExpiresAt || null,
    apiBase: normalizeApiBase(data.apiBase),
    studentId: data.studentId || null,
    staged: data.staged || {},
  };
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    if (!message || typeof message !== "object") {
      sendResponse({ ok: false, error: "Invalid message" });
      return;
    }

    switch (message.type) {
      case "SEU_PAIR_TOKEN": {
        const token = typeof message.token === "string" ? message.token.trim() : "";
        if (!token.startsWith("seu_sync_")) {
          sendResponse({ ok: false, error: "Invalid sync code format." });
          return;
        }
        const apiBase = normalizeApiBase(message.apiBase);
        const expiresAt =
          typeof message.expiresAt === "string"
            ? message.expiresAt
            : new Date(Date.now() + 10 * 60 * 1000).toISOString();

        await chrome.storage.session.set({
          syncToken: token,
          tokenExpiresAt: expiresAt,
          apiBase,
          studentId: typeof message.studentId === "string" ? message.studentId : null,
        });
        sendResponse({ ok: true });
        return;
      }

      case "SEU_CLEAR_TOKEN": {
        await chrome.storage.session.remove(["syncToken", "tokenExpiresAt"]);
        sendResponse({ ok: true });
        return;
      }

      case "SEU_GET_STATE": {
        const state = await getSessionState();
        sendResponse({ ok: true, state });
        return;
      }

      case "SEU_SAVE_STAGED": {
        const staged = message.staged && typeof message.staged === "object" ? message.staged : {};
        await chrome.storage.session.set({ staged });
        sendResponse({ ok: true });
        return;
      }

      case "SEU_CLEAR_STAGED": {
        await chrome.storage.session.set({ staged: {} });
        sendResponse({ ok: true });
        return;
      }

      case "SEU_CHECK_CONNECTION": {
        const state = await getSessionState();
        if (!state.syncToken) {
          sendResponse({ ok: false, error: "Not paired yet." });
          return;
        }
        const res = await fetch(`${state.apiBase}/api/ums/sync`, {
          method: "GET",
          headers: { Authorization: `Bearer ${state.syncToken}` },
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json.ok) {
          if (res.status === 401) {
            await chrome.storage.session.remove(["syncToken", "tokenExpiresAt"]);
          }
          sendResponse({ ok: false, error: json.error || `HTTP ${res.status}` });
          return;
        }
        if (json.studentId) {
          await chrome.storage.session.set({ studentId: json.studentId });
        }
        sendResponse({ ok: true, data: json });
        return;
      }

      case "SEU_PUSH_SYNC": {
        const state = await getSessionState();
        if (!state.syncToken) {
          sendResponse({
            ok: false,
            error: "No active sync code. Click Connect Extension on SEU Companion first.",
          });
          return;
        }
        const payload = message.payload;
        if (!payload || typeof payload !== "object") {
          sendResponse({ ok: false, error: "Missing sync payload." });
          return;
        }

        const res = await fetch(`${state.apiBase}/api/ums/sync`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${state.syncToken}`,
          },
          body: JSON.stringify(payload),
        });
        const json = await res.json().catch(() => ({}));

        if (!res.ok || !json.ok) {
          if (res.status === 401) {
            await chrome.storage.session.remove(["syncToken", "tokenExpiresAt"]);
          }
          sendResponse({ ok: false, error: json.error || `Sync failed (HTTP ${res.status})` });
          return;
        }

        // Single-use token is now consumed; clear from session memory immediately.
        await chrome.storage.session.remove(["syncToken", "tokenExpiresAt"]);
        await chrome.storage.session.set({ staged: {} });

        // Notify any open SEU Companion /dashboard/ums-sync tab to refresh
        try {
          const tabs = await chrome.tabs.query({
            url: [`${state.apiBase}/dashboard/ums-sync*`],
          });
          for (const tab of tabs) {
            if (tab.id) {
              chrome.tabs.sendMessage(tab.id, { type: "SEU_NOTIFY_SYNCED", result: json }).catch(() => {});
            }
          }
        } catch {
          // Non-fatal
        }

        sendResponse({ ok: true, data: json });
        return;
      }

      default:
        sendResponse({ ok: false, error: "Unknown command" });
    }
  })().catch((err) => {
    sendResponse({ ok: false, error: err instanceof Error ? err.message : "Extension error" });
  });

  return true;
});
