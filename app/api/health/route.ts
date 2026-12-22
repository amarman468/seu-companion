import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const HEALTH_TIMEOUT_MS = 3_000;
const HEALTH_CACHE_TTL_MS = 5_000;

let lastHealthyAt = 0;
let inFlightPing: Promise<void> | null = null;

function getOrStartDbPing(): Promise<void> {
  if (!inFlightPing) {
    const pingPromise = Promise.resolve(prisma.$queryRaw`SELECT 1`)
      .then(() => {
        lastHealthyAt = Date.now();
      })
      .finally(() => {
        if (inFlightPing === pingPromise) {
          inFlightPing = null;
        }
      });
    // Prevent unhandled rejection if every caller times out before the underlying ping settles
    pingPromise.catch(() => {});
    inFlightPing = pingPromise;
  }
  return inFlightPing;
}

async function pingDatabaseWithTimeout(): Promise<void> {
  if (Date.now() - lastHealthyAt < HEALTH_CACHE_TTL_MS) {
    return;
  }

  const pingPromise = getOrStartDbPing();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      pingPromise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("DB health check timed out")), HEALTH_TIMEOUT_MS);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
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
