import { after } from "next/server";
import { buildToolMetadata } from "@/lib/seo";
import { ToolStructuredData } from "@/components/ToolStructuredData";
import { getCpLeaderboardCachedOnly, refreshCpLeaderboardInBackground } from "./actions";
import { CpLeaderboardClient } from "./CpLeaderboardClient";

export const metadata = buildToolMetadata("cp-leaderboard");
export const dynamic = "force-dynamic";

export default async function CpLeaderboardPage() {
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
