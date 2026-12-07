"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RefreshCcw } from "lucide-react";
import { motion } from "framer-motion";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Dashboard error:", error);
  }, [error]);

  return (
    <div className="flex flex-col items-center justify-center min-h-[55dvh] py-8 space-y-6 text-center px-4">
      <motion.div
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="w-16 h-16 sm:w-20 sm:h-20 bg-danger/10 rounded-full flex items-center justify-center"
      >
        <AlertTriangle className="w-8 h-8 sm:w-10 sm:h-10 text-danger" />
      </motion.div>
      <div className="space-y-2 max-w-md">
        <h2 className="text-xl sm:text-2xl font-bold text-text-primary">Something went wrong!</h2>
        <p className="text-text-secondary text-sm">
          We encountered an unexpected issue while loading this page.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => reset()}
          className="inline-flex items-center justify-center gap-2 px-5 sm:px-6 py-3 bg-bg-card border border-border rounded-xl text-sm font-bold text-text-primary hover:bg-bg-card-hover hover:border-accent/50 transition-all shadow-sm"
        >
          <RefreshCcw className="w-4 h-4" /> Try again
        </button>
        <Link
          href="/dashboard"
          className="inline-flex items-center justify-center px-5 py-3 rounded-xl border border-border text-sm font-medium text-text-secondary hover:text-text-primary transition-all"
        >
          Dashboard Home
        </Link>
      </div>
    </div>
  );
}
