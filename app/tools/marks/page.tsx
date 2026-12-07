import { buildToolMetadata } from "@/lib/seo";
import { ToolStructuredData } from "@/components/ToolStructuredData";
import { MarksTrackerClient } from "./MarksTrackerClient";

export const metadata = buildToolMetadata("marks");

export default function MarksTrackerPage() {
  return (
    <>
      <ToolStructuredData slug="marks" />
      <MarksTrackerClient />
    </>
  );
}
