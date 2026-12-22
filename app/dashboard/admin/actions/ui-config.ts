"use server";

import prisma from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth-guards";
import { recordAdminAudit } from "@/lib/admin-audit";
import {
  deleteSiteConfig,
  getLiveUiConfig,
  writeSiteConfig,
} from "@/lib/site-config";
import {
  DEFAULT_UI_CONFIG,
  MANAGED_PAGE_PATH_SET,
  SITE_CONFIG_KEYS,
  uiConfigSchema,
  type PageOverrideConfig,
  type UiConfig,
} from "@/lib/site-config-types";

function pruneEmptyPageOverrides(config: UiConfig): UiConfig {
  const cleaned: Record<string, PageOverrideConfig> = Object.create(null);
  for (const [routePath, override] of Object.entries(config.pageOverrides)) {
    if (!MANAGED_PAGE_PATH_SET.has(routePath)) continue;
    if (
      override.customTitle ||
      override.customSubtitle ||
      override.noticeBanner ||
      override.isHiddenInNav ||
      override.isReadOnly
    ) {
      cleaned[routePath] = override;
    }
  }
  return {
    ...config,
    pageOverrides: { ...cleaned },
  };
}

export async function getAdminUiConfig(): Promise<{
  success: boolean;
  error?: string;
  data?: {
    config: UiConfig;
    isCustom: boolean;
  };
}> {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };

  try {
    const [config, row] = await Promise.all([
      getLiveUiConfig(),
      prisma.siteConfig.findUnique({
        where: { key: SITE_CONFIG_KEYS.uiConfig },
        select: { key: true },
      }),
    ]);

    return {
      success: true,
      data: {
        config,
        isCustom: Boolean(row),
      },
    };
  } catch (err) {
    console.error("Failed to load admin UI config:", err);
    return { success: false, error: "Failed to load Design & Pages Studio configuration." };
  }
}

export async function saveAdminUiConfig(raw: unknown): Promise<{
  success: boolean;
  error?: string;
  data?: UiConfig;
}> {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };

  const parsed = uiConfigSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid UI Studio configuration payload",
    };
  }

  const normalized = pruneEmptyPageOverrides(parsed.data);

  try {
    await writeSiteConfig(SITE_CONFIG_KEYS.uiConfig, normalized, authCheck.user.id);

    const overrideEntries = Object.values(normalized.pageOverrides);
    const hiddenNavCount = overrideEntries.filter((o) => o.isHiddenInNav).length;
    const readOnlyCount = overrideEntries.filter((o) => o.isReadOnly).length;
    const noticeCount = overrideEntries.filter((o) => Boolean(o.noticeBanner)).length;
    const hiddenToolsCount = normalized.modules.toolsHub.hiddenToolSlugs.length;

    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "config.ui_studio.update",
      targetType: "SiteConfig",
      targetId: SITE_CONFIG_KEYS.uiConfig,
      summary: `Updated UI Studio (accent=${normalized.theme.accentPreset}, surface=${normalized.theme.surfaceStyle}, ${overrideEntries.length} page overrides, ${hiddenToolsCount} hidden tools)`,
      metadata: {
        accentPreset: normalized.theme.accentPreset,
        surfaceStyle: normalized.theme.surfaceStyle,
        radiusScale: normalized.theme.radiusScale,
        density: normalized.theme.density,
        defaultMode: normalized.theme.defaultMode,
        reducedMotion: normalized.theme.reducedMotion,
        overrideCount: overrideEntries.length,
        hiddenNavCount,
        readOnlyCount,
        noticeCount,
        hiddenToolsCount,
      },
    });

    return { success: true, data: normalized };
  } catch (err) {
    console.error("Failed to save admin UI config:", err);
    return { success: false, error: "Failed to save Design & Pages Studio settings." };
  }
}

export async function resetAdminUiConfig(): Promise<{
  success: boolean;
  error?: string;
  data?: UiConfig;
}> {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };

  try {
    await deleteSiteConfig(SITE_CONFIG_KEYS.uiConfig);
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "config.ui_studio.reset",
      targetType: "SiteConfig",
      targetId: SITE_CONFIG_KEYS.uiConfig,
      summary: "Reset Design & Pages Studio configuration back to Studio defaults",
    });

    return { success: true, data: DEFAULT_UI_CONFIG };
  } catch (err) {
    console.error("Failed to reset admin UI config:", err);
    return { success: false, error: "Failed to reset Design & Pages Studio settings." };
  }
}
