import { buildToolMetadata } from "@/lib/seo";
import { ToolStructuredData } from "@/components/ToolStructuredData";
import { TuitionClient } from "./TuitionClient";

export const metadata = buildToolMetadata("tuition");

export default function TuitionPage() {
  return (
    <>
      <ToolStructuredData slug="tuition" />
      <TuitionClient />
    </>
  );
}
