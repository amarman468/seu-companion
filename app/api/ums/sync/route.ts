import { NextResponse } from "next/server";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { readJsonBody } from "@/lib/read-json-body";
import { assertPageWritable, getLiveAppSettings } from "@/lib/site-config";
import {
  applyUmsSyncPayload,
  getUmsSyncSummaryForUser,
  UmsSyncError,
  verifyUmsSyncBearerToken,
} from "@/lib/ums-sync";
import { umsSyncPayloadSchema } from "@/lib/ums-sync-types";

export const maxDuration = 30;

const MAX_UMS_SYNC_BODY_BYTES = 512_000;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
};

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.get("authorization") || "";
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  return match ? match[1].trim() : null;
}

/**
 * Lightweight sync status check for the Companion Extension / Mobile WebView
 * (never consumes the single-use Bearer sync token).
 */
export async function GET(req: Request) {
  try {
    const bearer = extractBearerToken(req);
    let userId: string;

    if (bearer) {
      const tokenCheck = await verifyUmsSyncBearerToken(bearer);
      if (!tokenCheck.ok) {
        return NextResponse.json(
          { ok: false, error: tokenCheck.error },
          { status: tokenCheck.status, headers: NO_STORE_HEADERS }
        );
      }
      userId = tokenCheck.data.user.id;
    } else {
      const guard = await requireStudentOrAdmin();
      if (!guard.ok) {
        return NextResponse.json(
          { ok: false, error: guard.error },
          { status: guard.status, headers: NO_STORE_HEADERS }
        );
      }
      const settings = await getLiveAppSettings();
      if (guard.user.role !== "ADMIN" && settings.features.umsSync === false) {
        return NextResponse.json(
          { ok: false, error: "UMS 1-Click Sync is currently paused by Campus Admin." },
          { status: 503, headers: NO_STORE_HEADERS }
        );
      }
      userId = guard.user.id;
    }

    const summary = await getUmsSyncSummaryForUser(userId);
    return NextResponse.json(
      {
        ok: true,
        enabled: true,
        studentId: summary.studentId,
        name: summary.name,
        department: summary.department,
        batch: summary.batch,
        counts: summary.counts,
        hasTuitionSnapshot: Boolean(summary.tuitionSnapshot),
        lastSync: summary.recentLogs[0] ?? null,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("GET /api/ums/sync failed:", err);
    return NextResponse.json(
      { ok: false, error: "Failed to check UMS sync status." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

/**
 * Unified Zero-Password UMS Sync Endpoint.
 * Accepts either:
 *   1. `Authorization: Bearer seu_sync_...` (Browser Extension / Mobile WebView)
 *   2. Active NextAuth Session cookie (Built-in /dashboard/ums-sync Web Import Hub)
 */
export async function POST(req: Request) {
  try {
    const bearer = extractBearerToken(req);
    let userId: string;
    let userRole: string;
    let consumeTokenId: string | undefined;

    if (bearer) {
      const tokenCheck = await verifyUmsSyncBearerToken(bearer);
      if (!tokenCheck.ok) {
        return NextResponse.json(
          { ok: false, error: tokenCheck.error },
          { status: tokenCheck.status, headers: NO_STORE_HEADERS }
        );
      }
      userId = tokenCheck.data.user.id;
      userRole = tokenCheck.data.user.role;
      consumeTokenId = tokenCheck.data.tokenId;
    } else {
      const guard = await requireStudentOrAdmin();
      if (!guard.ok) {
        return NextResponse.json(
          { ok: false, error: guard.error },
          { status: guard.status, headers: NO_STORE_HEADERS }
        );
      }
      const settings = await getLiveAppSettings();
      if (guard.user.role !== "ADMIN" && settings.features.umsSync === false) {
        return NextResponse.json(
          { ok: false, error: "UMS 1-Click Sync is currently paused by Campus Admin." },
          { status: 503, headers: NO_STORE_HEADERS }
        );
      }
      const readOnlyErr = await assertPageWritable(
        "/dashboard/ums-sync",
        guard.user.role,
        "UMS 1-Click Sync"
      );
      if (readOnlyErr) {
        return NextResponse.json(
          { ok: false, error: readOnlyErr },
          { status: 503, headers: NO_STORE_HEADERS }
        );
      }
      userId = guard.user.id;
      userRole = guard.user.role;
    }

    // Dual rate limiting: burst + hourly cap per authenticated student
    const [burstRl, hourRl] = await Promise.all([
      checkPersistentRateLimit(`ums-sync-burst:${userId}`, {
        maxRequests: 3,
        windowSeconds: 5 * 60,
      }),
      checkPersistentRateLimit(`ums-sync-hour:${userId}`, {
        maxRequests: 10,
        windowSeconds: 60 * 60,
      }),
    ]);
    if (!burstRl.success || !hourRl.success) {
      return NextResponse.json(
        {
          ok: false,
          error: "Too many UMS sync attempts. Please wait a few minutes and try again.",
        },
        { status: 429, headers: NO_STORE_HEADERS }
      );
    }

    const bodyResult = await readJsonBody(req, MAX_UMS_SYNC_BODY_BYTES);
    if (!bodyResult.ok) {
      return NextResponse.json(
        {
          ok: false,
          error:
            bodyResult.status === 413
              ? "UMS sync payload is too large (max 512 KB)."
              : "Invalid JSON payload.",
        },
        { status: bodyResult.status, headers: NO_STORE_HEADERS }
      );
    }

    const parsed = umsSyncPayloadSchema.safeParse(bodyResult.value);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: parsed.error.issues[0]?.message || "Invalid UMS sync payload.",
          issues: parsed.error.issues.slice(0, 5),
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const result = await applyUmsSyncPayload({
      userId,
      userRole,
      payload: parsed.data,
      consumeTokenId,
    });

    return NextResponse.json(
      {
        ok: true,
        ...result,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    if (err instanceof UmsSyncError) {
      return NextResponse.json(
        { ok: false, error: err.message },
        { status: err.status, headers: NO_STORE_HEADERS }
      );
    }
    console.error("POST /api/ums/sync failed:", err);
    return NextResponse.json(
      { ok: false, error: "Failed to save synced UMS records." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
