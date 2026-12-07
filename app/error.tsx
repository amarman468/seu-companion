"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("Application route error:", error);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-center justify-center gap-4 pl-[calc(1rem+env(safe-area-inset-left,0px))] pr-[calc(1rem+env(safe-area-inset-right,0px))] pt-[calc(2rem+env(safe-area-inset-top,0px))] pb-[calc(2rem+env(safe-area-inset-bottom,0px))] text-center">
      <h1 className="text-2xl font-bold">Something went wrong</h1>
      <p className="text-text-secondary text-sm sm:text-base">The page could not be loaded. Please try again.</p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="inline-flex items-center justify-center min-h-10 rounded-xl bg-primary px-5 py-2.5 text-sm font-medium text-white"
        >
          Try again
        </button>
        <Link
          href="/"
          className="inline-flex items-center justify-center min-h-10 rounded-xl border border-border px-5 py-2.5 text-sm font-medium text-text-secondary hover:text-text-primary"
        >
          Go home
        </Link>
      </div>
    </main>
  );
}
