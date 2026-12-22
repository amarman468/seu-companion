import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import prisma from "@/lib/prisma";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { getLiveUiConfig, isFeatureEnabledForRole } from "@/lib/site-config";
import { DEFAULT_UI_CONFIG, type UiConfig } from "@/lib/site-config-types";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { stripImageMetadata } from "@/lib/image";
import { deleteStoredFile, isPrivateStorageReady, putPrivateFile } from "@/lib/storage";
import { SEU_DEPARTMENTS } from "@/lib/constants";
import { getCurrentSeuSemester } from "@/lib/timezone";
import {
  inferDepartmentCodeFromCourseCode,
  ingestCourseFacultyFromSchedules,
  normalizeDisplayCourseCode,
} from "@/lib/course-faculty";

export const maxDuration = 60;

const MAX_SINGLE_FILE_BYTES = 2_500_000; // 2.5 MB per file

async function safeGetLiveUiConfig(): Promise<UiConfig> {
  try {
    if (typeof getLiveUiConfig === "function") {
      return await getLiveUiConfig();
    }
  } catch {
    // Fallback cleanly outside request/cache context
  }
  return DEFAULT_UI_CONFIG;
}
const MAX_TOTAL_BYTES = 4_000_000; // 4 MB total per upload
const MAX_MULTIPART_BODY_BYTES = 5_000_000; // Hard cap before parsing multipart payload
const EXAM_TYPES = new Set(["Midterm", "Final", "Quiz", "Lab Exam"]);
const VALID_DEPT_CODES = new Set<string>(SEU_DEPARTMENTS.map((d) => d.code));

async function readBoundedMultipartFormData(
  req: NextRequest,
  maxBytes: number
): Promise<{ ok: true; formData: FormData } | { ok: false; status: 400 | 413; error: string }> {
  const contentLengthHeader = req.headers.get("content-length");
  if (contentLengthHeader) {
    const parsedLen = Number(contentLengthHeader);
    if (Number.isFinite(parsedLen) && parsedLen > maxBytes) {
      return { ok: false, status: 413, error: "Upload payload exceeds the 4 MB limit." };
    }
  }

  const contentType = req.headers.get("content-type") || "";
  if (!contentType.toLowerCase().startsWith("multipart/form-data")) {
    return { ok: false, status: 400, error: "Content-Type must be multipart/form-data." };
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
        return { ok: false, status: 413, error: "Upload payload exceeds the 4 MB limit." };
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

function detectSafeFileMime(buf: Buffer): string | null {
  if (buf.length < 4) return null;
  // PDF: %PDF
  if (buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46) {
    return "application/pdf";
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "image/jpeg";
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return "image/png";
  }
  // WebP: RIFF....WEBP
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

function isSafeExternalUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === "https:";
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  try {
    const guard = await requireStudentOrAdmin();
    if (!guard.ok) {
      return NextResponse.json({ error: guard.error }, { status: guard.status });
    }

    if (!(await isFeatureEnabledForRole("questionBank", guard.user.role))) {
      return NextResponse.json(
        { error: "Question Bank uploads are temporarily paused by the administrator." },
        { status: 503 }
      );
    }

    const uiConfig = await safeGetLiveUiConfig();
    if (
      guard.user.role !== "ADMIN" &&
      uiConfig.pageOverrides["/dashboard/question-bank"]?.isReadOnly
    ) {
      return NextResponse.json(
        { error: "Question Bank is currently set to read-only by Campus Admin." },
        { status: 403 }
      );
    }
    const maxFiles = Math.min(10, Math.max(1, uiConfig.modules.questionBank.maxFilesPerSubmission));

    const rl = await checkPersistentRateLimit(`qbank-upload:${guard.user.id}`, {
      maxRequests: 12,
      windowSeconds: 3600,
    });
    if (!rl.success) {
      return NextResponse.json(
        { error: `Upload limit reached. Try again in ${Math.ceil(rl.resetInSeconds / 60)} min.` },
        { status: 429 }
      );
    }

    const multipartResult = await readBoundedMultipartFormData(req, MAX_MULTIPART_BODY_BYTES);
    if (!multipartResult.ok) {
      return NextResponse.json(
        { error: multipartResult.error },
        { status: multipartResult.status }
      );
    }

    const formData = multipartResult.formData;
    const rawCourseCode = String(formData.get("courseCode") || "").trim();
    const courseCode = normalizeDisplayCourseCode(rawCourseCode).toUpperCase().slice(0, 24);
    const courseTitle = String(formData.get("courseTitle") || "").trim().slice(0, 120);
    const rawDept = String(formData.get("departmentCode") || "").trim().toUpperCase().slice(0, 16);
    const departmentInput = VALID_DEPT_CODES.has(rawDept) ? rawDept : "";
    const facultyName = String(formData.get("facultyName") || "").trim().slice(0, 80);
    const facultyInitials = String(formData.get("facultyInitials") || "")
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 10);
    const examTypeRaw = String(formData.get("examType") || "Midterm").trim();
    const examType = EXAM_TYPES.has(examTypeRaw) ? examTypeRaw : "Midterm";
    const defaultSemester = getCurrentSeuSemester();
    const semester =
      String(formData.get("semester") || defaultSemester).trim().slice(0, 32) || defaultSemester;
    const titleInput = String(formData.get("title") || "").trim().slice(0, 140);
    const notes = String(formData.get("notes") || "").trim().slice(0, 1000);
    const externalUrl = String(formData.get("externalUrl") || "").trim().slice(0, 1000);

    if (!courseCode || courseCode.length < 3) {
      return NextResponse.json(
        { error: "Enter a valid course code (e.g. CSE261 or MAT1303)." },
        { status: 400 }
      );
    }

    if (externalUrl && !isSafeExternalUrl(externalUrl)) {
      return NextResponse.json(
        { error: "External link must be a valid https:// URL (e.g. Google Drive or PDF link)." },
        { status: 400 }
      );
    }

    const rawFiles = formData.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
    if (rawFiles.length === 0 && !externalUrl) {
      return NextResponse.json(
        { error: "Upload at least one image/PDF file or provide a Google Drive / PDF link." },
        { status: 400 }
      );
    }
    if (rawFiles.length > maxFiles) {
      return NextResponse.json(
        { error: `You can upload up to ${maxFiles} file${maxFiles === 1 ? "" : "s"} per question paper.` },
        { status: 400 }
      );
    }

    const preparedFiles: Array<{
      fileName: string;
      mimeType: string;
      sizeBytes: number;
      data: Buffer;
      sortOrder: number;
    }> = [];
    let totalBytes = 0;

    for (let i = 0; i < rawFiles.length; i++) {
      const f = rawFiles[i];
      if (f.size > MAX_SINGLE_FILE_BYTES) {
        return NextResponse.json(
          { error: `"${f.name}" exceeds 2.5 MB per-file limit.` },
          { status: 400 }
        );
      }
      totalBytes += f.size;
      if (totalBytes > MAX_TOTAL_BYTES) {
        return NextResponse.json(
          { error: "Total upload size must be under 4 MB (or share a Google Drive link instead)." },
          { status: 400 }
        );
      }
      const rawBuf = Buffer.from(await f.arrayBuffer());
      const detectedMime = detectSafeFileMime(rawBuf);
      if (!detectedMime) {
        return NextResponse.json(
          { error: `"${f.name}" is not a valid PDF, JPEG, PNG, or WebP file.` },
          { status: 400 }
        );
      }
      // Strip EXIF/GPS/device metadata from smartphone photos before storage
      const sanitizedBuf =
        detectedMime === "image/jpeg" ||
        detectedMime === "image/png" ||
        detectedMime === "image/webp"
          ? stripImageMetadata(rawBuf, detectedMime)
          : rawBuf;
      const cleanName = (f.name || `page-${i + 1}`)
        .replace(/[^a-zA-Z0-9._ -]/g, "_")
        .slice(0, 80);
      preparedFiles.push({
        fileName: cleanName,
        mimeType: detectedMime,
        sizeBytes: sanitizedBuf.length,
        data: sanitizedBuf,
        sortOrder: i,
      });
    }

    const inferredDept = inferDepartmentCodeFromCourseCode(courseCode);
    const departmentCode = departmentInput || inferredDept || null;
    const title = titleInput || `${courseCode} ${examType} Question (${semester})`;

    // Offload validated file binaries to private object storage (Vercel Blob / local .uploads)
    // so Postgres stays lean. Fall back gracefully to Postgres BYTEA if object storage is unavailable.
    const uploadedKeys: string[] = [];
    let filesForDb: Array<{
      fileName: string;
      mimeType: string;
      sizeBytes: number;
      data: Buffer | null;
      storageKey: string | null;
      sortOrder: number;
    }> = [];

    if (preparedFiles.length > 0) {
      if (isPrivateStorageReady()) {
        try {
          const storedRows: typeof filesForDb = [];
          for (const pf of preparedFiles) {
            const stored = await putPrivateFile(pf.data, pf.mimeType, "question-bank");
            uploadedKeys.push(stored.key);
            storedRows.push({
              fileName: pf.fileName,
              mimeType: pf.mimeType,
              sizeBytes: pf.sizeBytes,
              data: null,
              storageKey: stored.key,
              sortOrder: pf.sortOrder,
            });
          }
          filesForDb = storedRows;
        } catch (storageErr) {
          console.warn(
            "Question bank private storage unavailable; falling back to Postgres BYTEA:",
            storageErr
          );
          if (uploadedKeys.length > 0) {
            await Promise.allSettled(uploadedKeys.splice(0).map((key) => deleteStoredFile(key)));
          }
          filesForDb = preparedFiles.map((pf) => ({
            ...pf,
            storageKey: null,
          }));
        }
      } else {
        filesForDb = preparedFiles.map((pf) => ({
          ...pf,
          storageKey: null,
        }));
      }
    }

    let created: { id: string; courseCode: string; title: string };
    try {
      created = await prisma.questionPaper.create({
        data: {
          uploaderId: guard.user.id,
          courseCode,
          courseTitle: courseTitle || null,
          departmentCode,
          facultyName: facultyName || null,
          facultyInitials: facultyInitials || null,
          examType,
          semester,
          title,
          notes: notes || null,
          externalUrl: externalUrl || null,
          files: filesForDb.length > 0 ? { create: filesForDb } : undefined,
        },
        select: { id: true, courseCode: true, title: true },
      });
    } catch (dbErr) {
      if (uploadedKeys.length > 0) {
        await Promise.allSettled(uploadedKeys.map((key) => deleteStoredFile(key)));
      }
      throw dbErr;
    }

    // Best-effort sync of course -> faculty if faculty name/initials were provided
    const facLabel =
      facultyInitials && facultyName
        ? `[${facultyInitials}] ${facultyName}`
        : facultyName || (facultyInitials ? `[${facultyInitials}]` : null);
    if (facLabel) {
      try {
        const synced = await ingestCourseFacultyFromSchedules(guard.user.id, [
          { courseCode, faculty: facLabel },
        ]);
        if (synced.createdFaculty > 0 || synced.enrichedFaculty > 0) {
          revalidateTag(CACHE_TAGS.faculty, { expire: 0 });
          revalidatePath("/dashboard/faculty");
        }
        if (synced.createdFaculty > 0 || synced.enrichedFaculty > 0 || synced.mappingsAdded > 0) {
          revalidateTag(CACHE_TAGS.courseFaculty, { expire: 0 });
          revalidatePath("/tools/course-catalog");
          revalidatePath("/tools/curriculum");
        }
      } catch {
        // Non-fatal
      }
    }

    revalidatePath("/dashboard/question-bank");
    return NextResponse.json({ ok: true, id: created.id, title: created.title });
  } catch (err) {
    console.error("Question bank upload error:", err);
    return NextResponse.json({ error: "Failed to upload question paper." }, { status: 500 });
  }
}
