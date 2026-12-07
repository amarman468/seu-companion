import { buildToolMetadata } from "@/lib/seo";
import { ToolStructuredData } from "@/components/ToolStructuredData";
import { SeuHubClient } from "./SeuHubClient";

export const metadata = buildToolMetadata("seu-hub");

export default function SeuHubPage() {
  return (
    <>
      <ToolStructuredData slug="seu-hub" />
      <SeuHubClient />
    </>
  );
}
