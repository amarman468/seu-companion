"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("Application route error:", error);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="text-2xl font-bold">Something went wrong</h1>
      <p className="text-text-secondary">The page could not be loaded. Please try again.</p>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="rounded-xl bg-primary px-4 py-2 font-medium text-white"
        >
          Try again
        </button>
        <Link
          href="/"
          className="rounded-xl border border-border px-4 py-2 text-sm font-medium text-text-secondary hover:text-text-primary"
        >
          Go home
        </Link>
      </div>
    </main>
  );
}
