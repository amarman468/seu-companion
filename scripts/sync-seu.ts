import fs from "node:fs";
import path from "node:path";
import {
  fetchLiveOfficialSeuCalendar,
  fetchLiveOfficialSeuNotices,
  fetchLiveOfficialSeuTuition,
  persistOfficialSeuSnapshots,
} from "../lib/seu-live-sync";

function loadDotEnvIfPresent() {
  const envPath = path.resolve(process.cwd(), ".env");
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

async function main() {
  loadDotEnvIfPresent();

  const args = new Set(process.argv.slice(2));
  const skipDb = args.has("--no-db");
  const shouldPush = args.has("--push");
  const snapshotPath = path.resolve(process.cwd(), "records/seu-live-snapshot.json");

  console.log("[sync:seu] Fetching live official data from https://seu.edu.bd/ ...");
  const [notices, calendar, tuition] = await Promise.all([
    fetchLiveOfficialSeuNotices(),
    fetchLiveOfficialSeuCalendar(),
    fetchLiveOfficialSeuTuition(),
  ]);

  console.log(
    `[sync:seu] Fetched: notices=${notices?.items.length ?? 0}, calendar=${calendar?.items.length ?? 0}, tuition=${tuition?.programs.length ?? 0}`
  );

  if (!notices && !calendar && !tuition) {
    console.error("[sync:seu] Failed to fetch any live section from seu.edu.bd.");
    process.exit(1);
  }

  let existing: Record<string, unknown> = {};
  if (fs.existsSync(snapshotPath)) {
    try {
      existing = JSON.parse(fs.readFileSync(snapshotPath, "utf8")) as Record<string, unknown>;
    } catch {
      existing = {};
    }
  }

  const nextSnapshot = {
    generatedAt: new Date().toISOString(),
    notices: notices ? { ...notices, isLive: false, dataSource: "snapshot" } : existing.notices ?? null,
    calendar: calendar ? { ...calendar, isLive: false, dataSource: "snapshot" } : existing.calendar ?? null,
    tuition: tuition ? { ...tuition, isLive: false, dataSource: "snapshot" } : existing.tuition ?? null,
  };

  fs.mkdirSync(path.dirname(snapshotPath), { recursive: true });
  fs.writeFileSync(snapshotPath, JSON.stringify(nextSnapshot, null, 2) + "\n", "utf8");
  console.log(`[sync:seu] Updated ${path.relative(process.cwd(), snapshotPath)}`);

  if (!skipDb) {
    const saved = await persistOfficialSeuSnapshots({ notices, calendar, tuition });
    console.log(
      `[sync:seu] Database snapshot upsert: notices=${saved.noticesSaved}, calendar=${saved.calendarSaved}, tuition=${saved.tuitionSaved}`
    );
  }

  if (shouldPush) {
    const baseUrl = (process.env.SEU_SYNC_URL || "https://seu-companion.vercel.app").replace(/\/+$/, "");
    const secret = process.env.CRON_SECRET?.trim();
    if (!secret) {
      console.error("[sync:seu] --push requires CRON_SECRET to be set in the environment.");
      process.exit(1);
    }

    const res = await fetch(`${baseUrl}/api/cron/sync-seu`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${secret}`,
      },
      body: JSON.stringify({ notices, calendar, tuition }),
    });
    const bodyText = await res.text();
    if (!res.ok) {
      console.error(`[sync:seu] Remote push failed (HTTP ${res.status}): ${bodyText}`);
      process.exit(1);
    }
    console.log(`[sync:seu] Remote push succeeded (${baseUrl}): ${bodyText}`);
  }

  try {
    const { prisma } = await import("../lib/prisma");
    await prisma.$disconnect();
  } catch {
    // Ignore if prisma was not initialized
  }
}

main().catch((err) => {
  console.error("[sync:seu] Fatal error:", err);
  process.exit(1);
});
