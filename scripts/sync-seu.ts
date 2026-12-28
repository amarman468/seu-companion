import fs from "node:fs";
import path from "node:path";
import {
  fetchLiveOfficialSeuCalendar,
  fetchLiveOfficialSeuNotices,
  fetchLiveOfficialSeuTuition,
  persistOfficialSeuSnapshots,
  type OfficialSeuCalendarPayload,
  type OfficialSeuNoticesPayload,
  type OfficialSeuTuitionPayload,
} from "../lib/seu-live-sync";

function loadDotEnvIfPresent() {
  for (const fileName of [".env.local", ".env"]) {
    const envPath = path.resolve(process.cwd(), fileName);
    if (!fs.existsSync(envPath)) continue;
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
}

interface SnapshotFileShape {
  generatedAt?: string;
  notices?: OfficialSeuNoticesPayload | null;
  calendar?: OfficialSeuCalendarPayload | null;
  tuition?: OfficialSeuTuitionPayload | null;
}

interface RemotePushResponseShape {
  ok?: boolean;
  error?: string;
  noticesSaved?: boolean;
  calendarSaved?: boolean;
  tuitionSaved?: boolean;
  sections?: {
    notices?: string;
    calendar?: string;
    tuition?: string;
  };
}

function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

async function main() {
  loadDotEnvIfPresent();

  const args = new Set(process.argv.slice(2));
  const skipDb = args.has("--no-db");
  const shouldPush = args.has("--push");
  const forcePush = args.has("--force-push");
  const pushIfSecret = args.has("--push-if-secret");
  const onlyIfChanged = args.has("--only-if-changed");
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

  let existing: SnapshotFileShape = {};
  if (fs.existsSync(snapshotPath)) {
    try {
      existing = JSON.parse(fs.readFileSync(snapshotPath, "utf8")) as SnapshotFileShape;
    } catch {
      existing = {};
    }
  }

  const noticesChanged = Boolean(notices) && !sameJson(notices?.items, existing.notices?.items);
  const calendarChanged =
    Boolean(calendar) &&
    (!sameJson(calendar?.items, existing.calendar?.items) ||
      calendar?.trimesterSourceUrl !== existing.calendar?.trimesterSourceUrl ||
      calendar?.biSemesterSourceUrl !== existing.calendar?.biSemesterSourceUrl);
  const tuitionChanged =
    Boolean(tuition) &&
    (!sameJson(tuition?.programs, existing.tuition?.programs) ||
      !sameJson(tuition?.admissionFees, existing.tuition?.admissionFees) ||
      !sameJson(tuition?.waiverSlabs, existing.tuition?.waiverSlabs));

  const anyDataChanged = noticesChanged || calendarChanged || tuitionChanged;

  // Execute remote push BEFORE advancing the local snapshot file so failed pushes are never masked
  // on subsequent `--only-if-changed` runs.
  const secret = process.env.CRON_SECRET?.trim();
  if ((shouldPush || (pushIfSecret && secret)) && (forcePush || !onlyIfChanged || anyDataChanged)) {
    const baseUrl = (process.env.SEU_SYNC_URL || "https://seu-companion.vercel.app").replace(
      /\/+$/,
      ""
    );
    if (!secret) {
      console.error("[sync:seu] --push requires CRON_SECRET to be set in the environment.");
      process.exit(1);
    }

    let parsedBaseUrl: URL;
    try {
      parsedBaseUrl = new URL(baseUrl);
    } catch {
      console.error(`[sync:seu] Invalid SEU_SYNC_URL: ${baseUrl}`);
      process.exit(1);
    }
    const isLocalHost =
      parsedBaseUrl.hostname === "localhost" || parsedBaseUrl.hostname === "127.0.0.1";
    if (parsedBaseUrl.protocol !== "https:" && !isLocalHost) {
      console.error(
        `[sync:seu] Refusing to send CRON_SECRET over non-HTTPS URL: ${baseUrl}`
      );
      process.exit(1);
    }

    const res = await fetch(`${baseUrl}/api/cron/sync-seu`, {
      method: "POST",
      signal: AbortSignal.timeout(30_000),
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

    let parsedJson: RemotePushResponseShape | null = null;
    try {
      parsedJson = JSON.parse(bodyText) as RemotePushResponseShape;
    } catch {
      console.error(`[sync:seu] Remote push returned invalid JSON: ${bodyText}`);
      process.exit(1);
    }

    if (!parsedJson || parsedJson.ok !== true) {
      console.error(`[sync:seu] Remote push did not report ok=true: ${bodyText}`);
      process.exit(1);
    }

    const requestedSections = [
      {
        name: "notices",
        requested: Boolean(notices && notices.items.length > 0),
        savedFlag: parsedJson.noticesSaved,
        status: parsedJson.sections?.notices,
      },
      {
        name: "calendar",
        requested: Boolean(calendar && calendar.items.length > 0),
        savedFlag: parsedJson.calendarSaved,
        status: parsedJson.sections?.calendar,
      },
      {
        name: "tuition",
        requested: Boolean(tuition && tuition.programs.length >= 6),
        savedFlag: parsedJson.tuitionSaved,
        status: parsedJson.sections?.tuition,
      },
    ];

    const unconfirmed = requestedSections.filter((s) => {
      if (!s.requested) return false;
      if (s.status) {
        return s.status !== "saved" && s.status !== "skipped_admin_override";
      }
      return s.savedFlag !== true;
    });

    if (unconfirmed.length > 0) {
      console.error(
        `[sync:seu] Remote push failed to confirm section(s): ${unconfirmed
          .map((s) => `${s.name}=${s.status ?? String(s.savedFlag)}`)
          .join(", ")} (response: ${bodyText})`
      );
      process.exit(1);
    }

    console.log(`[sync:seu] Remote push succeeded (${baseUrl}): ${bodyText}`);
  } else if (shouldPush || (pushIfSecret && secret)) {
    console.log("[sync:seu] Skipping remote push (--only-if-changed and no content diff).");
  } else if (pushIfSecret) {
    console.log("[sync:seu] CRON_SECRET not set; skipping direct API push.");
  }

  if (!skipDb && (!onlyIfChanged || anyDataChanged)) {
    const saved = await persistOfficialSeuSnapshots(
      { notices, calendar, tuition },
      { respectAdminOverride: true }
    );
    console.log(
      `[sync:seu] Database snapshot upsert: notices=${saved.noticesSaved}, calendar=${saved.calendarSaved}, tuition=${saved.tuitionSaved}`
    );
  } else if (!skipDb) {
    console.log("[sync:seu] Skipping local DB upsert (--only-if-changed and no content diff).");
  }

  if (!onlyIfChanged || anyDataChanged) {
    const nextSnapshot: SnapshotFileShape = {
      generatedAt: new Date().toISOString(),
      notices: notices
        ? noticesChanged || !existing.notices
          ? { ...notices, isLive: false, dataSource: "snapshot" }
          : existing.notices
        : (existing.notices ?? null),
      calendar: calendar
        ? calendarChanged || !existing.calendar
          ? { ...calendar, isLive: false, dataSource: "snapshot" }
          : existing.calendar
        : (existing.calendar ?? null),
      tuition: tuition
        ? tuitionChanged || !existing.tuition
          ? { ...tuition, isLive: false, dataSource: "snapshot" }
          : existing.tuition
        : (existing.tuition ?? null),
    };

    fs.mkdirSync(path.dirname(snapshotPath), { recursive: true });
    fs.writeFileSync(snapshotPath, JSON.stringify(nextSnapshot, null, 2) + "\n", "utf8");
    console.log(
      `[sync:seu] Updated ${path.relative(process.cwd(), snapshotPath)} (changed: notices=${noticesChanged}, calendar=${calendarChanged}, tuition=${tuitionChanged})`
    );
  } else {
    console.log("[sync:seu] No content changes detected; keeping existing snapshot file untouched.");
  }

  if (!skipDb) {
    try {
      const { prisma } = await import("../lib/prisma");
      await prisma.$disconnect();
    } catch {
      // Ignore if prisma was not initialized
    }
  }
}

main().catch((err) => {
  console.error("[sync:seu] Fatal error:", err);
  process.exit(1);
});
