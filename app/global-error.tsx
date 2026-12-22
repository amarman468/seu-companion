"use client";

import { useEffect } from "react";

function getErrorDigest(error: unknown): string | undefined {
  if (error instanceof Error && "digest" in error && typeof error.digest === "string") {
    return error.digest;
  }
  return undefined;
}

export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const digest = getErrorDigest(error);

  useEffect(() => {
    console.error("Root layout error:", error);
  }, [error]);

  return (
    <html lang="en">
      <head>
        <title>Error | SEU Companion</title>
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
      </head>
      <body
        style={{
          margin: 0,
          background: "#0b1220",
          color: "#f1f5f9",
          fontFamily: "system-ui, -apple-system, sans-serif",
        }}
      >
        <main
          style={{
            minHeight: "100dvh",
            boxSizing: "border-box",
            display: "grid",
            placeContent: "center",
            gap: 16,
            paddingTop: "calc(24px + env(safe-area-inset-top, 0px))",
            paddingRight: "calc(24px + env(safe-area-inset-right, 0px))",
            paddingBottom: "calc(24px + env(safe-area-inset-bottom, 0px))",
            paddingLeft: "calc(24px + env(safe-area-inset-left, 0px))",
            textAlign: "center",
          }}
        >
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 700 }}>Something went wrong</h1>
          <p style={{ margin: 0, color: "#94a3b8", fontSize: 15 }}>
            SEU Companion could not load right now. Please try again.
          </p>
          {digest && (
            <p style={{ margin: 0, color: "#64748b", fontSize: 12, fontFamily: "monospace" }}>
              Reference ID: {digest}
            </p>
          )}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12, justifyContent: "center" }}>
            <button
              type="button"
              onClick={() => retry()}
              style={{
                minHeight: 40,
                padding: "10px 18px",
                borderRadius: 10,
                border: "none",
                background: "#f59e0b",
                color: "#0f1724",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Try again
            </button>
            {/* Hard navigation avoids relying on Next.js router when the root layout has failed */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a
              href="/"
              style={{
                display: "inline-flex",
                alignItems: "center",
                minHeight: 40,
                padding: "10px 18px",
                borderRadius: 10,
                border: "1px solid #334155",
                color: "#f1f5f9",
                textDecoration: "none",
                fontWeight: 600,
              }}
            >
              Go home
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
