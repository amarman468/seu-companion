import { buildToolMetadata } from "@/lib/seo";
import { ToolStructuredData } from "@/components/ToolStructuredData";
import { getCpLeaderboard } from "./actions";
import { CpLeaderboardClient } from "./CpLeaderboardClient";

export const metadata = buildToolMetadata("cp-leaderboard");
export const dynamic = "force-dynamic";

export default async function CpLeaderboardPage() {
  const res = await getCpLeaderboard();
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
