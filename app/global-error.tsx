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
      <body style={{ margin: 0, background: "#0a0f1c", color: "#f3f4f6", fontFamily: "system-ui, sans-serif" }}>
        <main style={{ minHeight: "100vh", display: "grid", placeContent: "center", gap: 16, padding: 24, textAlign: "center" }}>
          <h1>Something went wrong</h1>
          <p>The application could not load. Please try again.</p>
          <div style={{ display: "flex", gap: 12, justifyContent: "center" }}>
            <button type="button" onClick={reset} style={{ padding: "10px 16px", cursor: "pointer" }}>
              Try again
            </button>
            <Link href="/" style={{ padding: "10px 16px", color: "#f59e0b", textDecoration: "none" }}>
              Go home
            </Link>
          </div>
        </main>
      </body>
    </html>
  );
}
