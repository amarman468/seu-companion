import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import {
  assertPageWritable,
  getLiveUiConfig,
  isFeatureEnabledForRole,
} from "@/lib/site-config";
import { DEFAULT_UI_CONFIG, type UiConfig } from "@/lib/site-config-types";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { stripImageMetadata, validateImageBuffer } from "@/lib/image";
import {
  deleteStoredFile,
  isPrivateStorageReady,
  putPrivateImage,
} from "@/lib/storage";
import {
  TO_LET_ALLOWED_PHOTO_MIMES,
  TO_LET_AMENITIES,
  TO_LET_AREAS,
  TO_LET_GENDER_PREFS,
  TO_LET_MAX_MULTIPART_BODY_BYTES,
  TO_LET_MAX_PHOTO_BYTES,
  TO_LET_MAX_PHOTOS_HARD_CAP,
  TO_LET_MAX_TOTAL_UPLOAD_BYTES,
  TO_LET_MODES,
  TO_LET_PROPERTY_TYPES,
} from "@/lib/to-let-constants";

export const maxDuration = 60;

const ALLOWED_AMENITIES_SET = new Set<string>(TO_LET_AMENITIES);

async function safeGetLiveUiConfig(): Promise<UiConfig> {
  try {
    if (typeof getLiveUiConfig === "function") {
      const cfg = await getLiveUiConfig();
      if (cfg?.modules?.toLet && cfg?.pageOverrides) return cfg;
    }
  } catch {
    // Fallback cleanly outside request/cache context
  }
  return DEFAULT_UI_CONFIG;
}

async function readBoundedMultipartFormData(
  req: NextRequest,
  maxBytes: number
): Promise<
  { ok: true; formData: FormData } | { ok: false; status: 400 | 413; error: string }
> {
  const contentLengthHeader = req.headers.get("content-length");
  if (contentLengthHeader) {
    const parsedLen = Number(contentLengthHeader);
    if (Number.isFinite(parsedLen) && parsedLen > maxBytes) {
      return {
        ok: false,
        status: 413,
        error: "Upload payload exceeds the 6 MB total photo limit.",
      };
    }
  }

  const contentType = req.headers.get("content-type") || "";
  if (!contentType.toLowerCase().startsWith("multipart/form-data")) {
    return {
      ok: false,
      status: 400,
      error: "Content-Type must be multipart/form-data.",
    };
  }

  // Fallback for synthetic unit-test requests that provide req.formData() without a readable body stream
  if (!req.body) {
    try {
      const formData = await req.formData();
      return { ok: true, formData };
    } catch {
      return { ok: false, status: 400, error: "Invalid multipart form data." };
    }
  }

  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        return {
          ok: false,
          status: 413,
          error: "Upload payload exceeds the 6 MB total photo limit.",
        };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, status: 400, error: "Failed to read upload body." };
  }

  const boundedBytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    boundedBytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    const formData = await new Response(boundedBytes, {
      headers: { "content-type": contentType },
    }).formData();
    return { ok: true, formData };
  } catch {
    return { ok: false, status: 400, error: "Invalid multipart form data." };
  }
}

const createListingSchema = z.object({
  listingMode: z.enum(TO_LET_MODES),
  propertyType: z.enum(TO_LET_PROPERTY_TYPES),
  genderPreference: z.enum(TO_LET_GENDER_PREFS),
  title: z
    .string()
    .trim()
    .min(4, "Title must be at least 4 characters.")
    .max(110, "Title cannot exceed 110 characters."),
  description: z
    .string()
    .trim()
    .min(12, "Add a clear description (at least 12 characters).")
    .max(1500, "Description cannot exceed 1,500 characters."),
  area: z.enum(TO_LET_AREAS),
  addressHint: z.string().trim().max(140).optional().default(""),
  distanceToCampus: z.string().trim().max(60).optional().default(""),
  rentBdt: z.coerce
    .number()
    .int("Monthly rent must be a whole number in BDT.")
    .min(0, "Rent cannot be negative.")
    .max(200_000, "Rent cannot exceed ৳200,000."),
  advanceBdt: z.preprocess(
    (val) => (val === "" || val === null || val === undefined ? undefined : val),
    z.coerce
      .number()
      .int("Advance must be a whole number in BDT.")
      .min(0, "Advance cannot be negative.")
      .max(500_000, "Advance cannot exceed ৳500,000.")
      .optional()
  ),
  utilitiesIncluded: z.boolean().default(false),
  availableFrom: z
    .string()
    .trim()
    .min(2, "Specify when the seat/room is available.")
    .max(40),
  seatsCount: z.coerce.number().int().min(1).max(10).default(1),
  amenities: z
    .array(z.string().trim())
    .max(15)
    .transform((items) =>
      Array.from(new Set(items.filter((a) => ALLOWED_AMENITIES_SET.has(a))))
    ),
  contactInfo: z
    .string()
    .trim()
    .min(5, "Add phone, WhatsApp, or Messenger contact info.")
    .max(120),
});

function parseAmenitiesField(raw: FormDataEntryValue | null): string[] {
  if (typeof raw !== "string" || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((v): v is string => typeof v === "string");
    }
  } catch {
    // Allow comma-separated fallback
  }
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function safeRevalidateTag(tag: string) {
  try {
    revalidateTag(tag, { expire: 0 });
  } catch {
    // Ignore outside request context
  }
}

export async function POST(req: NextRequest) {
  const uploadedBlobKeys: string[] = [];

  try {
    const guard = await requireStudentOrAdmin();
    if (!guard.ok) {
      return NextResponse.json({ error: guard.error }, { status: guard.status });
    }

    const isAdmin = guard.user.role === "ADMIN";
    if (
      typeof isFeatureEnabledForRole === "function" &&
      !(await isFeatureEnabledForRole("toLet", guard.user.role))
    ) {
      return NextResponse.json(
        { error: "Campus To-Let postings are temporarily paused by Campus Admin." },
        { status: 403 }
      );
    }

    if (typeof assertPageWritable === "function") {
      const readOnlyErr = await assertPageWritable(
        "/dashboard/to-let",
        guard.user.role,
        "Campus To-Let"
      );
      if (readOnlyErr) {
        return NextResponse.json({ error: readOnlyErr }, { status: 403 });
      }
    }

    const ui = await safeGetLiveUiConfig();
    if (!isAdmin && ui.pageOverrides["/dashboard/to-let"]?.isReadOnly) {
      return NextResponse.json(
        { error: "Campus To-Let is currently set to read-only by Campus Admin." },
        { status: 403 }
      );
    }

    const rl = await checkPersistentRateLimit(`tolet-post:${guard.user.id}`, {
      maxRequests: 8,
      windowSeconds: 86_400,
    });
    if (!rl.success) {
      return NextResponse.json(
        { error: "Daily To-Let posting limit reached (8/day). Try again tomorrow." },
        { status: 429 }
      );
    }

    const parsedBody = await readBoundedMultipartFormData(
      req,
      TO_LET_MAX_MULTIPART_BODY_BYTES
    );
    if (!parsedBody.ok) {
      return NextResponse.json(
        { error: parsedBody.error },
        { status: parsedBody.status }
      );
    }
    const formData = parsedBody.formData;

    const rawAmenities = formData.getAll("amenities");
    const amenitiesList =
      rawAmenities.length > 1
        ? rawAmenities.filter((v): v is string => typeof v === "string")
        : parseAmenitiesField(formData.get("amenities"));

    const utilitiesRaw = String(formData.get("utilitiesIncluded") || "").toLowerCase();
    const parsedFields = createListingSchema.safeParse({
      listingMode: String(formData.get("listingMode") || "OFFERING"),
      propertyType: String(formData.get("propertyType") || "Seat"),
      genderPreference: String(formData.get("genderPreference") || "Male"),
      title: String(formData.get("title") || ""),
      description: String(formData.get("description") || ""),
      area: String(formData.get("area") || "Tejgaon"),
      addressHint: String(formData.get("addressHint") || ""),
      distanceToCampus: String(formData.get("distanceToCampus") || ""),
      rentBdt: formData.get("rentBdt") ?? 0,
      advanceBdt: formData.get("advanceBdt"),
      utilitiesIncluded: utilitiesRaw === "true" || utilitiesRaw === "1",
      availableFrom: String(formData.get("availableFrom") || "Immediate"),
      seatsCount: formData.get("seatsCount") ?? 1,
      amenities: amenitiesList,
      contactInfo: String(formData.get("contactInfo") || ""),
    });

    if (!parsedFields.success) {
      return NextResponse.json(
        { error: parsedFields.error.issues[0]?.message || "Invalid listing details." },
        { status: 400 }
      );
    }

    const maxPhotosAllowed = isAdmin
      ? TO_LET_MAX_PHOTOS_HARD_CAP
      : Math.min(ui.modules.toLet.maxPhotosPerListing, TO_LET_MAX_PHOTOS_HARD_CAP);

    const rawPhotos = formData
      .getAll("photos")
      .filter((entry): entry is File => entry instanceof File && entry.size > 0);

    if (rawPhotos.length > maxPhotosAllowed) {
      return NextResponse.json(
        { error: `You can upload at most ${maxPhotosAllowed} photos per listing.` },
        { status: 400 }
      );
    }

    let totalBytes = 0;
    const preparedPhotos: Array<{
      fileName: string;
      mimeType: string;
      sizeBytes: number;
      buffer: Buffer;
      sortOrder: number;
    }> = [];

    for (let i = 0; i < rawPhotos.length; i++) {
      const file = rawPhotos[i];
      if (file.size > TO_LET_MAX_PHOTO_BYTES) {
        return NextResponse.json(
          { error: `"${file.name}" exceeds the 2 MB per-photo limit.` },
          { status: 400 }
        );
      }

      const rawBuf = Buffer.from(await file.arrayBuffer());
      const validated = validateImageBuffer(rawBuf, TO_LET_MAX_PHOTO_BYTES);
      if (!validated || !TO_LET_ALLOWED_PHOTO_MIMES.has(validated.contentType)) {
        return NextResponse.json(
          {
            error: `"${file.name}" must be a valid JPEG, PNG, or WebP image.`,
          },
          { status: 400 }
        );
      }

      const sanitized = stripImageMetadata(validated.buffer, validated.contentType);
      totalBytes += sanitized.byteLength;
      if (totalBytes > TO_LET_MAX_TOTAL_UPLOAD_BYTES) {
        return NextResponse.json(
          { error: "Total photo size cannot exceed 6 MB per listing." },
          { status: 400 }
        );
      }

      const cleanName = (file.name || `room-${i + 1}.jpg`)
        .replace(/[^\w.\-\s()]/g, "_")
        .slice(0, 120);

      preparedPhotos.push({
        fileName: cleanName,
        mimeType: validated.contentType,
        sizeBytes: sanitized.byteLength,
        buffer: sanitized,
        sortOrder: i,
      });
    }

    const canUseStorage =
      typeof isPrivateStorageReady === "function" ? isPrivateStorageReady() : false;

    const photoRows: Array<{
      fileName: string;
      mimeType: string;
      sizeBytes: number;
      storageKey: string | null;
      data: Buffer | null;
      sortOrder: number;
    }> = [];

    for (const p of preparedPhotos) {
      let storageKey: string | null = null;
      let fallbackBytes: Buffer | null = null;

      if (canUseStorage) {
        try {
          const stored = await putPrivateImage(p.buffer, p.mimeType, "to-let");
          storageKey = stored.key;
          uploadedBlobKeys.push(stored.key);
        } catch (storageErr) {
          console.warn(
            "[to-let] Private storage unavailable, falling back to DB BYTEA:",
            storageErr
          );
          fallbackBytes = p.buffer;
        }
      } else {
        fallbackBytes = p.buffer;
      }

      photoRows.push({
        fileName: p.fileName,
        mimeType: p.mimeType,
        sizeBytes: p.sizeBytes,
        storageKey,
        data: fallbackBytes,
        sortOrder: p.sortOrder,
      });
    }

    const data = parsedFields.data;
    const isApproved = isAdmin || !ui.modules.toLet.requireApproval;
    const maxActive = ui.modules.toLet.maxActiveListingsPerUser;

    const createPayload = {
      posterId: guard.user.id,
      listingMode: data.listingMode,
      propertyType: data.propertyType,
      genderPreference: data.genderPreference,
      title: data.title,
      description: data.description,
      area: data.area,
      addressHint: data.addressHint || null,
      distanceToCampus: data.distanceToCampus || null,
      rentBdt: data.rentBdt,
      advanceBdt: data.advanceBdt ?? null,
      utilitiesIncluded: data.utilitiesIncluded,
      availableFrom: data.availableFrom,
      seatsCount: data.seatsCount,
      amenities: data.amenities,
      contactInfo: data.contactInfo,
      isApproved,
      photos: photoRows.length > 0 ? { create: photoRows } : undefined,
    };

    let createdId = "";

    if (typeof prisma.$transaction === "function") {
      const txRes = await prisma.$transaction(async (tx) => {
        if (!isAdmin) {
          await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${guard.user.id} FOR UPDATE`;
          const activeCount = await tx.toLetListing.count({
            where: { posterId: guard.user.id, isBooked: false },
          });
          if (activeCount >= maxActive) {
            return {
              ok: false as const,
              quotaError: `You can have up to ${maxActive} active To-Let listings at a time. Mark older listings as booked or delete them first.`,
            };
          }
        }
        const created = await tx.toLetListing.create({
          data: createPayload,
          select: { id: true },
        });
        return { ok: true as const, id: created.id };
      });

      if (!txRes.ok) {
        await Promise.allSettled(uploadedBlobKeys.map((key) => deleteStoredFile(key)));
        return NextResponse.json({ error: txRes.quotaError }, { status: 400 });
      }
      createdId = txRes.id;
    } else {
      if (!isAdmin && typeof prisma.toLetListing.count === "function") {
        const activeCount = await prisma.toLetListing.count({
          where: { posterId: guard.user.id, isBooked: false },
        });
        if (activeCount >= maxActive) {
          await Promise.allSettled(uploadedBlobKeys.map((key) => deleteStoredFile(key)));
          return NextResponse.json(
            {
              error: `You can have up to ${maxActive} active To-Let listings at a time. Mark older listings as booked or delete them first.`,
            },
            { status: 400 }
          );
        }
      }
      const created = await prisma.toLetListing.create({
        data: createPayload,
        select: { id: true },
      });
      createdId = created.id;
    }

    safeRevalidateTag(CACHE_TAGS.toLet);
    revalidatePath("/dashboard/to-let");
    if (!isApproved) {
      revalidatePath("/dashboard/admin");
    }

    return NextResponse.json({
      success: true,
      id: createdId,
      pendingApproval: !isApproved,
    });
  } catch (err) {
    if (uploadedBlobKeys.length > 0) {
      await Promise.allSettled(uploadedBlobKeys.map((key) => deleteStoredFile(key)));
    }
    console.error("[to-let] Upload failed:", err);
    return NextResponse.json(
      { error: "Failed to publish To-Let listing. Please try again." },
      { status: 500 }
    );
  }
}
