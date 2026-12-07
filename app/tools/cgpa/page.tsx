import { buildToolMetadata } from "@/lib/seo";
import { ToolStructuredData } from "@/components/ToolStructuredData";
import { QuickCgpaClient } from "./QuickCgpaClient";

export const metadata = buildToolMetadata("cgpa");

export default function QuickCgpaPage() {
  return (
    <>
      <ToolStructuredData slug="cgpa" />
      <QuickCgpaClient />
    </>
  );
}
