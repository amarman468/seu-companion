import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_UI_CONFIG,
  MANAGED_PAGES_CATALOG,
  SITE_CONFIG_KEYS,
  UI_ACCENT_PRESETS,
  mergeUiConfig,
  uiConfigSchema,
  type UiConfig,
} from "@/lib/site-config-types";

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  getLiveUiConfig: vi.fn(),
  writeSiteConfig: vi.fn(),
  deleteSiteConfig: vi.fn(),
  recordAdminAudit: vi.fn(),
  siteConfigFindUnique: vi.fn(),
}));

vi.mock("@/lib/auth-guards", () => ({
  requireAdmin: mocks.requireAdmin,
}));

vi.mock("@/lib/site-config", () => ({
  getLiveUiConfig: mocks.getLiveUiConfig,
  writeSiteConfig: mocks.writeSiteConfig,
  deleteSiteConfig: mocks.deleteSiteConfig,
}));

vi.mock("@/lib/admin-audit", () => ({
  recordAdminAudit: mocks.recordAdminAudit,
}));

vi.mock("@/lib/prisma", () => ({
  default: {
    siteConfig: {
      findUnique: mocks.siteConfigFindUnique,
    },
  },
}));

import {
  getAdminUiConfig,
  resetAdminUiConfig,
  saveAdminUiConfig,
} from "@/app/dashboard/admin/actions/ui-config";

const ADMIN_AUTH_OK = {
  ok: true as const,
  user: {
    id: "admin_usr_001",
    role: "ADMIN" as const,
    name: "Campus Admin",
    email: "admin@seu.edu.bd",
    membershipStatus: "ACTIVE" as const,
    membershipExpiresAt: null,
    hasActiveMembership: true,
  },
};

const NON_ADMIN_AUTH_ERR = {
  ok: false as const,
  status: 403 as const,
  error: "Unauthorized: Admin access required",
};

function makeCustomConfig(overrides?: Partial<UiConfig>): UiConfig {
  return {
    ...DEFAULT_UI_CONFIG,
    brand: {
      ...DEFAULT_UI_CONFIG.brand,
      ...(overrides?.brand ?? {}),
    },
    theme: {
      ...DEFAULT_UI_CONFIG.theme,
      ...(overrides?.theme ?? {}),
    },
    dashboardHome: {
      ...DEFAULT_UI_CONFIG.dashboardHome,
      ...(overrides?.dashboardHome ?? {}),
    },
    modules: {
      forum: {
        ...DEFAULT_UI_CONFIG.modules.forum,
        ...(overrides?.modules?.forum ?? {}),
      },
      mart: {
        ...DEFAULT_UI_CONFIG.modules.mart,
        ...(overrides?.modules?.mart ?? {}),
      },
      toLet: {
        ...DEFAULT_UI_CONFIG.modules.toLet,
        ...(overrides?.modules?.toLet ?? {}),
      },
      questionBank: {
        ...DEFAULT_UI_CONFIG.modules.questionBank,
        ...(overrides?.modules?.questionBank ?? {}),
      },
      faculty: {
        ...DEFAULT_UI_CONFIG.modules.faculty,
        ...(overrides?.modules?.faculty ?? {}),
      },
      toolsHub: {
        ...DEFAULT_UI_CONFIG.modules.toolsHub,
        ...(overrides?.modules?.toolsHub ?? {}),
      },
    },
    pageOverrides: overrides?.pageOverrides ?? {},
  };
}

describe("UI Studio Config Schema & mergeUiConfig", () => {
  it("exposes 6 accent presets and 32 managed pages in catalog", () => {
    expect(UI_ACCENT_PRESETS).toHaveLength(6);
    expect(MANAGED_PAGES_CATALOG).toHaveLength(32);
  });

  it("returns DEFAULT_UI_CONFIG for null, undefined, primitives, and empty object", () => {
    expect(mergeUiConfig(null)).toEqual(DEFAULT_UI_CONFIG);
    expect(mergeUiConfig(undefined)).toEqual(DEFAULT_UI_CONFIG);
    expect(mergeUiConfig("invalid")).toEqual(DEFAULT_UI_CONFIG);
    expect(mergeUiConfig(42)).toEqual(DEFAULT_UI_CONFIG);
    expect(mergeUiConfig({})).toEqual(DEFAULT_UI_CONFIG);
  });

  it("deep-merges partial overrides while preserving untouched defaults", () => {
    const merged = mergeUiConfig({
      theme: {
        accentPreset: "emerald",
        surfaceStyle: "glass",
        reducedMotion: true,
      },
      brand: {
        badgeText: "Fall 2026 Studio",
      },
      dashboardHome: {
        showPrayerTimes: false,
        defaultQuickActionIds: ["chat", "exams", "bus"],
      },
      modules: {
        forum: {
          allowAnonymous: false,
          maxPostLength: 6500,
        },
        toolsHub: {
          hiddenToolSlugs: ["hackathons", "codeshare"],
        },
      },
    });

    expect(merged.theme.accentPreset).toBe("emerald");
    expect(merged.theme.surfaceStyle).toBe("glass");
    expect(merged.theme.reducedMotion).toBe(true);
    expect(merged.theme.radiusScale).toBe(DEFAULT_UI_CONFIG.theme.radiusScale);
    expect(merged.theme.density).toBe(DEFAULT_UI_CONFIG.theme.density);

    expect(merged.brand.badgeText).toBe("Fall 2026 Studio");
    expect(merged.brand.siteNamePrefix).toBe(DEFAULT_UI_CONFIG.brand.siteNamePrefix);

    expect(merged.dashboardHome.showPrayerTimes).toBe(false);
    expect(merged.dashboardHome.showOfficialNotices).toBe(true);
    expect(merged.dashboardHome.defaultQuickActionIds).toEqual(["chat", "exams", "bus"]);

    expect(merged.modules.forum.allowAnonymous).toBe(false);
    expect(merged.modules.forum.maxPostLength).toBe(6500);
    expect(merged.modules.mart.maxActiveListingsPerUser).toBe(
      DEFAULT_UI_CONFIG.modules.mart.maxActiveListingsPerUser
    );
    expect(merged.modules.toolsHub.hiddenToolSlugs).toEqual(["hackathons", "codeshare"]);
  });

  it("falls back to DEFAULT_UI_CONFIG when accentPreset is invalid", () => {
    const merged = mergeUiConfig({
      theme: {
        accentPreset: "neon-ultraviolet",
      },
    });

    expect(merged).toEqual(DEFAULT_UI_CONFIG);
    expect(merged.theme.accentPreset).toBe("amber");
  });

  it("strips empty pageOverrides while preserving and normalizing active overrides", () => {
    const merged = mergeUiConfig({
      pageOverrides: {
        "/dashboard/empty": {
          customTitle: "   ",
          customSubtitle: "",
          noticeBanner: "   ",
          noticeVariant: "info",
          isHiddenInNav: false,
          isReadOnly: false,
        },
        "/dashboard/broken": {
          noticeVariant: "not-a-variant",
        },
        "/dashboard/forum": {
          customTitle: "  SEU Q&A Lounge  ",
          noticeBanner: "Midterm discussion guidelines active.",
          noticeVariant: "warning",
          isReadOnly: true,
        },
        "/tools/bus": {
          isHiddenInNav: true,
        },
      },
    });

    expect(merged.pageOverrides["/dashboard/empty"]).toBeUndefined();
    expect(merged.pageOverrides["/dashboard/broken"]).toBeUndefined();
    expect(merged.pageOverrides["/dashboard/forum"]).toEqual({
      customTitle: "SEU Q&A Lounge",
      customSubtitle: "",
      noticeBanner: "Midterm discussion guidelines active.",
      noticeVariant: "warning",
      isHiddenInNav: false,
      isReadOnly: true,
    });
    expect(merged.pageOverrides["/tools/bus"]).toEqual({
      customTitle: "",
      customSubtitle: "",
      noticeBanner: "",
      noticeVariant: "info",
      isHiddenInNav: true,
      isReadOnly: false,
    });
  });

  it("rejects out-of-range and non-integer module numbers", () => {
    // Forum maxPostLength bounds: 200..10000
    expect(mergeUiConfig({ modules: { forum: { maxPostLength: 50 } } })).toEqual(
      DEFAULT_UI_CONFIG
    );
    expect(mergeUiConfig({ modules: { forum: { maxPostLength: 25000 } } })).toEqual(
      DEFAULT_UI_CONFIG
    );

    // Campus Mart maxActiveListingsPerUser bounds: 1..50
    expect(mergeUiConfig({ modules: { mart: { maxActiveListingsPerUser: 0 } } })).toEqual(
      DEFAULT_UI_CONFIG
    );
    expect(mergeUiConfig({ modules: { mart: { maxActiveListingsPerUser: 99 } } })).toEqual(
      DEFAULT_UI_CONFIG
    );

    // Question Bank maxFilesPerSubmission bounds: 1..10 (int)
    expect(mergeUiConfig({ modules: { questionBank: { maxFilesPerSubmission: 0 } } })).toEqual(
      DEFAULT_UI_CONFIG
    );
    expect(mergeUiConfig({ modules: { questionBank: { maxFilesPerSubmission: 15 } } })).toEqual(
      DEFAULT_UI_CONFIG
    );
    expect(mergeUiConfig({ modules: { questionBank: { maxFilesPerSubmission: 2.5 } } })).toEqual(
      DEFAULT_UI_CONFIG
    );

    const parsedInvalid = uiConfigSchema.safeParse(
      makeCustomConfig({
        modules: {
          ...DEFAULT_UI_CONFIG.modules,
          mart: { maxActiveListingsPerUser: 51, disclaimerNotice: "" },
        },
      })
    );
    expect(parsedInvalid.success).toBe(false);
  });
});

describe("Admin UI Studio Server Actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.writeSiteConfig.mockResolvedValue(undefined);
    mocks.deleteSiteConfig.mockResolvedValue(undefined);
    mocks.recordAdminAudit.mockResolvedValue(undefined);
    mocks.getLiveUiConfig.mockResolvedValue(DEFAULT_UI_CONFIG);
    mocks.siteConfigFindUnique.mockResolvedValue(null);
  });

  it("rejects non-admin callers on get, save, and reset actions", async () => {
    mocks.requireAdmin.mockResolvedValue(NON_ADMIN_AUTH_ERR);

    const getRes = await getAdminUiConfig();
    const saveRes = await saveAdminUiConfig(DEFAULT_UI_CONFIG);
    const resetRes = await resetAdminUiConfig();

    expect(getRes).toEqual({
      success: false,
      error: "Unauthorized: Admin access required",
    });
    expect(saveRes).toEqual({
      success: false,
      error: "Unauthorized: Admin access required",
    });
    expect(resetRes).toEqual({
      success: false,
      error: "Unauthorized: Admin access required",
    });

    expect(mocks.writeSiteConfig).not.toHaveBeenCalled();
    expect(mocks.deleteSiteConfig).not.toHaveBeenCalled();
    expect(mocks.recordAdminAudit).not.toHaveBeenCalled();
  });

  it("loads live UI config and reflects custom override status for admins", async () => {
    const customCfg = makeCustomConfig({
      theme: { ...DEFAULT_UI_CONFIG.theme, accentPreset: "indigo" },
    });
    mocks.requireAdmin.mockResolvedValue(ADMIN_AUTH_OK);
    mocks.getLiveUiConfig.mockResolvedValue(customCfg);
    mocks.siteConfigFindUnique.mockResolvedValue({ key: SITE_CONFIG_KEYS.uiConfig });

    const res = await getAdminUiConfig();
    expect(res.success).toBe(true);
    expect(res.data).toEqual({
      config: customCfg,
      isCustom: true,
    });
  });

  it("rejects invalid payloads in saveAdminUiConfig without writing or auditing", async () => {
    mocks.requireAdmin.mockResolvedValue(ADMIN_AUTH_OK);

    const invalidAccentRes = await saveAdminUiConfig({
      ...DEFAULT_UI_CONFIG,
      theme: { ...DEFAULT_UI_CONFIG.theme, accentPreset: "magenta-invalid" },
    });
    expect(invalidAccentRes.success).toBe(false);
    expect(invalidAccentRes.error).toBeTruthy();

    const invalidLimitRes = await saveAdminUiConfig({
      ...DEFAULT_UI_CONFIG,
      modules: {
        ...DEFAULT_UI_CONFIG.modules,
        questionBank: { maxFilesPerSubmission: 99, uploadNotice: "" },
      },
    });
    expect(invalidLimitRes.success).toBe(false);
    expect(invalidLimitRes.error).toBeTruthy();

    expect(mocks.writeSiteConfig).not.toHaveBeenCalled();
    expect(mocks.recordAdminAudit).not.toHaveBeenCalled();
  });

  it("persists valid config, prunes empty pageOverrides, and writes an admin audit entry", async () => {
    mocks.requireAdmin.mockResolvedValue(ADMIN_AUTH_OK);

    const payload = makeCustomConfig({
      theme: {
        ...DEFAULT_UI_CONFIG.theme,
        accentPreset: "cyan",
        surfaceStyle: "contrast",
        radiusScale: "compact",
      },
      modules: {
        ...DEFAULT_UI_CONFIG.modules,
        forum: {
          allowAnonymous: false,
          maxPostLength: 5000,
          welcomeNotice: "Stay respectful in SEU Forum.",
        },
        toolsHub: {
          title: "SEU Free Toolkit",
          subtitle: "Updated subtitle",
          hiddenToolSlugs: ["blood-donors"],
        },
      },
      pageOverrides: {
        "/dashboard/empty-noop": {
          customTitle: "  ",
          customSubtitle: "",
          noticeBanner: "",
          noticeVariant: "info",
          isHiddenInNav: false,
          isReadOnly: false,
        },
        "/dashboard/mart": {
          customTitle: "SEU Student Mart",
          customSubtitle: "Verified campus buy & sell.",
          noticeBanner: "Inspect items in Tejgaon lobby before paying.",
          noticeVariant: "accent",
          isHiddenInNav: false,
          isReadOnly: true,
        },
      },
    });

    const res = await saveAdminUiConfig(payload);

    expect(res.success).toBe(true);
    expect(res.data?.theme.accentPreset).toBe("cyan");
    expect(res.data?.pageOverrides["/dashboard/empty-noop"]).toBeUndefined();
    expect(res.data?.pageOverrides["/dashboard/mart"]).toEqual({
      customTitle: "SEU Student Mart",
      customSubtitle: "Verified campus buy & sell.",
      noticeBanner: "Inspect items in Tejgaon lobby before paying.",
      noticeVariant: "accent",
      isHiddenInNav: false,
      isReadOnly: true,
    });

    expect(mocks.writeSiteConfig).toHaveBeenCalledTimes(1);
    expect(mocks.writeSiteConfig).toHaveBeenCalledWith(
      SITE_CONFIG_KEYS.uiConfig,
      res.data,
      ADMIN_AUTH_OK.user.id
    );

    expect(mocks.recordAdminAudit).toHaveBeenCalledTimes(1);
    expect(mocks.recordAdminAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        adminId: ADMIN_AUTH_OK.user.id,
        action: "config.ui_studio.update",
        targetType: "SiteConfig",
        targetId: SITE_CONFIG_KEYS.uiConfig,
      })
    );
  });

  it("resets UI config cleanly and logs config.ui_studio.reset audit event", async () => {
    mocks.requireAdmin.mockResolvedValue(ADMIN_AUTH_OK);

    const res = await resetAdminUiConfig();

    expect(res).toEqual({
      success: true,
      data: DEFAULT_UI_CONFIG,
    });
    expect(mocks.deleteSiteConfig).toHaveBeenCalledTimes(1);
    expect(mocks.deleteSiteConfig).toHaveBeenCalledWith(SITE_CONFIG_KEYS.uiConfig);
    expect(mocks.recordAdminAudit).toHaveBeenCalledTimes(1);
    expect(mocks.recordAdminAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        adminId: ADMIN_AUTH_OK.user.id,
        action: "config.ui_studio.reset",
        targetType: "SiteConfig",
        targetId: SITE_CONFIG_KEYS.uiConfig,
      })
    );
  });
});
