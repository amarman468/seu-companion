"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { SessionProvider } from "next-auth/react";
import { MotionConfig } from "framer-motion";
import { Toaster } from "sonner";
import { ThemeProvider, useTheme } from "@/components/ThemeProvider";
import { COMMAND_PALETTE_OPEN_EVENT } from "@/lib/command-palette-trigger";

const LazyCommandPalette = dynamic(
  () => import("@/components/CommandPalette").then((m) => m.CommandPalette),
  { ssr: false }
);

const LazyFloatingAIWidget = dynamic(
  () => import("@/components/FloatingAIWidget").then((m) => m.FloatingAIWidget),
  { ssr: false }
);

function DeferredGlobalWidgets() {
  const [paletteMounted, setPaletteMounted] = useState(false);
  const [aiReady, setAiReady] = useState(false);

  // Only download & mount the 30-icon CommandPalette chunk on first Ctrl+K / Search click
  useEffect(() => {
    if (paletteMounted) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteMounted(true);
      }
    };
    const onOpen = () => setPaletteMounted(true);

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener(COMMAND_PALETTE_OPEN_EVENT, onOpen);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener(COMMAND_PALETTE_OPEN_EVENT, onOpen);
    };
  }, [paletteMounted]);

  // Defer FloatingAIWidget hydration until the browser is idle so initial paint stays fast
  useEffect(() => {
    if (typeof window === "undefined") return;
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === "function") {
      const id = win.requestIdleCallback(() => setAiReady(true), { timeout: 600 });
      return () => win.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(() => setAiReady(true), 250);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <>
      {paletteMounted && <LazyCommandPalette initialOpen />}
      {aiReady && <LazyFloatingAIWidget />}
    </>
  );
}

function ThemeAwareToaster() {
  const { theme } = useTheme();
  return <Toaster theme={theme} richColors position="top-right" closeButton />;
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <MotionConfig reducedMotion="user">
        <ThemeProvider>
          {children}
          <DeferredGlobalWidgets />
          <ThemeAwareToaster />
        </ThemeProvider>
      </MotionConfig>
    </SessionProvider>
  );
}
