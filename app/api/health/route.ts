import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const HEALTH_TIMEOUT_MS = 3000;
let inFlightPing: Promise<void> | null = null;

async function pingDatabaseWithTimeout(): Promise<void> {
  if (!inFlightPing) {
    inFlightPing = (async () => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([
          prisma.$queryRaw`SELECT 1`,
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error("DB health check timed out")), HEALTH_TIMEOUT_MS);
          }),
        ]);
      } finally {
        if (timer) clearTimeout(timer);
        inFlightPing = null;
      }
    })();
  }
  return inFlightPing;
}

export async function GET() {
  const timestamp = new Date().toISOString();
  try {
    await pingDatabaseWithTimeout();
    return NextResponse.json(
      { status: "ok", db: "ok", timestamp },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("[api/health] Database readiness check failed:", err);
    return NextResponse.json(
      { status: "degraded", db: "error", timestamp },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
