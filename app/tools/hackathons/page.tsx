import { buildToolMetadata } from "@/lib/seo";
import { ToolStructuredData } from "@/components/ToolStructuredData";
import { HackathonsClient } from "./HackathonsClient";

export const metadata = buildToolMetadata("hackathons");

export default function HackathonsPage() {
  return (
    <>
      <ToolStructuredData slug="hackathons" />
      <HackathonsClient />
    </>
  );
}
