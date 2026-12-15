import { buildToolMetadata } from "@/lib/seo";
import { ToolStructuredData } from "@/components/ToolStructuredData";
import { CodeShareClient } from "./CodeShareClient";

export const metadata = buildToolMetadata("codeshare");

export default function CodeSharePage() {
  return (
    <>
      <ToolStructuredData slug="codeshare" />
      <CodeShareClient />
    </>
  );
}
