import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  const timestamp = new Date().toISOString();
  try {
    await prisma.$queryRaw`SELECT 1`;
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
