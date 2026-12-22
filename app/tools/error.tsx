"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, Home, RefreshCcw, Wrench } from "lucide-react";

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
    <div className="mx-auto flex min-h-[60dvh] w-full max-w-lg items-center justify-center px-4 py-10">
      <div className="studio-card w-full max-w-md p-6 sm:p-8 text-center space-y-5">
        <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 flex items-center justify-center mx-auto shadow-sm">
          <AlertTriangle className="w-8 h-8" />
        </div>
        <div className="space-y-2">
          <span className="studio-pill font-mono uppercase tracking-wider text-[11px] text-accent">
            Toolkit Error
          </span>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-text-primary">
            This tool could not load
          </h1>
          <p className="text-sm text-text-secondary leading-relaxed">
            A temporary error interrupted loading this page. Try reloading the tool or browse
            another utility.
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
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:opacity-95 transition-opacity duration-150 shadow-xs"
          >
            <RefreshCcw className="w-4 h-4" /> Try again
          </button>
          <Link
            href="/tools"
            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-border/80 bg-bg-card px-4 py-2.5 text-sm font-semibold text-text-primary hover:border-border-hover transition-colors duration-150"
          >
            <Wrench className="w-4 h-4" /> All Tools
          </Link>
          <Link
            href="/"
            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-border/80 bg-bg-card px-4 py-2.5 text-sm font-semibold text-text-secondary hover:text-text-primary hover:border-border-hover transition-colors duration-150"
          >
            <Home className="w-4 h-4" /> Home
          </Link>
        </div>
      </div>
    </div>
  );
}
