"use client";

import { useEffect } from "react";
import Link from "next/link";

function getErrorDigest(error: unknown): string | undefined {
  if (error instanceof Error && "digest" in error && typeof error.digest === "string") {
    return error.digest;
  }
  return undefined;
}

export default function ErrorPage({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const digest = getErrorDigest(error);

  useEffect(() => {
    console.error("Application route error:", error);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-center justify-center gap-4 pl-[calc(1rem+env(safe-area-inset-left,0px))] pr-[calc(1rem+env(safe-area-inset-right,0px))] pt-[calc(2rem+env(safe-area-inset-top,0px))] pb-[calc(2rem+env(safe-area-inset-bottom,0px))] text-center">
      <h1 className="text-2xl font-bold text-text-primary">Something went wrong</h1>
      <p className="text-text-secondary text-sm sm:text-base">
        The page could not be loaded. Try again or return home.
      </p>
      {digest && <p className="text-xs font-mono text-text-muted">Reference ID: {digest}</p>}
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => retry()}
          className="inline-flex items-center justify-center min-h-10 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-amber-300 transition-colors"
        >
          Try again
        </button>
        <Link
          href="/tools"
          className="inline-flex items-center justify-center min-h-10 rounded-xl border border-border px-5 py-2.5 text-sm font-medium text-text-secondary hover:text-text-primary transition-colors"
        >
          Browse tools
        </Link>
        <Link
          href="/"
          className="inline-flex items-center justify-center min-h-10 rounded-xl border border-border px-5 py-2.5 text-sm font-medium text-text-secondary hover:text-text-primary transition-colors"
        >
          Go home
        </Link>
      </div>
    </main>
  );
}
