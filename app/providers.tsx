"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import dynamic from "next/dynamic";
import { SessionProvider, useSession } from "next-auth/react";
import { MotionConfig } from "framer-motion";
import { Toaster } from "sonner";
import { ThemeProvider, useTheme } from "@/components/ThemeProvider";
import { SiteBanner, MaintenanceGate } from "@/components/SiteBanner";
import { StudioProvider } from "@/components/studio/StudioContext";
import { COMMAND_PALETTE_OPEN_EVENT } from "@/lib/command-palette-trigger";
import { isDriverPortalPath } from "@/lib/role-access";
import {
  DEFAULT_APP_SETTINGS,
  DEFAULT_UI_CONFIG,
  type AppSettings,
  type UiConfig,
} from "@/lib/site-config-types";

const LazyCommandPalette = dynamic(
  () => import("@/components/CommandPalette").then((m) => m.CommandPalette),
  { ssr: false }
);

const LazyFloatingAIWidget = dynamic(
  () => import("@/components/FloatingAIWidget").then((m) => m.FloatingAIWidget),
  { ssr: false }
);

function isFloatingAiHiddenRoute(pathname: string | null): boolean {
  if (!pathname) return false;
  return (
    pathname === "/login" ||
    pathname === "/register" ||
    pathname.startsWith("/activate") ||
    pathname.startsWith("/dashboard/ai") ||
    pathname.startsWith("/dashboard/chat") ||
    pathname.startsWith("/dashboard/admin") ||
    pathname.startsWith("/dashboard/bus/driver")
  );
}

function DeferredGlobalWidgets({
  floatingAiEnabled,
  showQuickJump,
}: {
  floatingAiEnabled: boolean;
  showQuickJump: boolean;
}) {
  const pathname = usePathname();
  const { data: session } = useSession();
  const userRole = (session?.user as { role?: string } | undefined)?.role;
  const isAdmin = userRole === "ADMIN";
  const isDriverBlocked = userRole === "DRIVER" || isDriverPortalPath(pathname);
  const allowQuickJump = showQuickJump && !isDriverBlocked;
  const [paletteMounted, setPaletteMounted] = useState(false);
  const [aiReady, setAiReady] = useState(false);
  const hideAiWidget = isFloatingAiHiddenRoute(pathname) || (!floatingAiEnabled && !isAdmin);

  // Only download & mount the CommandPalette chunk on first Ctrl+K / Search click
  useEffect(() => {
    if (!allowQuickJump || paletteMounted) return;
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
  }, [allowQuickJump, paletteMounted]);

  // Defer FloatingAIWidget hydration until the browser is idle so initial paint stays fast
  // and skip loading the markdown/AI widget chunk entirely on hidden routes
  useEffect(() => {
    if (typeof window === "undefined" || hideAiWidget || aiReady) return;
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
  }, [hideAiWidget, aiReady]);

  return (
    <>
      {allowQuickJump && paletteMounted && <LazyCommandPalette initialOpen />}
      {aiReady && !hideAiWidget && <LazyFloatingAIWidget />}
    </>
  );
}

function ThemeAwareToaster() {
  const { theme } = useTheme();
  return (
    <Toaster
      theme={theme}
      richColors
      position="top-right"
      closeButton
      offset={{
        top: "calc(4.5rem + var(--site-banner-h, 0px) + env(safe-area-inset-top, 0px))",
        right: "calc(1rem + env(safe-area-inset-right, 0px))",
      }}
      mobileOffset={{
        top: "calc(4rem + var(--site-banner-h, 0px) + env(safe-area-inset-top, 0px))",
        left: "calc(0.75rem + env(safe-area-inset-left, 0px))",
        right: "calc(0.75rem + env(safe-area-inset-right, 0px))",
      }}
    />
  );
}

export function Providers({
  children,
  siteSettings = DEFAULT_APP_SETTINGS,
  uiConfig = DEFAULT_UI_CONFIG,
}: {
  children: React.ReactNode;
  siteSettings?: AppSettings;
  uiConfig?: UiConfig;
}) {
  const floatingAiEnabled =
    siteSettings.features.floatingAiWidget && siteSettings.features.aiChat;

  return (
    <SessionProvider>
      <StudioProvider uiConfig={uiConfig} features={siteSettings.features}>
        <MotionConfig reducedMotion={uiConfig.theme.reducedMotion ? "always" : "user"}>
          <ThemeProvider>
            <SiteBanner banner={siteSettings.banner} />
            <MaintenanceGate
              maintenanceMode={siteSettings.maintenanceMode}
              maintenanceMessage={siteSettings.maintenanceMessage}
            >
              {children}
              <DeferredGlobalWidgets
                floatingAiEnabled={floatingAiEnabled}
                showQuickJump={uiConfig.theme.showQuickJump}
              />
            </MaintenanceGate>
            <ThemeAwareToaster />
          </ThemeProvider>
        </MotionConfig>
      </StudioProvider>
    </SessionProvider>
  );
}
