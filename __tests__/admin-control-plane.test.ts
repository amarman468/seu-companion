import { describe, it, expect, vi, beforeEach } from "vitest";

const mockRequireAdmin = vi.fn();
const mockSiteConfigUpsert = vi.fn();
const mockSiteConfigDeleteMany = vi.fn();
const mockAuditCreate = vi.fn();
const mockUserFindUnique = vi.fn();
const mockUserCount = vi.fn();
const mockUserDelete = vi.fn();
const mockDeleteStoredFile = vi.fn();
const mockSnapshotDeleteMany = vi.fn();
const mockPersistSnapshots = vi.fn();
const mockGetOfficialNotices = vi.fn();

vi.mock("server-only", () => ({}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  unstable_cache: (fn: unknown) => fn,
}));

vi.mock("@/lib/auth-guards", () => ({
  requireAdmin: (...args: unknown[]) => mockRequireAdmin(...args),
}));

vi.mock("@/lib/storage", () => ({
  deleteStoredFile: (...args: unknown[]) => mockDeleteStoredFile(...args),
}));

vi.mock("@/auth", () => ({
  isGoogleOAuthConfigured: false,
}));

vi.mock("@/lib/seu-live-sync", () => ({
  SEU_SNAPSHOT_KEYS: {
    notices: "seu_notices",
    calendar: "seu_calendar",
    tuition: "seu_tuition",
  },
  getOfficialSeuNotices: (...args: unknown[]) => mockGetOfficialNotices(...args),
  getOfficialSeuCalendar: vi.fn(),
  getOfficialSeuTuition: vi.fn(),
  persistOfficialSeuSnapshots: (...args: unknown[]) => mockPersistSnapshots(...args),
}));

vi.mock("@/lib/prisma", () => ({
  default: {
    siteConfig: {
      upsert: (...args: unknown[]) => mockSiteConfigUpsert(...args),
      deleteMany: (...args: unknown[]) => mockSiteConfigDeleteMany(...args),
      findUnique: vi.fn().mockResolvedValue(null),
      findMany: vi.fn().mockResolvedValue([]),
    },
    adminAuditLog: {
      create: (...args: unknown[]) => mockAuditCreate(...args),
    },
    user: {
      findUnique: (...args: unknown[]) => mockUserFindUnique(...args),
      count: (...args: unknown[]) => mockUserCount(...args),
      delete: (...args: unknown[]) => mockUserDelete(...args),
    },
    seuSyncSnapshot: {
      deleteMany: (...args: unknown[]) => mockSnapshotDeleteMany(...args),
    },
  },
}));

import {
  DEFAULT_APP_SETTINGS,
  DEFAULT_CAMPUS_GUIDE,
  buildChannelsFromConfig,
  buildPlansFromConfig,
  mergeAppSettings,
  mergeBusRoutes,
  mergeCampusGuide,
  mergeHackathons,
  mergeMembershipConfig,
} from "@/lib/site-config-types";
import { SEU_BUS_SCHEDULES } from "@/lib/bus-schedules";
import { BANGLADESH_HACKATHONS } from "@/lib/hackathons-data";
import { updateAppSettings } from "@/app/dashboard/admin/actions/settings";
import {
  resetSeuSnapshotToBundled,
  upsertSeuNotice,
} from "@/app/dashboard/admin/actions/seu-data";
import { deleteAdminUser } from "@/app/dashboard/admin/actions/users-and-ops";

const ADMIN_ID = "clx11111111111111111111111";
const TARGET_USER_ID = "clx22222222222222222222222";

describe("Super-Admin Control Plane: Config Merging & Validation", () => {
  it("merges partial app settings and falls back safely on invalid payloads", () => {
    const merged = mergeAppSettings({
      maintenanceMode: true,
      banner: { enabled: true, message: "Exam routine out", variant: "warning", href: "/tools/seu-hub" },
      features: { campusMart: false },
    });
    expect(merged.maintenanceMode).toBe(true);
    expect(merged.banner.enabled).toBe(true);
    expect(merged.features.campusMart).toBe(false);
    expect(merged.features.questionBank).toBe(true);

    // Reject javascript: XSS banner link and fall back cleanly
    const bad = mergeAppSettings({
      banner: { enabled: true, message: "Click", variant: "info", href: "javascript:alert(1)" },
    });
    expect(bad).toEqual(DEFAULT_APP_SETTINGS);
  });

  it("builds live pricing plans and payment channels from membership config", () => {
    const cfg = mergeMembershipConfig({
      semesterPriceBdt: 149,
      semesterDurationDays: 135,
      lifetimePriceBdt: 499,
      bkashNumber: "01700000000",
      nagadNumber: "01800000000",
    });
    const plans = buildPlansFromConfig(cfg);
    const channels = buildChannelsFromConfig(cfg);
    expect(plans.SEMESTER.priceBdt).toBe(149);
    expect(plans.SEMESTER.durationDays).toBe(135);
    expect(plans.LIFETIME.priceBdt).toBe(499);
    expect(plans.LIFETIME.durationDays).toBeNull();
    expect(channels.bkashNumber).toBe("01700000000");
    expect(channels.nagadNumber).toBe("01800000000");
  });

  it("falls back to static built-in datasets when overrides are missing or malformed", () => {
    expect(mergeBusRoutes(null)).toEqual(SEU_BUS_SCHEDULES);
    expect(mergeBusRoutes([{ invalid: true }])).toEqual(SEU_BUS_SCHEDULES);
    expect(mergeHackathons("not-an-array")).toEqual(BANGLADESH_HACKATHONS);
    expect(mergeCampusGuide({})).toEqual(DEFAULT_CAMPUS_GUIDE);
  });
});

describe("Super-Admin Control Plane: RBAC, Guardrails & Audit Logging", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireAdmin.mockResolvedValue({
      ok: true,
      user: { id: ADMIN_ID, role: "ADMIN", name: "Super Admin" },
    });
    mockAuditCreate.mockResolvedValue({ id: "audit1" });
    mockDeleteStoredFile.mockResolvedValue(undefined);
  });

  it("blocks non-admin callers on settings, SEU data, and user deletion actions", async () => {
    mockRequireAdmin.mockResolvedValue({ ok: false, status: 403, error: "Forbidden" });

    expect((await updateAppSettings(DEFAULT_APP_SETTINGS)).success).toBe(false);
    expect((await upsertSeuNotice({ title: "Notice", publishedAt: "2026-12-22" })).success).toBe(
      false
    );
    expect((await deleteAdminUser(TARGET_USER_ID)).success).toBe(false);
    expect(mockSiteConfigUpsert).not.toHaveBeenCalled();
    expect(mockUserDelete).not.toHaveBeenCalled();
  });

  it("saves valid app settings and records an audit log entry", async () => {
    mockSiteConfigUpsert.mockResolvedValueOnce({ key: "app_settings" });
    const res = await updateAppSettings({
      ...DEFAULT_APP_SETTINGS,
      banner: {
        enabled: true,
        message: "Spring 2027 Advising Open",
        variant: "info",
        href: "/tools/seu-hub",
        ctaLabel: "Details",
      },
    });
    expect(res.success).toBe(true);
    expect(mockSiteConfigUpsert).toHaveBeenCalledTimes(1);
    expect(mockAuditCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          adminId: ADMIN_ID,
          action: "config.app_settings.update",
          targetType: "SiteConfig",
        }),
      })
    );
  });

  it("prevents admin self-deletion and deleting the last active ADMIN account", async () => {
    const selfRes = await deleteAdminUser(ADMIN_ID);
    expect(selfRes.success).toBe(false);
    expect(selfRes.error).toMatch(/own admin account/i);

    mockUserFindUnique.mockResolvedValueOnce({
      id: TARGET_USER_ID,
      email: "other-admin@seu.edu.bd",
      role: "ADMIN",
      image: null,
      busSessions: [],
      questionPapers: [],
    });
    mockUserCount.mockResolvedValueOnce(0);

    const lastAdminRes = await deleteAdminUser(TARGET_USER_ID);
    expect(lastAdminRes.success).toBe(false);
    expect(lastAdminRes.error).toMatch(/another ADMIN|last active ADMIN/i);
    expect(mockUserDelete).not.toHaveBeenCalled();
  });

  it("cleans up stored avatar, driver photo, and Question Bank blobs when deleting a user", async () => {
    mockUserFindUnique.mockResolvedValueOnce({
      id: TARGET_USER_ID,
      email: "student@seu.edu.bd",
      role: "STUDENT",
      image: "private:avatars/avatar-1.jpg",
      busSessions: [{ validationPhotoUrl: "driver-photos/p1.jpg" }],
      questionPapers: [
        { files: [{ storageKey: "question-bank/f1.pdf" }, { storageKey: null }] },
      ],
    });
    mockUserDelete.mockResolvedValueOnce({ id: TARGET_USER_ID });

    const res = await deleteAdminUser(TARGET_USER_ID);
    expect(res.success).toBe(true);
    expect(mockDeleteStoredFile).toHaveBeenCalledTimes(3);
    expect(mockDeleteStoredFile).toHaveBeenCalledWith("avatars/avatar-1.jpg");
    expect(mockDeleteStoredFile).toHaveBeenCalledWith("driver-photos/p1.jpg");
    expect(mockDeleteStoredFile).toHaveBeenCalledWith("question-bank/f1.pdf");
    expect(mockAuditCreate).toHaveBeenCalledTimes(1);
  });

  it("upserts an official SEU notice into SeuSyncSnapshot and supports resetting to bundled", async () => {
    mockGetOfficialNotices.mockResolvedValueOnce({
      items: [],
      syncedAt: "2026-12-15T00:00:00.000Z",
      isLive: false,
      sourceUrl: "https://seu.edu.bd/",
    });
    mockPersistSnapshots.mockResolvedValueOnce({ noticesSaved: true });

    const res = await upsertSeuNotice({
      title: "Final Exam Schedule Fall 2026",
      category: "Notice",
      publishedAt: "2026-12-22",
      excerpt: "Updated schedule posted by Controller of Examinations.",
    });
    expect(res.success).toBe(true);
    expect(mockPersistSnapshots).toHaveBeenCalledTimes(1);

    mockSnapshotDeleteMany.mockResolvedValueOnce({ count: 1 });
    const resetRes = await resetSeuSnapshotToBundled("notices");
    expect(resetRes.success).toBe(true);
    expect(mockSnapshotDeleteMany).toHaveBeenCalledWith({ where: { key: "seu_notices" } });
  });
});
