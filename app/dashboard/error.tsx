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

export default function DashboardError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const digest = getErrorDigest(error);

  useEffect(() => {
    console.error("Dashboard error:", error);
  }, [error]);

  return (
    <div className="flex flex-col items-center justify-center min-h-[55dvh] py-8 space-y-6 text-center px-4">
      <div className="w-16 h-16 bg-danger/10 rounded-2xl flex items-center justify-center">
        <AlertTriangle className="w-8 h-8 text-danger" />
      </div>
      <div className="space-y-2 max-w-md">
        <h2 className="text-xl sm:text-2xl font-bold text-text-primary">
          Something went wrong
        </h2>
        <p className="text-text-secondary text-sm">
          We ran into an unexpected error while loading this dashboard view.
        </p>
        {digest && <p className="text-xs font-mono text-text-muted">Reference ID: {digest}</p>}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => retry()}
          className="inline-flex items-center justify-center gap-2 px-5 sm:px-6 py-2.5 bg-amber-400 text-slate-950 rounded-xl text-sm font-semibold hover:bg-amber-300 transition-colors"
        >
          <RefreshCcw className="w-4 h-4" /> Try again
        </button>
        <Link
          href="/dashboard"
          className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl border border-border text-sm font-medium text-text-secondary hover:text-text-primary transition-colors"
        >
          Dashboard Home
        </Link>
      </div>
    </div>
  );
}
