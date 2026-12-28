"use server";

import crypto from "node:crypto";
import { revalidatePath, revalidateTag } from "next/cache";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth-guards";
import { recordAdminAudit } from "@/lib/admin-audit";
import { CACHE_TAGS } from "@/lib/cache-tags";
import {
  SEU_SNAPSHOT_KEYS,
  getOfficialSeuCalendar,
  getOfficialSeuNotices,
  getOfficialSeuTuition,
  persistOfficialSeuSnapshots,
  type OfficialAdmissionFeeItem,
  type OfficialCalendarItem,
  type OfficialProgramTuition,
  type OfficialSeuCalendarPayload,
  type OfficialSeuNotice,
  type OfficialSeuNoticesPayload,
  type OfficialSeuTuitionPayload,
  type OfficialWaiverSlab,
} from "@/lib/seu-live-sync";

const HTTPS_URL_RE = /^https:\/\//i;
const ADMIN_OVERRIDE_SOURCE = "admin:override";

function isValidNoticesPayload(val: unknown): val is OfficialSeuNoticesPayload {
  return Boolean(
    val &&
      typeof val === "object" &&
      Array.isArray((val as OfficialSeuNoticesPayload).items) &&
      (val as OfficialSeuNoticesPayload).items.length > 0
  );
}

function isValidCalendarPayload(val: unknown): val is OfficialSeuCalendarPayload {
  return Boolean(
    val &&
      typeof val === "object" &&
      Array.isArray((val as OfficialSeuCalendarPayload).items) &&
      (val as OfficialSeuCalendarPayload).items.length > 0
  );
}

function isValidTuitionPayload(val: unknown): val is OfficialSeuTuitionPayload {
  return Boolean(
    val &&
      typeof val === "object" &&
      Array.isArray((val as OfficialSeuTuitionPayload).programs) &&
      (val as OfficialSeuTuitionPayload).programs.length > 0
  );
}

type SnapshotMutationResult<T, M = undefined> =
  | { ok: true; payload: T; meta: M }
  | { ok: false; error: string };

async function mutateSeuSnapshotInTx<T extends { syncedAt: string }, M = undefined>(
  key: string,
  section: "notices" | "calendar" | "tuition",
  fallbackLoader: () => Promise<T>,
  isValidPayload: (val: unknown) => val is T,
  mutate: (current: T) => SnapshotMutationResult<T, M>
): Promise<SnapshotMutationResult<T, M>> {
  if (typeof prisma.$transaction === "function") {
    return prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT "key" FROM "SeuSyncSnapshot" WHERE "key" = ${key} FOR UPDATE
      `;
      const row = await tx.seuSyncSnapshot.findUnique({
        where: { key },
        select: { payload: true },
      });
      const current: T =
        row?.payload && isValidPayload(row.payload)
          ? row.payload
          : await fallbackLoader();

      const result = mutate(current);
      if (!result.ok) {
        return result;
      }

      const parsedSyncedAt = new Date(result.payload.syncedAt);
      const syncedAt = Number.isNaN(parsedSyncedAt.getTime()) ? new Date() : parsedSyncedAt;
      const serialized = JSON.parse(JSON.stringify(result.payload)) as Prisma.InputJsonValue;

      await tx.seuSyncSnapshot.upsert({
        where: { key },
        create: {
          key,
          payload: serialized,
          sourceUrl: ADMIN_OVERRIDE_SOURCE,
          syncedAt,
        },
        update: {
          payload: serialized,
          sourceUrl: ADMIN_OVERRIDE_SOURCE,
          syncedAt,
        },
      });

      return result;
    });
  }

  // Fallback for test environments mocking Prisma without $transaction
  const current = await fallbackLoader();
  const result = mutate(current);
  if (!result.ok) {
    return result;
  }
  await persistOfficialSeuSnapshots(
    section === "notices"
      ? { notices: result.payload as unknown as OfficialSeuNoticesPayload }
      : section === "calendar"
        ? { calendar: result.payload as unknown as OfficialSeuCalendarPayload }
        : { tuition: result.payload as unknown as OfficialSeuTuitionPayload },
    { isAdminOverride: true }
  );
  return result;
}

const noticeInputSchema = z.object({
  id: z.string().trim().max(200).optional(),
  title: z.string().trim().min(3, "Title must be at least 3 characters").max(500),
  url: z
    .string()
    .trim()
    .max(500)
    .refine((v) => !v || HTTPS_URL_RE.test(v), "URL must start with https://")
    .optional(),
  category: z.enum(["Notice", "News & Events"]).default("Notice"),
  publishedAt: z
    .string()
    .trim()
    .refine((v) => !Number.isNaN(Date.parse(v)), "Enter a valid date"),
  excerpt: z.string().trim().max(400).default(""),
  imageUrl: z
    .string()
    .trim()
    .max(500)
    .refine((v) => !v || HTTPS_URL_RE.test(v), "Image URL must start with https://")
    .optional()
    .nullable(),
});

const calendarInputSchema = z.object({
  id: z.string().trim().max(200).optional(),
  dateLabel: z.string().trim().min(2).max(120),
  isoDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
    .nullable()
    .optional(),
  isoEndDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
    .nullable()
    .optional(),
  semesterLabel: z.string().trim().min(3).max(120),
  semester: z.enum(["Spring", "Summer", "Fall"]),
  year: z.number().int().min(2020).max(2100),
  system: z.enum(["Trimester", "Bi-Semester"]),
  title: z.string().trim().min(3).max(500),
  category: z.enum(["Academic", "Payment", "Exam", "Holiday"]),
  critical: z.boolean().optional(),
});

const tuitionProgramInputSchema = z.object({
  id: z.string().trim().min(1).max(60),
  programName: z.string().trim().min(2).max(300),
  shortLabel: z.string().trim().min(1).max(60),
  school: z.string().trim().min(2).max(200),
  level: z.enum(["Undergraduate", "Graduate"]),
  totalCredits: z.number().nonnegative().max(400),
  perCreditFee: z.number().positive().max(100_000),
  totalTuition: z.number().nonnegative(),
  activityFee: z.number().nonnegative(),
  labFee: z.number().nonnegative(),
  otherFee: z.number().nonnegative(),
  approxTotalCost: z.number().nonnegative(),
  suggestedSemesterLab: z.number().nonnegative(),
});

const admissionFeesAndWaiversSchema = z.object({
  admissionFees: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(200),
        amount: z.number().nonnegative().max(10_000_000),
      })
    )
    .max(30),
  waiverSlabs: z
    .array(
      z.object({
        criteria: z.string().trim().min(1).max(200),
        waiver: z.string().trim().min(1).max(60),
        requirement: z.string().trim().min(1).max(300),
        group: z.enum([
          "Admission (General)",
          "Admission (Pharmacy & LL.B.)",
          "Semester Merit (TGPA)",
        ]),
      })
    )
    .max(40),
});

function slugifyTitle(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 72);
  return base || `notice-${crypto.randomBytes(3).toString("hex")}`;
}

function bustSeuSectionCaches(section: "notices" | "calendar" | "tuition") {
  const tag =
    section === "notices"
      ? CACHE_TAGS.seuNotices
      : section === "calendar"
        ? CACHE_TAGS.seuCalendar
        : CACHE_TAGS.seuTuition;
  try {
    revalidateTag(tag, { expire: 0 });
  } catch {
    // Ignore outside request context
  }
  if (section === "tuition") {
    revalidatePath("/tools/tuition");
  } else {
    revalidatePath("/tools/seu-hub");
    revalidatePath("/dashboard");
  }
}

export async function getAdminSeuSnapshots(): Promise<{
  success: boolean;
  error?: string;
  data?: {
    notices: OfficialSeuNoticesPayload;
    calendar: OfficialSeuCalendarPayload;
    tuition: OfficialSeuTuitionPayload;
    dbOverrides: { notices: boolean; calendar: boolean; tuition: boolean };
  };
}> {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };

  try {
    const [notices, calendar, tuition, dbKeys] = await Promise.all([
      getOfficialSeuNotices(),
      getOfficialSeuCalendar(),
      getOfficialSeuTuition(),
      prisma.seuSyncSnapshot.findMany({ select: { key: true } }),
    ]);

    const keySet = new Set(dbKeys.map((k) => k.key));
    return {
      success: true,
      data: {
        notices,
        calendar,
        tuition,
        dbOverrides: {
          notices: keySet.has(SEU_SNAPSHOT_KEYS.notices),
          calendar: keySet.has(SEU_SNAPSHOT_KEYS.calendar),
          tuition: keySet.has(SEU_SNAPSHOT_KEYS.tuition),
        },
      },
    };
  } catch (err) {
    console.error("Failed to load admin SEU snapshots:", err);
    return { success: false, error: "Failed to load official SEU data." };
  }
}

export async function upsertSeuNotice(raw: unknown) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };

  const parsed = noticeInputSchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || "Invalid notice fields" };
  }

  try {
    const d = parsed.data;
    const id = d.id?.trim() || `admin-notice-${crypto.randomBytes(4).toString("hex")}`;
    const slug = slugifyTitle(d.title);
    const isoDate = new Date(d.publishedAt).toISOString();

    const nextItem: OfficialSeuNotice = {
      id,
      title: d.title,
      slug,
      url: d.url || `https://seu.edu.bd/notices/${slug}`,
      category: d.category,
      publishedAt: isoDate,
      excerpt: d.excerpt,
      imageUrl: d.imageUrl || null,
    };

    const result = await mutateSeuSnapshotInTx(
      SEU_SNAPSHOT_KEYS.notices,
      "notices",
      getOfficialSeuNotices,
      isValidNoticesPayload,
      (current) => {
        const existingIdx = current.items.findIndex((item) => item.id === id);
        const nextItems =
          existingIdx >= 0
            ? current.items.map((item, idx) => (idx === existingIdx ? nextItem : item))
            : [nextItem, ...current.items];

        nextItems.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));

        const nextPayload: OfficialSeuNoticesPayload = {
          ...current,
          items: nextItems.slice(0, 200),
          syncedAt: new Date().toISOString(),
          isLive: true,
          dataSource: "database",
        };
        return { ok: true, payload: nextPayload, meta: { isUpdate: existingIdx >= 0 } };
      }
    );

    if (!result.ok) {
      return { success: false, error: result.error };
    }

    bustSeuSectionCaches("notices");
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: result.meta.isUpdate ? "seu.notice.update" : "seu.notice.create",
      targetType: "SeuSyncSnapshot",
      targetId: id,
      summary: `${result.meta.isUpdate ? "Updated" : "Added"} SEU notice: ${d.title.slice(0, 120)}`,
    });

    return { success: true, data: result.payload };
  } catch (err) {
    console.error("Failed to save SEU notice:", err);
    return { success: false, error: "Failed to save SEU notice." };
  }
}

export async function deleteSeuNotice(id: string) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };
  if (!id || id.length > 200) return { success: false, error: "Invalid notice ID" };

  try {
    const result = await mutateSeuSnapshotInTx(
      SEU_SNAPSHOT_KEYS.notices,
      "notices",
      getOfficialSeuNotices,
      isValidNoticesPayload,
      (current) => {
        const target = current.items.find((n) => n.id === id);
        if (!target) {
          return { ok: false, error: "Notice not found in snapshot." };
        }
        const nextItems = current.items.filter((n) => n.id !== id);
        if (nextItems.length === 0) {
          return { ok: false, error: "Keep at least one notice in the snapshot." };
        }

        const nextPayload: OfficialSeuNoticesPayload = {
          ...current,
          items: nextItems,
          syncedAt: new Date().toISOString(),
          isLive: true,
          dataSource: "database",
        };
        return { ok: true, payload: nextPayload, meta: { deletedTitle: target.title } };
      }
    );

    if (!result.ok) {
      return { success: false, error: result.error };
    }

    bustSeuSectionCaches("notices");
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "seu.notice.delete",
      targetType: "SeuSyncSnapshot",
      targetId: id,
      summary: `Deleted SEU notice: ${(result.meta.deletedTitle || id).slice(0, 120)}`,
    });

    return { success: true, data: result.payload };
  } catch (err) {
    console.error("Failed to delete SEU notice:", err);
    return { success: false, error: "Failed to delete notice." };
  }
}

export async function upsertSeuCalendarEvent(raw: unknown) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };

  const parsed = calendarInputSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid calendar event fields",
    };
  }

  try {
    const d = parsed.data;
    const id = d.id?.trim() || `admin-cal-${crypto.randomBytes(4).toString("hex")}`;

    const nextItem: OfficialCalendarItem = {
      id,
      dateLabel: d.dateLabel,
      isoDate: d.isoDate ?? null,
      isoEndDate: d.isoEndDate ?? null,
      semesterLabel: d.semesterLabel,
      semester: d.semester,
      year: d.year,
      system: d.system,
      title: d.title,
      category: d.category,
      critical: Boolean(d.critical),
    };

    const result = await mutateSeuSnapshotInTx(
      SEU_SNAPSHOT_KEYS.calendar,
      "calendar",
      getOfficialSeuCalendar,
      isValidCalendarPayload,
      (current) => {
        const existingIdx = current.items.findIndex((item) => item.id === id);
        const nextItems =
          existingIdx >= 0
            ? current.items.map((item, idx) => (idx === existingIdx ? nextItem : item))
            : [nextItem, ...current.items];

        const nextPayload: OfficialSeuCalendarPayload = {
          ...current,
          items: nextItems.slice(0, 350),
          syncedAt: new Date().toISOString(),
          isLive: true,
          dataSource: "database",
        };
        return { ok: true, payload: nextPayload, meta: { isUpdate: existingIdx >= 0 } };
      }
    );

    if (!result.ok) {
      return { success: false, error: result.error };
    }

    bustSeuSectionCaches("calendar");
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: result.meta.isUpdate ? "seu.calendar.update" : "seu.calendar.create",
      targetType: "SeuSyncSnapshot",
      targetId: id,
      summary: `${result.meta.isUpdate ? "Updated" : "Added"} SEU calendar event (${d.system}): ${d.title.slice(0, 120)}`,
    });

    return { success: true, data: result.payload };
  } catch (err) {
    console.error("Failed to save SEU calendar event:", err);
    return { success: false, error: "Failed to save calendar event." };
  }
}

export async function deleteSeuCalendarEvent(id: string) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };
  if (!id || id.length > 200) return { success: false, error: "Invalid event ID" };

  try {
    const result = await mutateSeuSnapshotInTx(
      SEU_SNAPSHOT_KEYS.calendar,
      "calendar",
      getOfficialSeuCalendar,
      isValidCalendarPayload,
      (current) => {
        const target = current.items.find((e) => e.id === id);
        if (!target) {
          return { ok: false, error: "Calendar event not found in snapshot." };
        }
        const nextItems = current.items.filter((e) => e.id !== id);
        if (nextItems.length === 0) {
          return { ok: false, error: "Keep at least one calendar event in the snapshot." };
        }

        const nextPayload: OfficialSeuCalendarPayload = {
          ...current,
          items: nextItems,
          syncedAt: new Date().toISOString(),
          isLive: true,
          dataSource: "database",
        };
        return { ok: true, payload: nextPayload, meta: { deletedTitle: target.title } };
      }
    );

    if (!result.ok) {
      return { success: false, error: result.error };
    }

    bustSeuSectionCaches("calendar");
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "seu.calendar.delete",
      targetType: "SeuSyncSnapshot",
      targetId: id,
      summary: `Deleted SEU calendar event: ${(result.meta.deletedTitle || id).slice(0, 120)}`,
    });

    return { success: true, data: result.payload };
  } catch (err) {
    console.error("Failed to delete calendar event:", err);
    return { success: false, error: "Failed to delete calendar event." };
  }
}

export async function upsertSeuTuitionProgram(raw: unknown) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };

  const parsed = tuitionProgramInputSchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || "Invalid tuition program" };
  }

  try {
    const prog: OfficialProgramTuition = parsed.data;
    const result = await mutateSeuSnapshotInTx(
      SEU_SNAPSHOT_KEYS.tuition,
      "tuition",
      getOfficialSeuTuition,
      isValidTuitionPayload,
      (current) => {
        const existingIdx = current.programs.findIndex((p) => p.id === prog.id);
        const nextPrograms =
          existingIdx >= 0
            ? current.programs.map((p, idx) => (idx === existingIdx ? prog : p))
            : [...current.programs, prog];

        const nextPayload: OfficialSeuTuitionPayload = {
          ...current,
          programs: nextPrograms.slice(0, 60),
          syncedAt: new Date().toISOString(),
          isLive: true,
          dataSource: "database",
        };
        return { ok: true, payload: nextPayload, meta: { isUpdate: existingIdx >= 0 } };
      }
    );

    if (!result.ok) {
      return { success: false, error: result.error };
    }

    bustSeuSectionCaches("tuition");
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: result.meta.isUpdate ? "seu.tuition.update" : "seu.tuition.create",
      targetType: "SeuSyncSnapshot",
      targetId: prog.id,
      summary: `${result.meta.isUpdate ? "Updated" : "Added"} tuition rate for ${prog.shortLabel} (৳${prog.perCreditFee}/cr)`,
    });

    return { success: true, data: result.payload };
  } catch (err) {
    console.error("Failed to save tuition program:", err);
    return { success: false, error: "Failed to save tuition program." };
  }
}

export async function deleteSeuTuitionProgram(id: string) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };
  if (!id || id.length > 60) return { success: false, error: "Invalid program ID" };

  try {
    const result = await mutateSeuSnapshotInTx(
      SEU_SNAPSHOT_KEYS.tuition,
      "tuition",
      getOfficialSeuTuition,
      isValidTuitionPayload,
      (current) => {
        const target = current.programs.find((p) => p.id === id);
        if (!target) {
          return { ok: false, error: "Tuition program not found in snapshot." };
        }
        const nextPrograms = current.programs.filter((p) => p.id !== id);
        if (nextPrograms.length < 6) {
          return { ok: false, error: "At least 6 programs must remain in the tuition snapshot." };
        }

        const nextPayload: OfficialSeuTuitionPayload = {
          ...current,
          programs: nextPrograms,
          syncedAt: new Date().toISOString(),
          isLive: true,
          dataSource: "database",
        };
        return { ok: true, payload: nextPayload, meta: undefined };
      }
    );

    if (!result.ok) {
      return { success: false, error: result.error };
    }

    bustSeuSectionCaches("tuition");
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "seu.tuition.delete",
      targetType: "SeuSyncSnapshot",
      targetId: id,
      summary: `Deleted tuition program: ${id}`,
    });

    return { success: true, data: result.payload };
  } catch (err) {
    console.error("Failed to delete tuition program:", err);
    return { success: false, error: "Failed to delete tuition program." };
  }
}

export async function updateSeuAdmissionFeesAndWaivers(raw: {
  admissionFees: OfficialAdmissionFeeItem[];
  waiverSlabs: OfficialWaiverSlab[];
}) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };

  const parsed = admissionFeesAndWaiversSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid fees/waiver data",
    };
  }

  try {
    const result = await mutateSeuSnapshotInTx(
      SEU_SNAPSHOT_KEYS.tuition,
      "tuition",
      getOfficialSeuTuition,
      isValidTuitionPayload,
      (current) => {
        const nextPayload: OfficialSeuTuitionPayload = {
          ...current,
          admissionFees: parsed.data.admissionFees,
          waiverSlabs: parsed.data.waiverSlabs,
          syncedAt: new Date().toISOString(),
          isLive: true,
          dataSource: "database",
        };
        return { ok: true, payload: nextPayload, meta: undefined };
      }
    );

    if (!result.ok) {
      return { success: false, error: result.error };
    }

    bustSeuSectionCaches("tuition");
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "seu.tuition_fees_waivers.update",
      targetType: "SeuSyncSnapshot",
      targetId: SEU_SNAPSHOT_KEYS.tuition,
      summary: `Updated SEU admission fees (${parsed.data.admissionFees.length}) and waiver slabs (${parsed.data.waiverSlabs.length})`,
    });

    return { success: true, data: result.payload };
  } catch (err) {
    console.error("Failed to update admission fees & waivers:", err);
    return { success: false, error: "Failed to update admission fees & waivers." };
  }
}

export async function importSeuSnapshotJson(
  section: "notices" | "calendar" | "tuition",
  rawJson: string
) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };

  if (!rawJson || rawJson.length > 1_200_000) {
    return { success: false, error: "JSON payload is empty or exceeds 1.2 MB limit." };
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawJson);
  } catch {
    return { success: false, error: "Invalid JSON syntax." };
  }

  if (!parsedJson || typeof parsedJson !== "object") {
    return { success: false, error: "JSON payload must be an object or array." };
  }

  try {
    const nowIso = new Date().toISOString();
    if (section === "notices") {
      const itemsRaw = Array.isArray(parsedJson)
        ? parsedJson
        : (parsedJson as { items?: unknown }).items;
      const itemsRes = z.array(noticeInputSchema).min(1).max(200).safeParse(itemsRaw);
      if (!itemsRes.success) {
        return { success: false, error: itemsRes.error.issues[0]?.message || "Invalid notices JSON" };
      }
      const current = await getOfficialSeuNotices();
      const normalized: OfficialSeuNotice[] = itemsRes.data.map((d) => {
        const slug = slugifyTitle(d.title);
        return {
          id: d.id?.trim() || `admin-notice-${crypto.randomBytes(4).toString("hex")}`,
          title: d.title,
          slug,
          url: d.url || `https://seu.edu.bd/notices/${slug}`,
          category: d.category,
          publishedAt: new Date(d.publishedAt).toISOString(),
          excerpt: d.excerpt,
          imageUrl: d.imageUrl || null,
        };
      });
      await persistOfficialSeuSnapshots(
        {
          notices: { ...current, items: normalized, syncedAt: nowIso, isLive: true, dataSource: "database" },
        },
        { isAdminOverride: true }
      );
    } else if (section === "calendar") {
      const itemsRaw = Array.isArray(parsedJson)
        ? parsedJson
        : (parsedJson as { items?: unknown }).items;
      const itemsRes = z.array(calendarInputSchema).min(1).max(350).safeParse(itemsRaw);
      if (!itemsRes.success) {
        return { success: false, error: itemsRes.error.issues[0]?.message || "Invalid calendar JSON" };
      }
      const current = await getOfficialSeuCalendar();
      const normalized: OfficialCalendarItem[] = itemsRes.data.map((d) => ({
        id: d.id?.trim() || `admin-cal-${crypto.randomBytes(4).toString("hex")}`,
        dateLabel: d.dateLabel,
        isoDate: d.isoDate ?? null,
        isoEndDate: d.isoEndDate ?? null,
        semesterLabel: d.semesterLabel,
        semester: d.semester,
        year: d.year,
        system: d.system,
        title: d.title,
        category: d.category,
        critical: Boolean(d.critical),
      }));
      await persistOfficialSeuSnapshots(
        {
          calendar: { ...current, items: normalized, syncedAt: nowIso, isLive: true, dataSource: "database" },
        },
        { isAdminOverride: true }
      );
    } else {
      if (Array.isArray(parsedJson)) {
        return { success: false, error: "Tuition JSON must be an object containing a programs array." };
      }
      const obj = parsedJson as {
        programs?: unknown;
        admissionFees?: unknown;
        waiverSlabs?: unknown;
      };
      const progRes = z.array(tuitionProgramInputSchema).min(6).max(60).safeParse(obj.programs);
      if (!progRes.success) {
        return { success: false, error: progRes.error.issues[0]?.message || "Invalid tuition programs JSON" };
      }
      const current = await getOfficialSeuTuition();
      const extraRes = admissionFeesAndWaiversSchema.safeParse({
        admissionFees: obj.admissionFees ?? current.admissionFees,
        waiverSlabs: obj.waiverSlabs ?? current.waiverSlabs,
      });
      if (!extraRes.success) {
        return { success: false, error: extraRes.error.issues[0]?.message || "Invalid fees/waiver JSON" };
      }
      await persistOfficialSeuSnapshots(
        {
          tuition: {
            ...current,
            programs: progRes.data,
            admissionFees: extraRes.data.admissionFees,
            waiverSlabs: extraRes.data.waiverSlabs,
            syncedAt: nowIso,
            isLive: true,
            dataSource: "database",
          },
        },
        { isAdminOverride: true }
      );
    }

    bustSeuSectionCaches(section);
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: `seu.${section}.import`,
      targetType: "SeuSyncSnapshot",
      targetId: section,
      summary: `Imported JSON snapshot for SEU ${section}`,
    });
    return { success: true };
  } catch (err) {
    console.error("Failed to import SEU snapshot JSON:", err);
    return { success: false, error: "Failed to import JSON snapshot." };
  }
}

export async function resetSeuSnapshotToBundled(section: "notices" | "calendar" | "tuition") {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };

  const key =
    section === "notices"
      ? SEU_SNAPSHOT_KEYS.notices
      : section === "calendar"
        ? SEU_SNAPSHOT_KEYS.calendar
        : SEU_SNAPSHOT_KEYS.tuition;

  try {
    await prisma.seuSyncSnapshot.deleteMany({ where: { key } });
    bustSeuSectionCaches(section);
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: `seu.${section}.reset`,
      targetType: "SeuSyncSnapshot",
      targetId: key,
      summary: `Reset SEU ${section} snapshot back to bundled baseline`,
    });
    return { success: true };
  } catch (err) {
    console.error("Failed to reset SEU snapshot:", err);
    return { success: false, error: "Failed to reset snapshot." };
  }
}
