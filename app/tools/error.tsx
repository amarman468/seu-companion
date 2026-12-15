"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RefreshCcw } from "lucide-react";

function getErrorDigest(error: unknown): string | undefined {
  if (error instanceof Error && "digest" in error && typeof error.digest === "string") {
    return error.digest;
  }
  return undefined;
}

export default function ToolsError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const digest = getErrorDigest(error);

  useEffect(() => {
    console.error("Public tool route error:", error);
  }, [error]);

  return (
    <div className="mx-auto flex min-h-[55dvh] max-w-lg flex-col items-center justify-center gap-5 py-10 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-danger/10 text-danger">
        <AlertTriangle className="h-7 w-7" />
      </div>
      <div className="space-y-2">
        <h1 className="text-xl sm:text-2xl font-bold text-text-primary">
          This tool could not load
        </h1>
        <p className="text-sm text-text-secondary">
          A temporary error interrupted loading this page. Try reloading the tool or browse another
          utility.
        </p>
        {digest && (
          <p className="text-xs font-mono text-text-muted">Reference ID: {digest}</p>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => retry()}
          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-amber-300 transition-colors"
        >
          <RefreshCcw className="h-4 w-4" /> Try again
        </button>
        <Link
          href="/tools"
          className="inline-flex min-h-10 items-center justify-center rounded-xl border border-border bg-bg-card px-5 py-2.5 text-sm font-medium text-text-primary hover:border-accent/50 transition-colors"
        >
          All Tools
        </Link>
        <Link
          href="/"
          className="inline-flex min-h-10 items-center justify-center rounded-xl border border-border px-4 py-2.5 text-sm font-medium text-text-secondary hover:text-text-primary transition-colors"
        >
          Home
        </Link>
      </div>
    </div>
  );
}
