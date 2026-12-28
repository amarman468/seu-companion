import "server-only";

import { unstable_cache, revalidatePath, revalidateTag } from "next/cache";
import type { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { CACHE_TAGS } from "@/lib/cache-tags";
import {
  DEFAULT_APP_SETTINGS,
  DEFAULT_CAMPUS_GUIDE,
  DEFAULT_UI_CONFIG,
  DEFAULT_UNICHAT_CONFIG,
  SITE_CONFIG_KEYS,
  buildChannelsFromConfig,
  buildPlansFromConfig,
  getDefaultMembershipConfig,
  mergeAppSettings,
  mergeBusRoutes,
  mergeCampusGuide,
  mergeHackathons,
  mergeMembershipConfig,
  mergeUiConfig,
  mergeUniChatConfig,
  type AppSettings,
  type CampusGuideConfig,
  type FeatureFlagKey,
  type MembershipConfig,
  type SiteConfigKey,
  type UiConfig,
  type UniChatConfig,
} from "@/lib/site-config-types";
import type { BusRoute } from "@/lib/bus-schedules";
import type { HackathonEvent } from "@/lib/hackathons-data";
import type { MembershipPlan, PaymentChannels, PlanCode } from "@/lib/membership";

async function readSiteConfigRaw(key: SiteConfigKey): Promise<unknown | null> {
  try {
    const row = await prisma.siteConfig.findUnique({
      where: { key },
      select: { value: true },
    });
    return row ? row.value : null;
  } catch (err) {
    // Allow fallback cleanly during static Next.js build when DB may be unreachable,
    // but rethrow at runtime so unstable_cache NEVER caches transient DB outages as defaults.
    if (process.env.NEXT_PHASE === "phase-production-build") {
      return null;
    }
    throw err;
  }
}

const getCachedAppSettings = unstable_cache(
  async (): Promise<AppSettings> => {
    const raw = await readSiteConfigRaw(SITE_CONFIG_KEYS.appSettings);
    return mergeAppSettings(raw);
  },
  ["site-config-app-settings-v1"],
  { revalidate: 60, tags: [CACHE_TAGS.siteConfig] }
);

export async function getLiveAppSettings(): Promise<AppSettings> {
  try {
    return await getCachedAppSettings();
  } catch (err) {
    console.error("[site-config] Failed to load app_settings:", err);
    return DEFAULT_APP_SETTINGS;
  }
}

const getCachedMembershipConfig = unstable_cache(
  async (): Promise<MembershipConfig> => {
    const raw = await readSiteConfigRaw(SITE_CONFIG_KEYS.membershipConfig);
    return mergeMembershipConfig(raw);
  },
  ["site-config-membership-v1"],
  { revalidate: 60, tags: [CACHE_TAGS.siteConfig] }
);

export async function getLiveMembershipConfig(): Promise<MembershipConfig> {
  try {
    return await getCachedMembershipConfig();
  } catch (err) {
    console.error("[site-config] Failed to load membership_config:", err);
    return getDefaultMembershipConfig();
  }
}

export async function getLiveMembershipPlansAndChannels(): Promise<{
  config: MembershipConfig;
  plans: Record<PlanCode, MembershipPlan>;
  channels: PaymentChannels;
}> {
  const config = await getLiveMembershipConfig();
  return {
    config,
    plans: buildPlansFromConfig(config),
    channels: buildChannelsFromConfig(config),
  };
}

const getCachedBusRoutes = unstable_cache(
  async (): Promise<BusRoute[]> => {
    const raw = await readSiteConfigRaw(SITE_CONFIG_KEYS.busRoutes);
    return mergeBusRoutes(raw);
  },
  ["site-config-bus-routes-v1"],
  { revalidate: 300, tags: [CACHE_TAGS.siteConfig, CACHE_TAGS.busSchedules] }
);

export async function getLiveBusRoutes(): Promise<BusRoute[]> {
  try {
    return await getCachedBusRoutes();
  } catch (err) {
    console.error("[site-config] Failed to load bus_routes:", err);
    return mergeBusRoutes(null);
  }
}

const getCachedHackathons = unstable_cache(
  async (): Promise<HackathonEvent[]> => {
    const raw = await readSiteConfigRaw(SITE_CONFIG_KEYS.hackathons);
    return mergeHackathons(raw);
  },
  ["site-config-hackathons-v1"],
  { revalidate: 300, tags: [CACHE_TAGS.siteConfig, CACHE_TAGS.hackathons] }
);

export async function getLiveHackathons(): Promise<HackathonEvent[]> {
  try {
    return await getCachedHackathons();
  } catch (err) {
    console.error("[site-config] Failed to load hackathons:", err);
    return mergeHackathons(null);
  }
}

const getCachedCampusGuide = unstable_cache(
  async (): Promise<CampusGuideConfig> => {
    const raw = await readSiteConfigRaw(SITE_CONFIG_KEYS.campusGuide);
    return mergeCampusGuide(raw);
  },
  ["site-config-campus-guide-v1"],
  { revalidate: 300, tags: [CACHE_TAGS.siteConfig, CACHE_TAGS.campusGuide] }
);

export async function getLiveCampusGuide(): Promise<CampusGuideConfig> {
  try {
    return await getCachedCampusGuide();
  } catch (err) {
    console.error("[site-config] Failed to load campus_guide:", err);
    return DEFAULT_CAMPUS_GUIDE;
  }
}

const getCachedUniChatConfig = unstable_cache(
  async (): Promise<UniChatConfig> => {
    const raw = await readSiteConfigRaw(SITE_CONFIG_KEYS.unichatConfig);
    return mergeUniChatConfig(raw);
  },
  ["site-config-unichat-v1"],
  { revalidate: 60, tags: [CACHE_TAGS.siteConfig, CACHE_TAGS.unichat] }
);

export async function getLiveUniChatConfig(): Promise<UniChatConfig> {
  try {
    return await getCachedUniChatConfig();
  } catch (err) {
    console.error("[site-config] Failed to load unichat_config:", err);
    return DEFAULT_UNICHAT_CONFIG;
  }
}

const getCachedUiConfig = unstable_cache(
  async (): Promise<UiConfig> => {
    const raw = await readSiteConfigRaw(SITE_CONFIG_KEYS.uiConfig);
    return mergeUiConfig(raw);
  },
  ["site-config-ui-v1"],
  { revalidate: 60, tags: [CACHE_TAGS.siteConfig, CACHE_TAGS.uiConfig] }
);

export async function getLiveUiConfig(): Promise<UiConfig> {
  try {
    return await getCachedUiConfig();
  } catch (err) {
    console.error("[site-config] Failed to load ui_config:", err);
    return DEFAULT_UI_CONFIG;
  }
}

export async function isFeatureEnabledForRole(
  feature: FeatureFlagKey,
  role?: string | null
): Promise<boolean> {
  if (role === "ADMIN") return true;
  const settings = await getLiveAppSettings();
  return settings.features[feature] !== false;
}

export async function isPageReadOnlyForRole(
  routePaths: string | string[],
  role?: string | null
): Promise<boolean> {
  if (role === "ADMIN") return false;
  const ui = await getLiveUiConfig();
  const paths = Array.isArray(routePaths) ? routePaths : [routePaths];
  return paths.some((p) => Boolean(ui.pageOverrides[p]?.isReadOnly));
}

export async function assertPageWritable(
  routePaths: string | string[],
  role?: string | null,
  label = "This workspace"
): Promise<string | null> {
  if (await isPageReadOnlyForRole(routePaths, role)) {
    return `${label} is currently set to read-only by Campus Admin.`;
  }
  return null;
}

export async function writeSiteConfig(
  key: SiteConfigKey,
  value: unknown,
  adminId?: string | null
): Promise<void> {
  await prisma.siteConfig.upsert({
    where: { key },
    update: {
      value: value as Prisma.InputJsonValue,
      updatedById: adminId || null,
    },
    create: {
      key,
      value: value as Prisma.InputJsonValue,
      updatedById: adminId || null,
    },
  });
  revalidateSiteConfigKey(key);
}

export async function deleteSiteConfig(key: SiteConfigKey): Promise<void> {
  await prisma.siteConfig.deleteMany({ where: { key } });
  revalidateSiteConfigKey(key);
}

export function revalidateSiteConfigKey(key: SiteConfigKey): void {
  const tags: string[] = [CACHE_TAGS.siteConfig];
  if (key === SITE_CONFIG_KEYS.busRoutes) tags.push(CACHE_TAGS.busSchedules);
  if (key === SITE_CONFIG_KEYS.hackathons) tags.push(CACHE_TAGS.hackathons);
  if (key === SITE_CONFIG_KEYS.campusGuide) tags.push(CACHE_TAGS.campusGuide);
  if (key === SITE_CONFIG_KEYS.unichatConfig) tags.push(CACHE_TAGS.unichat);
  if (key === SITE_CONFIG_KEYS.uiConfig) tags.push(CACHE_TAGS.uiConfig);

  for (const tag of tags) {
    try {
      revalidateTag(tag, { expire: 0 });
    } catch {
      // Ignore outside request context
    }
  }

  try {
    if (key === SITE_CONFIG_KEYS.appSettings) {
      revalidatePath("/", "layout");
      revalidatePath("/login");
      revalidatePath("/register");
    } else if (key === SITE_CONFIG_KEYS.membershipConfig) {
      revalidatePath("/activate");
      revalidatePath("/login");
      revalidatePath("/register");
      revalidatePath("/tools/course-catalog");
      revalidatePath("/dashboard/admin");
      revalidatePath("/");
    } else if (key === SITE_CONFIG_KEYS.busRoutes) {
      revalidatePath("/tools/bus");
      revalidatePath("/dashboard/bus");
      revalidatePath("/dashboard/bus/driver");
    } else if (key === SITE_CONFIG_KEYS.hackathons) {
      revalidatePath("/tools/hackathons");
    } else if (key === SITE_CONFIG_KEYS.campusGuide) {
      revalidatePath("/tools/seu-hub");
    } else if (key === SITE_CONFIG_KEYS.unichatConfig) {
      revalidatePath("/dashboard/chat");
    } else if (key === SITE_CONFIG_KEYS.uiConfig) {
      revalidatePath("/", "layout");
    }
  } catch {
    // Ignore outside request context
  }
}

export {
  DEFAULT_APP_SETTINGS,
  DEFAULT_CAMPUS_GUIDE,
  DEFAULT_UI_CONFIG,
  DEFAULT_UNICHAT_CONFIG,
  getDefaultMembershipConfig,
};
