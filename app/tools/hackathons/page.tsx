import { buildToolMetadata } from "@/lib/seo";
import { getDhakaIsoDate } from "@/lib/timezone";
import { ToolStructuredData } from "@/components/ToolStructuredData";
import { HackathonsClient } from "./HackathonsClient";

export const revalidate = 3600;
export const metadata = buildToolMetadata("hackathons");

export default function HackathonsPage() {
  const initialTodayIso = getDhakaIsoDate();
  return (
    <>
      <ToolStructuredData slug="hackathons" />
      <HackathonsClient initialTodayIso={initialTodayIso} />
    </>
  );
}
