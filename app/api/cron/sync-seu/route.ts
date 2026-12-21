import crypto from "crypto";
import { NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { readJsonBody } from "@/lib/read-json-body";
import { runFullSeuDirectorySync } from "@/lib/seu-directory-sync";
import {
  persistOfficialSeuSnapshots,
  syncOfficialSeuLiveSnapshotsToDb,
} from "@/lib/seu-live-sync";

export const maxDuration = 60;

const SEU_HTTPS_URL_RE = /^https:\/\/([a-z0-9-]+\.)?seu\.edu\.bd(\/|$)/i;
const HTTPS_URL_RE = /^https:\/\//i;
const parseableDateSchema = z
  .string()
  .min(4)
  .max(64)
  .refine((val) => !Number.isNaN(Date.parse(val)), "Invalid timestamp");

const noticeItemSchema = z.object({
  id: z.string().min(1).max(200),
  title: z.string().min(1).max(500),
  slug: z.string().min(1).max(300),
  url: z.string().regex(SEU_HTTPS_URL_RE),
  category: z.enum(["Notice", "News & Events"]),
  publishedAt: parseableDateSchema,
  excerpt: z.string().max(400),
  imageUrl: z.string().url().regex(HTTPS_URL_RE).nullable(),
});

const calendarItemSchema = z.object({
  id: z.string().min(1).max(200),
  dateLabel: z.string().min(1).max(120),
  isoDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  isoEndDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  semesterLabel: z.string().min(1).max(120),
  semester: z.enum(["Spring", "Summer", "Fall"]),
  year: z.number().int().min(2020).max(2100),
  system: z.enum(["Trimester", "Bi-Semester"]),
  title: z.string().min(1).max(500),
  category: z.enum(["Academic", "Payment", "Exam", "Holiday"]),
  critical: z.boolean().optional(),
});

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
    const [directoryResult, liveSnapshots] = await Promise.all([
      runFullSeuDirectorySync(),
      syncOfficialSeuLiveSnapshotsToDb(),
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
    return NextResponse.json({ ok: true, ...directoryResult, liveSnapshots });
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

    const saved = await persistOfficialSeuSnapshots({
      notices: parsed.data.notices ?? null,
      calendar: parsed.data.calendar ?? null,
      tuition: parsed.data.tuition ?? null,
    });
    revalidateLiveSeuViews(saved);

    return NextResponse.json({
      ok: true,
      ...saved,
      syncedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error("SEU snapshot push failed:", err);
    return NextResponse.json({ ok: false, error: "Failed to persist snapshot" }, { status: 500 });
  }
}
