"use client";

import { createContext, useContext, useEffect } from "react";
import { useSession } from "next-auth/react";
import {
  DEFAULT_APP_SETTINGS,
  DEFAULT_UI_CONFIG,
  type AppSettings,
  type PageOverrideConfig,
  type UiConfig,
} from "@/lib/site-config-types";

const StudioConfigContext = createContext<UiConfig>(DEFAULT_UI_CONFIG);
const SiteFeaturesContext = createContext<AppSettings["features"]>(
  DEFAULT_APP_SETTINGS.features
);

export function StudioProvider({
  uiConfig = DEFAULT_UI_CONFIG,
  features = DEFAULT_APP_SETTINGS.features,
  children,
}: {
  uiConfig?: UiConfig;
  features?: AppSettings["features"];
  children: React.ReactNode;
}) {
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.accent = uiConfig.theme.accentPreset;
    root.dataset.surface = uiConfig.theme.surfaceStyle;
    root.dataset.radius = uiConfig.theme.radiusScale;
    root.dataset.density = uiConfig.theme.density;
    if (uiConfig.theme.reducedMotion) {
      root.dataset.reducedMotion = "true";
    } else {
      delete root.dataset.reducedMotion;
    }
  }, [
    uiConfig.theme.accentPreset,
    uiConfig.theme.surfaceStyle,
    uiConfig.theme.radiusScale,
    uiConfig.theme.density,
    uiConfig.theme.reducedMotion,
  ]);

  return (
    <StudioConfigContext.Provider value={uiConfig}>
      <SiteFeaturesContext.Provider value={features}>
        {children}
      </SiteFeaturesContext.Provider>
    </StudioConfigContext.Provider>
  );
}

export function useUiConfig(): UiConfig {
  return useContext(StudioConfigContext);
}

export function useSiteFeatures(): AppSettings["features"] {
  return useContext(SiteFeaturesContext);
}

export interface ResolvedPageOverride {
  override: PageOverrideConfig | null;
  isAdmin: boolean;
  isHiddenInNav: boolean;
  isReadOnlyFlag: boolean;
  isReadOnlyForUser: boolean;
  noticeBanner: string;
  noticeVariant: "info" | "warning" | "accent";
  resolveTitle: (fallback: string) => string;
  resolveSubtitle: (fallback: string) => string;
}

export function usePageOverride(routePath?: string): ResolvedPageOverride {
  const ui = useUiConfig();
  const { data: session } = useSession();
  const isAdmin = (session?.user as { role?: string } | undefined)?.role === "ADMIN";
  const override = routePath ? ui.pageOverrides[routePath] ?? null : null;

  return {
    override,
    isAdmin,
    isHiddenInNav: Boolean(override?.isHiddenInNav),
    isReadOnlyFlag: Boolean(override?.isReadOnly),
    isReadOnlyForUser: Boolean(override?.isReadOnly && !isAdmin),
    noticeBanner: override?.noticeBanner?.trim() || "",
    noticeVariant: override?.noticeVariant ?? "info",
    resolveTitle: (fallback: string) => override?.customTitle?.trim() || fallback,
    resolveSubtitle: (fallback: string) => override?.customSubtitle?.trim() || fallback,
  };
}
