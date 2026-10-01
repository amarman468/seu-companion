"use client";

import { useEffect } from "react";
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
    <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-6 text-center px-4">
      <motion.div 
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="w-20 h-20 bg-error/10 rounded-full flex items-center justify-center"
      >
        <AlertTriangle className="w-10 h-10 text-error" />
      </motion.div>
      <div className="space-y-2 max-w-md">
        <h2 className="text-2xl font-bold text-text-primary">Something went wrong!</h2>
        <p className="text-text-secondary text-sm">
          We encountered an unexpected issue while loading this page.
        </p>
      </div>
      <button
        onClick={() => reset()}
        className="flex items-center gap-2 px-6 py-3 bg-bg-card border border-border rounded-xl text-sm font-bold text-text-primary hover:bg-bg-card-hover hover:border-accent/50 transition-all shadow-sm"
      >
        <RefreshCcw className="w-4 h-4" /> Try again
      </button>
    </div>
  );
}
