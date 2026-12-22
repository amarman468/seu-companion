import { buildToolMetadata } from "@/lib/seo";
import { getDhakaIsoDate } from "@/lib/timezone";
import { getLiveHackathons } from "@/lib/site-config";
import { ToolStructuredData } from "@/components/ToolStructuredData";
import { HackathonsClient } from "./HackathonsClient";

export const revalidate = 3600;
export const metadata = buildToolMetadata("hackathons");

export default async function HackathonsPage() {
  const [events, initialTodayIso] = await Promise.all([
    getLiveHackathons(),
    Promise.resolve(getDhakaIsoDate()),
  ]);
  return (
    <>
      <ToolStructuredData slug="hackathons" />
      <HackathonsClient initialTodayIso={initialTodayIso} events={events} />
    </>
  );
}
