import { buildToolMetadata } from "@/lib/seo";
import { SeuHubClient } from "./SeuHubClient";

export const metadata = buildToolMetadata("seu-hub");

export default function SeuHubPage() {
  return <SeuHubClient />;
}
