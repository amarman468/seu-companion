"use server";

import prisma from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth-guards";
import { recordAdminAudit } from "@/lib/admin-audit";
import {
  deleteSiteConfig,
  getLiveAppSettings,
  getLiveMembershipConfig,
  writeSiteConfig,
} from "@/lib/site-config";
import {
  SITE_CONFIG_KEYS,
  appSettingsSchema,
  membershipConfigSchema,
  type AppSettings,
  type MembershipConfig,
  type SiteConfigKey,
} from "@/lib/site-config-types";
import { z } from "zod";

const siteConfigKeySchema = z.enum([
  SITE_CONFIG_KEYS.appSettings,
  SITE_CONFIG_KEYS.membershipConfig,
  SITE_CONFIG_KEYS.busRoutes,
  SITE_CONFIG_KEYS.hackathons,
  SITE_CONFIG_KEYS.campusGuide,
  SITE_CONFIG_KEYS.unichatConfig,
  SITE_CONFIG_KEYS.uiConfig,
]);

export async function getAdminSiteConfig(): Promise<{
  success: boolean;
  error?: string;
  data?: {
    appSettings: AppSettings;
    membershipConfig: MembershipConfig;
    customKeys: string[];
  };
}> {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };

  try {
    const [appSettings, membershipConfig, rows] = await Promise.all([
      getLiveAppSettings(),
      getLiveMembershipConfig(),
      prisma.siteConfig.findMany({ select: { key: true } }),
    ]);

    return {
      success: true,
      data: {
        appSettings,
        membershipConfig,
        customKeys: rows.map((r) => r.key),
      },
    };
  } catch (err) {
    console.error("Failed to load admin site config:", err);
    return { success: false, error: "Failed to load site configuration." };
  }
}

export async function updateAppSettings(raw: unknown): Promise<{
  success: boolean;
  error?: string;
  data?: AppSettings;
}> {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };

  const parsed = appSettingsSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid app settings payload",
    };
  }

  try {
    await writeSiteConfig(SITE_CONFIG_KEYS.appSettings, parsed.data, authCheck.user.id);
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "config.app_settings.update",
      targetType: "SiteConfig",
      targetId: SITE_CONFIG_KEYS.appSettings,
      summary: `Updated app settings (maintenance=${parsed.data.maintenanceMode}, banner=${parsed.data.banner.enabled})`,
      metadata: {
        maintenanceMode: parsed.data.maintenanceMode,
        bannerEnabled: parsed.data.banner.enabled,
        disabledFeatures: Object.entries(parsed.data.features)
          .filter(([, enabled]) => !enabled)
          .map(([k]) => k),
      },
    });
    return { success: true, data: parsed.data };
  } catch (err) {
    console.error("Failed to update app settings:", err);
    return { success: false, error: "Failed to save app settings." };
  }
}

export async function updateMembershipConfig(raw: unknown): Promise<{
  success: boolean;
  error?: string;
  data?: MembershipConfig;
}> {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };

  const parsed = membershipConfigSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid membership config",
    };
  }

  try {
    await writeSiteConfig(SITE_CONFIG_KEYS.membershipConfig, parsed.data, authCheck.user.id);
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "config.membership.update",
      targetType: "SiteConfig",
      targetId: SITE_CONFIG_KEYS.membershipConfig,
      summary: `Updated pricing (Semester ৳${parsed.data.semesterPriceBdt}/${parsed.data.semesterDurationDays}d, Lifetime ৳${parsed.data.lifetimePriceBdt}) & payment channels`,
    });
    return { success: true, data: parsed.data };
  } catch (err) {
    console.error("Failed to update membership config:", err);
    return { success: false, error: "Failed to save pricing & payment channels." };
  }
}

export async function resetSiteConfigKey(rawKey: SiteConfigKey): Promise<{
  success: boolean;
  error?: string;
}> {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };

  const parsed = siteConfigKeySchema.safeParse(rawKey);
  if (!parsed.success) return { success: false, error: "Invalid config key" };

  try {
    await deleteSiteConfig(parsed.data);
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "config.reset",
      targetType: "SiteConfig",
      targetId: parsed.data,
      summary: `Reset ${parsed.data} back to default configuration`,
    });
    return { success: true };
  } catch (err) {
    console.error("Failed to reset site config key:", err);
    return { success: false, error: "Failed to reset configuration." };
  }
}
