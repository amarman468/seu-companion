import { buildToolMetadata } from "@/lib/seo";
import { getCpLeaderboard } from "./actions";
import { CpLeaderboardClient } from "./CpLeaderboardClient";

export const metadata = buildToolMetadata("cp-leaderboard");
export const dynamic = "force-dynamic";

export default async function CpLeaderboardPage() {
  const { data } = await getCpLeaderboard();
  return <CpLeaderboardClient initialEntries={data} />;
}
