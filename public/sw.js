// SEU Companion Service Worker for Push Notifications & Background Alarms
self.addEventListener("install", () => {
  console.log("[SEU SW] Service worker installed");
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  console.log("[SEU SW] Service worker activated");
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let data = {
    title: "Class Alarm — SEU Companion",
    body: "Your upcoming class starts in 15 minutes! Check room number and materials.",
    icon: "/favicon.ico",
    badge: "/favicon.ico",
    url: "/dashboard/routine",
  };

  if (event.data) {
    try {
      const json = event.data.json();
      data = { ...data, ...json };
    } catch {
      data.body = event.data.text();
    }
  }

  const options = {
    body: data.body,
    icon: data.icon || "/favicon.ico",
    badge: data.badge || "/favicon.ico",
    vibrate: [200, 100, 200],
    data: {
      url: data.url || "/dashboard/routine",
    },
    actions: [
      { action: "open", title: "View Routine" },
      { action: "dismiss", title: "Dismiss" },
    ],
  };

  event.waitUntil(self.registration.showNotification(data.title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  if (event.action === "dismiss") {
    return;
  }

  const requestedUrl = event.notification.data?.url || "/dashboard/routine";
  let targetUrl = "/dashboard/routine";
  try {
    const resolved = new URL(requestedUrl, self.location.origin);
    if (resolved.origin === self.location.origin) {
      targetUrl = `${resolved.pathname}${resolved.search}${resolved.hash}`;
    }
  } catch {
    // Keep the safe same-origin fallback.
  }

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      const targetResolved = new URL(targetUrl, self.location.origin);
      for (const client of clientList) {
        try {
          const clientUrl = new URL(client.url);
          if (
            clientUrl.origin === targetResolved.origin &&
            clientUrl.pathname === targetResolved.pathname &&
            "focus" in client
          ) {
            return client.focus();
          }
        } catch {
          // Ignore malformed client URL
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
