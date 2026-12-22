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
  } catch {
    // Table unavailable during cold static build or transient DB issue — fall back cleanly
    return null;
  }
}

export const getLiveAppSettings = unstable_cache(
  async (): Promise<AppSettings> => {
    const raw = await readSiteConfigRaw(SITE_CONFIG_KEYS.appSettings);
    return mergeAppSettings(raw);
  },
  ["site-config-app-settings-v1"],
  { revalidate: 60, tags: [CACHE_TAGS.siteConfig] }
);

export const getLiveMembershipConfig = unstable_cache(
  async (): Promise<MembershipConfig> => {
    const raw = await readSiteConfigRaw(SITE_CONFIG_KEYS.membershipConfig);
    return mergeMembershipConfig(raw);
  },
  ["site-config-membership-v1"],
  { revalidate: 60, tags: [CACHE_TAGS.siteConfig] }
);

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

export const getLiveBusRoutes = unstable_cache(
  async (): Promise<BusRoute[]> => {
    const raw = await readSiteConfigRaw(SITE_CONFIG_KEYS.busRoutes);
    return mergeBusRoutes(raw);
  },
  ["site-config-bus-routes-v1"],
  { revalidate: 300, tags: [CACHE_TAGS.siteConfig, CACHE_TAGS.busSchedules] }
);

export const getLiveHackathons = unstable_cache(
  async (): Promise<HackathonEvent[]> => {
    const raw = await readSiteConfigRaw(SITE_CONFIG_KEYS.hackathons);
    return mergeHackathons(raw);
  },
  ["site-config-hackathons-v1"],
  { revalidate: 300, tags: [CACHE_TAGS.siteConfig, CACHE_TAGS.hackathons] }
);

export const getLiveCampusGuide = unstable_cache(
  async (): Promise<CampusGuideConfig> => {
    const raw = await readSiteConfigRaw(SITE_CONFIG_KEYS.campusGuide);
    return mergeCampusGuide(raw);
  },
  ["site-config-campus-guide-v1"],
  { revalidate: 300, tags: [CACHE_TAGS.siteConfig, CACHE_TAGS.campusGuide] }
);

export const getLiveUniChatConfig = unstable_cache(
  async (): Promise<UniChatConfig> => {
    const raw = await readSiteConfigRaw(SITE_CONFIG_KEYS.unichatConfig);
    return mergeUniChatConfig(raw);
  },
  ["site-config-unichat-v1"],
  { revalidate: 60, tags: [CACHE_TAGS.siteConfig, CACHE_TAGS.unichat] }
);

export const getLiveUiConfig = unstable_cache(
  async (): Promise<UiConfig> => {
    const raw = await readSiteConfigRaw(SITE_CONFIG_KEYS.uiConfig);
    return mergeUiConfig(raw);
  },
  ["site-config-ui-v1"],
  { revalidate: 60, tags: [CACHE_TAGS.siteConfig, CACHE_TAGS.uiConfig] }
);

export async function isFeatureEnabledForRole(
  feature: FeatureFlagKey,
  role?: string | null
): Promise<boolean> {
  if (role === "ADMIN") return true;
  const settings = await getLiveAppSettings();
  return settings.features[feature] !== false;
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
    } else if (key === SITE_CONFIG_KEYS.membershipConfig) {
      revalidatePath("/activate");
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
