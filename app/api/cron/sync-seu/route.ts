import crypto from "crypto";
import { NextResponse } from "next/server";
import { runFullSeuDirectorySync } from "@/lib/seu-directory-sync";

export const maxDuration = 60;

function isAuthorizedCron(req: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const authHeader = req.headers.get("authorization") || "";
  const expected = `Bearer ${secret}`;
  const a = crypto.createHash("sha256").update(authHeader).digest();
  const b = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(a, b);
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
    const result = await runFullSeuDirectorySync();
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    console.error("SEU official sync cron failed:", err);
    return NextResponse.json({ ok: false, error: "Official SEU sync failed" }, { status: 500 });
  }
}
