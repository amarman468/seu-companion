import { buildToolMetadata } from "@/lib/seo";
import { ToolStructuredData } from "@/components/ToolStructuredData";
import { ExamRoutineClient } from "./ExamRoutineClient";

export const metadata = buildToolMetadata("exam-routine");

export default function ExamRoutinePage() {
  return (
    <>
      <ToolStructuredData slug="exam-routine" />
      <ExamRoutineClient />
    </>
  );
}
