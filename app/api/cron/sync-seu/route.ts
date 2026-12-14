import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { runFullSeuDirectorySync } from "@/lib/seu-directory-sync";

export const maxDuration = 60;

function isAuthorizedCron(req: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const authHeader = req.headers.get("authorization") || "";
  return authHeader === `Bearer ${secret}`;
}

export async function GET(req: Request) {
  try {
    const cronOk = isAuthorizedCron(req);
    if (!cronOk) {
      const session = await auth();
      const role = (session?.user as { role?: string } | undefined)?.role;
      if (role !== "ADMIN") {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
    }

    const result = await runFullSeuDirectorySync();
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    console.error("SEU official sync cron failed:", err);
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Sync failed" },
      { status: 500 }
    );
  }
}
