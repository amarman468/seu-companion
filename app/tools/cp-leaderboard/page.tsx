import Link from "next/link";
import { after } from "next/server";
import { Trophy } from "lucide-react";
import { buildToolMetadata } from "@/lib/seo";
import { ToolStructuredData } from "@/components/ToolStructuredData";
import {
  checkCpLeaderboardAccess,
  getCpLeaderboardCachedOnly,
  refreshCpLeaderboardInBackground,
} from "@/lib/cp-leaderboard";
import { CpLeaderboardClient } from "./CpLeaderboardClient";

export const metadata = buildToolMetadata("cp-leaderboard");
export const dynamic = "force-dynamic";

export default async function CpLeaderboardPage() {
  const accessErr = await checkCpLeaderboardAccess();
  if (accessErr) {
    return (
      <>
        <ToolStructuredData slug="cp-leaderboard" />
        <div className="studio-card p-8 sm:p-10 text-center max-w-lg mx-auto space-y-3">
          <Trophy className="w-10 h-10 text-text-muted mx-auto" />
          <h1 className="text-xl font-bold text-text-primary">CP Leaderboard Unavailable</h1>
          <p className="text-sm text-text-secondary">{accessErr}</p>
          <Link
            href="/tools"
            className="inline-flex items-center justify-center px-4 py-2 text-xs studio-cta"
          >
            Back to Student Toolkit
          </Link>
        </div>
      </>
    );
  }

  const res = await getCpLeaderboardCachedOnly();

  if (res.needsRefresh) {
    try {
      if (typeof after === "function") {
        after(async () => {
          await refreshCpLeaderboardInBackground();
        });
      }
    } catch {
      // Ignore outside Next.js request lifecycle
    }
  }

  return (
    <>
      <ToolStructuredData slug="cp-leaderboard" />
      <CpLeaderboardClient
        initialEntries={res.data}
        initialLastSyncedAt={res.lastSyncedAt}
        initialStale={res.stale}
        initialError={res.error ?? null}
      />
    </>
  );
}
