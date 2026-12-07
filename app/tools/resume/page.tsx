import { buildToolMetadata } from "@/lib/seo";
import { ResumeBuilderClient } from "./ResumeBuilderClient";

export const metadata = buildToolMetadata("resume");

export default function ResumeBuilderPage() {
  return <ResumeBuilderClient />;
}
