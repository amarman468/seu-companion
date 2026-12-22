"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, LayoutDashboard, RefreshCcw } from "lucide-react";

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
    <div className="flex items-center justify-center min-h-[60dvh] py-8 px-4">
      <div className="studio-card w-full max-w-md p-6 sm:p-8 text-center space-y-5">
        <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-rose-400 to-red-500 text-slate-950 flex items-center justify-center mx-auto shadow-sm">
          <AlertTriangle className="w-8 h-8" />
        </div>
        <div className="space-y-2">
          <span className="studio-pill font-mono uppercase tracking-wider text-[11px] text-danger">
            Dashboard Error
          </span>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-text-primary">
            Something went wrong
          </h2>
          <p className="text-text-secondary text-sm leading-relaxed">
            We ran into an unexpected error while loading this dashboard view.
          </p>
          {digest && (
            <p className="inline-flex items-center px-2.5 py-1 rounded-lg bg-bg-sidebar/70 border border-border/80 text-[11px] font-mono tabular-nums text-text-muted">
              Reference ID: {digest}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => retry()}
            className="inline-flex items-center justify-center gap-2 min-h-10 px-5 py-2.5 bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 rounded-xl text-sm font-bold hover:opacity-95 transition-opacity duration-150 shadow-xs"
          >
            <RefreshCcw className="w-4 h-4" /> Try again
          </button>
          <Link
            href="/dashboard"
            className="inline-flex items-center justify-center gap-1.5 min-h-10 px-5 py-2.5 rounded-xl bg-bg-card border border-border/80 text-sm font-semibold text-text-secondary hover:text-text-primary hover:border-border-hover transition-colors duration-150"
          >
            <LayoutDashboard className="w-4 h-4" /> Dashboard Home
          </Link>
        </div>
      </div>
    </div>
  );
}
