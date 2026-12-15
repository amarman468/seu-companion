import { buildToolMetadata } from "@/lib/seo";
import { ToolStructuredData } from "@/components/ToolStructuredData";
import { CampusGuideClient } from "./CampusGuideClient";

export const metadata = buildToolMetadata("campus-guide");

export default function CampusGuidePage() {
  return (
    <>
      <ToolStructuredData slug="campus-guide" />
      <CampusGuideClient />
    </>
  );
}
