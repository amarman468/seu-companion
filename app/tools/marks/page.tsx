import { buildToolMetadata } from "@/lib/seo";
import { MarksTrackerClient } from "./MarksTrackerClient";

export const metadata = buildToolMetadata("marks");

export default function MarksPage() {
  return <MarksTrackerClient />;
}
