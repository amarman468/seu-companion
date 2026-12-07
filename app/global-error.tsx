"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Root layout error:", error);
  }, [error]);

  return (
    <html lang="en">
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
      </head>
      <body style={{ margin: 0, background: "#0a0f1c", color: "#f3f4f6", fontFamily: "system-ui, sans-serif" }}>
        <main style={{ minHeight: "100dvh", boxSizing: "border-box", display: "grid", placeContent: "center", gap: 16, padding: 24, textAlign: "center" }}>
          <h1 style={{ margin: 0 }}>Something went wrong</h1>
          <p style={{ margin: 0, color: "#94a3b8" }}>The application could not load. Please try again.</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12, justifyContent: "center" }}>
            <button type="button" onClick={reset} style={{ minHeight: 40, padding: "10px 18px", borderRadius: 10, border: "none", background: "#2563eb", color: "#fff", fontWeight: 600, cursor: "pointer" }}>
              Try again
            </button>
            <Link href="/" style={{ display: "inline-flex", alignItems: "center", minHeight: 40, padding: "10px 18px", color: "#f59e0b", textDecoration: "none", fontWeight: 600 }}>
              Go home
            </Link>
          </div>
        </main>
      </body>
    </html>
  );
}
