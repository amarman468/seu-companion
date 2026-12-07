import { buildToolMetadata } from "@/lib/seo";
import { ToolStructuredData } from "@/components/ToolStructuredData";
import { ResumeBuilderClient } from "./ResumeBuilderClient";

export const metadata = buildToolMetadata("resume");

export default function ResumeBuilderPage() {
  return (
    <>
      <ToolStructuredData slug="resume" />
      <ResumeBuilderClient />
    </>
  );
}
