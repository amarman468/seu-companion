import crypto from "crypto";
import { NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { readJsonBody } from "@/lib/read-json-body";
import { runFullSeuDirectorySync } from "@/lib/seu-directory-sync";
import {
  ADMIN_SEU_OVERRIDE_SOURCE,
  SEU_SNAPSHOT_KEYS,
  persistOfficialSeuSnapshots,
  syncOfficialSeuLiveSnapshotsToDb,
} from "@/lib/seu-live-sync";

export const maxDuration = 60;

const HOUSEKEEPING_BATCH_LIMIT = 500;
const STALE_BUS_SESSION_DAYS = 7;

const SEU_HTTPS_URL_RE = /^https:\/\/([a-z0-9-]+\.)?seu\.edu\.bd(\/|$)/i;
const parseableDateSchema = z
  .string()
  .min(4)
  .max(64)
  .refine((val) => !Number.isNaN(Date.parse(val)), "Invalid timestamp");

function isValidIsoCalendarDate(val: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(val)) return false;
  const [y, m, d] = val.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    !Number.isNaN(dt.getTime()) &&
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

const strictIsoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD")
  .refine(isValidIsoCalendarDate, "Invalid calendar date");

const noticeItemSchema = z.object({
  id: z.string().min(1).max(200),
  title: z.string().min(1).max(500),
  slug: z.string().min(1).max(300),
  url: z.string().regex(SEU_HTTPS_URL_RE),
  category: z.enum(["Notice", "News & Events"]),
  publishedAt: parseableDateSchema,
  excerpt: z.string().max(400),
  imageUrl: z.string().url().regex(SEU_HTTPS_URL_RE).nullable(),
});

const calendarItemSchema = z
  .object({
    id: z.string().min(1).max(200),
    dateLabel: z.string().min(1).max(120),
    isoDate: strictIsoDateSchema.nullable(),
    isoEndDate: strictIsoDateSchema.nullable(),
    semesterLabel: z.string().min(1).max(120),
    semester: z.enum(["Spring", "Summer", "Fall"]),
    year: z.number().int().min(2020).max(2100),
    system: z.enum(["Trimester", "Bi-Semester"]),
    title: z.string().min(1).max(500),
    category: z.enum(["Academic", "Payment", "Exam", "Holiday"]),
    critical: z.boolean().optional(),
  })
  .refine(
    (item) => {
      if (item.isoEndDate === null) return true;
      if (item.isoDate === null) return false;
      return item.isoEndDate >= item.isoDate;
    },
    {
      message: "isoEndDate must be on or after isoDate",
      path: ["isoEndDate"],
    }
  );

const tuitionProgramSchema = z.object({
  id: z.string().min(1).max(60),
  programName: z.string().min(1).max(300),
  shortLabel: z.string().min(1).max(60),
  school: z.string().min(1).max(200),
  level: z.enum(["Undergraduate", "Graduate"]),
  totalCredits: z.number().nonnegative().max(400),
  perCreditFee: z.number().positive().max(100000),
  totalTuition: z.number().nonnegative(),
  activityFee: z.number().nonnegative(),
  labFee: z.number().nonnegative(),
  otherFee: z.number().nonnegative(),
  approxTotalCost: z.number().nonnegative(),
  suggestedSemesterLab: z.number().nonnegative(),
});

const pushSnapshotBodySchema = z.object({
  notices: z
    .object({
      items: z.array(noticeItemSchema).min(1).max(200),
      syncedAt: parseableDateSchema,
      isLive: z.boolean(),
      sourceUrl: z.string().regex(SEU_HTTPS_URL_RE),
    })
    .nullable()
    .optional(),
  calendar: z
    .object({
      items: z.array(calendarItemSchema).min(1).max(350),
      trimesterSourceUrl: z.string().regex(SEU_HTTPS_URL_RE),
      biSemesterSourceUrl: z.string().regex(SEU_HTTPS_URL_RE),
      syncedAt: parseableDateSchema,
      isLive: z.boolean(),
    })
    .nullable()
    .optional(),
  tuition: z
    .object({
      programs: z.array(tuitionProgramSchema).min(6).max(60),
      admissionFees: z
        .array(z.object({ label: z.string().min(1).max(200), amount: z.number().nonnegative() }))
        .max(30),
      waiverSlabs: z
        .array(
          z.object({
            criteria: z.string().min(1).max(200),
            waiver: z.string().min(1).max(60),
            requirement: z.string().min(1).max(300),
            group: z.enum([
              "Admission (General)",
              "Admission (Pharmacy & LL.B.)",
              "Semester Merit (TGPA)",
            ]),
          })
        )
        .max(40),
      syncedAt: parseableDateSchema,
      isLive: z.boolean(),
      sourceUrl: z.string().regex(SEU_HTTPS_URL_RE),
      waiverSourceUrl: z.string().regex(SEU_HTTPS_URL_RE),
    })
    .nullable()
    .optional(),
});

type SectionStatus = "saved" | "skipped_admin_override" | "skipped_empty" | "failed";

function resolveSectionStatus(
  isRequested: boolean,
  isAdminOverridden: boolean,
  wasSaved: boolean
): SectionStatus {
  if (!isRequested) return "skipped_empty";
  if (isAdminOverridden) return "skipped_admin_override";
  return wasSaved ? "saved" : "failed";
}

function isAuthorizedCron(req: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const authHeader = req.headers.get("authorization") || "";
  const expected = `Bearer ${secret}`;
  const a = crypto.createHash("sha256").update(authHeader).digest();
  const b = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

function revalidateLiveSeuViews(saved: {
  noticesSaved: boolean;
  calendarSaved: boolean;
  tuitionSaved: boolean;
}) {
  const tags: string[] = [];
  if (saved.noticesSaved) tags.push(CACHE_TAGS.seuNotices);
  if (saved.calendarSaved) tags.push(CACHE_TAGS.seuCalendar);
  if (saved.tuitionSaved) tags.push(CACHE_TAGS.seuTuition);
  for (const tag of tags) {
    try {
      revalidateTag(tag, { expire: 0 });
    } catch {
      // Ignore outside request context
    }
  }
  if (saved.noticesSaved || saved.calendarSaved) {
    revalidatePath("/tools/seu-hub");
    revalidatePath("/dashboard");
  }
  if (saved.tuitionSaved) {
    revalidatePath("/tools/tuition");
  }
}

async function runBoundedHousekeeping(): Promise<{
  expiredSnippetsDeleted: number;
  expiredBusUpdatesDeleted: number;
  staleBusSessionsDeleted: number;
  expiredUmsTokensDeleted: number;
}> {
  const now = new Date();
  const staleSessionCutoff = new Date(
    now.getTime() - STALE_BUS_SESSION_DAYS * 24 * 60 * 60 * 1000
  );
  const expiredUmsTokenCutoff = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  let expiredSnippetsDeleted = 0;
  let expiredBusUpdatesDeleted = 0;
  let staleBusSessionsDeleted = 0;
  let expiredUmsTokensDeleted = 0;

  try {
    const expiredSnippets = await prisma.codeSnippet.findMany({
      where: { expiresAt: { lt: now } },
      select: { id: true },
      take: HOUSEKEEPING_BATCH_LIMIT,
    });
    if (expiredSnippets.length > 0) {
      const res = await prisma.codeSnippet.deleteMany({
        where: { id: { in: expiredSnippets.map((r) => r.id) } },
      });
      expiredSnippetsDeleted = res.count;
    }
  } catch (err) {
    console.warn("SEU cron housekeeping (CodeSnippet) failed:", err);
  }

  try {
    const expiredUpdates = await prisma.busUpdate.findMany({
      where: { expiresAt: { lt: now } },
      select: { id: true },
      take: HOUSEKEEPING_BATCH_LIMIT,
    });
    if (expiredUpdates.length > 0) {
      const res = await prisma.busUpdate.deleteMany({
        where: { id: { in: expiredUpdates.map((r) => r.id) } },
      });
      expiredBusUpdatesDeleted = res.count;
    }
  } catch (err) {
    console.warn("SEU cron housekeeping (BusUpdate) failed:", err);
  }

  try {
    const staleSessions = await prisma.busSession.findMany({
      where: {
        isActive: false,
        createdAt: { lt: staleSessionCutoff },
      },
      select: { id: true },
      take: HOUSEKEEPING_BATCH_LIMIT,
    });
    if (staleSessions.length > 0) {
      const res = await prisma.busSession.deleteMany({
        where: { id: { in: staleSessions.map((r) => r.id) } },
      });
      staleBusSessionsDeleted = res.count;
    }
  } catch (err) {
    console.warn("SEU cron housekeeping (BusSession) failed:", err);
  }

  try {
    const expiredTokens = await prisma.umsSyncToken.findMany({
      where: {
        OR: [
          { expiresAt: { lt: expiredUmsTokenCutoff } },
          { consumedAt: { lt: expiredUmsTokenCutoff } },
        ],
      },
      select: { id: true },
      take: HOUSEKEEPING_BATCH_LIMIT,
    });
    if (expiredTokens.length > 0) {
      const res = await prisma.umsSyncToken.deleteMany({
        where: { id: { in: expiredTokens.map((r) => r.id) } },
      });
      expiredUmsTokensDeleted = res.count;
    }
  } catch (err) {
    console.warn("SEU cron housekeeping (UmsSyncToken) failed:", err);
  }

  return {
    expiredSnippetsDeleted,
    expiredBusUpdatesDeleted,
    staleBusSessionsDeleted,
    expiredUmsTokensDeleted,
  };
}

/**
 * Automated daily cron endpoint (Vercel Cron sends `Authorization: Bearer <CRON_SECRET>`).
 * Cookie auth is intentionally NOT accepted on GET to prevent CSRF/prefetch mutations;
 * Admins trigger manual syncs via the `syncOfficialSeuDirectory` Server Action in /dashboard/admin.
 */
export async function GET(req: Request) {
  if (!isAuthorizedCron(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const [directoryResult, liveSnapshots, housekeeping] = await Promise.all([
      runFullSeuDirectorySync(),
      syncOfficialSeuLiveSnapshotsToDb(),
      runBoundedHousekeeping(),
    ]);
    revalidateLiveSeuViews({
      noticesSaved: liveSnapshots.noticesCount > 0,
      calendarSaved: liveSnapshots.calendarCount > 0,
      tuitionSaved: liveSnapshots.tuitionCount > 0,
    });
    if (
      directoryResult.facultyAdded > 0 ||
      directoryResult.facultyUpdated > 0 ||
      directoryResult.coursesUpserted > 0
    ) {
      revalidatePath("/dashboard/faculty");
      revalidatePath("/tools/course-catalog");
      revalidatePath("/tools/curriculum");
      revalidatePath("/tools/cover-page");
    }
    return NextResponse.json({ ok: true, ...directoryResult, liveSnapshots, housekeeping });
  } catch (err) {
    console.error("SEU official sync cron failed:", err);
    return NextResponse.json({ ok: false, error: "Official SEU sync failed" }, { status: 500 });
  }
}

/**
 * Authenticated snapshot push endpoint for `npm run sync:seu -- --push` when running from
 * a network allowed by seu.edu.bd (e.g., Dhaka local machine or BD-hosted runner).
 */
export async function POST(req: Request) {
  if (!isAuthorizedCron(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const bodyResult = await readJsonBody(req, 1_500_000);
    if (!bodyResult.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: bodyResult.status === 413 ? "Snapshot payload too large" : "Invalid JSON body",
        },
        { status: bodyResult.status }
      );
    }
    const parsed = pushSnapshotBodySchema.safeParse(bodyResult.value);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "Invalid snapshot payload", issues: parsed.error.issues.slice(0, 5) },
        { status: 400 }
      );
    }

    const requested = {
      notices: Boolean(parsed.data.notices && parsed.data.notices.items.length > 0),
      calendar: Boolean(parsed.data.calendar && parsed.data.calendar.items.length > 0),
      tuition: Boolean(parsed.data.tuition && parsed.data.tuition.programs.length >= 6),
    };

    const existingRows = await prisma.seuSyncSnapshot.findMany({
      where: {
        key: {
          in: [
            SEU_SNAPSHOT_KEYS.notices,
            SEU_SNAPSHOT_KEYS.calendar,
            SEU_SNAPSHOT_KEYS.tuition,
          ],
        },
      },
      select: { key: true, sourceUrl: true },
    });
    const adminOverrideKeys = new Set(
      existingRows
        .filter((r) => r.sourceUrl === ADMIN_SEU_OVERRIDE_SOURCE)
        .map((r) => r.key)
    );

    const saved = await persistOfficialSeuSnapshots(
      {
        notices: parsed.data.notices ?? null,
        calendar: parsed.data.calendar ?? null,
        tuition: parsed.data.tuition ?? null,
      },
      { respectAdminOverride: true }
    );
    revalidateLiveSeuViews(saved);

    const sections = {
      notices: resolveSectionStatus(
        requested.notices,
        adminOverrideKeys.has(SEU_SNAPSHOT_KEYS.notices),
        saved.noticesSaved
      ),
      calendar: resolveSectionStatus(
        requested.calendar,
        adminOverrideKeys.has(SEU_SNAPSHOT_KEYS.calendar),
        saved.calendarSaved
      ),
      tuition: resolveSectionStatus(
        requested.tuition,
        adminOverrideKeys.has(SEU_SNAPSHOT_KEYS.tuition),
        saved.tuitionSaved
      ),
    };

    const failedSections = (Object.entries(sections) as Array<[string, SectionStatus]>)
      .filter(([, status]) => status === "failed")
      .map(([name]) => name);

    if (failedSections.length > 0) {
      return NextResponse.json(
        {
          ok: false,
          error: `Failed to persist snapshot section(s): ${failedSections.join(", ")}`,
          ...saved,
          sections,
          syncedAt: new Date().toISOString(),
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      ...saved,
      sections,
      syncedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error("SEU snapshot push failed:", err);
    return NextResponse.json({ ok: false, error: "Failed to persist snapshot" }, { status: 500 });
  }
}
