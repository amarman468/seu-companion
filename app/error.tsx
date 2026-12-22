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
    <main className="min-h-dvh w-full bg-bg-dark text-text-primary flex items-center justify-center pl-[calc(1rem+env(safe-area-inset-left,0px))] pr-[calc(1rem+env(safe-area-inset-right,0px))] pt-[calc(2rem+env(safe-area-inset-top,0px))] pb-[calc(2rem+env(safe-area-inset-bottom,0px))]">
      <div className="studio-card w-full max-w-md p-6 sm:p-8 text-center space-y-5">
        <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-rose-400 to-red-500 text-slate-950 flex items-center justify-center mx-auto shadow-sm">
          <AlertTriangle className="w-8 h-8" />
        </div>
        <div className="space-y-2">
          <span className="studio-pill font-mono uppercase tracking-wider text-[11px] text-danger">
            Application Error
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary">
            Something went wrong
          </h1>
          <p className="text-text-secondary text-sm leading-relaxed">
            The page could not be loaded. Try reloading or return to the workspace.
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
            className="inline-flex items-center justify-center gap-1.5 min-h-10 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:opacity-95 transition-opacity duration-150 shadow-xs"
          >
            <RefreshCcw className="w-4 h-4" /> Try again
          </button>
          <Link
            href="/tools"
            className="inline-flex items-center justify-center gap-1.5 min-h-10 rounded-xl bg-bg-card border border-border/80 px-4 py-2.5 text-sm font-semibold text-text-primary hover:border-border-hover transition-colors duration-150"
          >
            <Wrench className="w-4 h-4" /> Browse tools
          </Link>
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-1.5 min-h-10 rounded-xl bg-bg-card border border-border/80 px-4 py-2.5 text-sm font-semibold text-text-secondary hover:text-text-primary hover:border-border-hover transition-colors duration-150"
          >
            <Home className="w-4 h-4" /> Go home
          </Link>
        </div>
      </div>
    </main>
  );
}
