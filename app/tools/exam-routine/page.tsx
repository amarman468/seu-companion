import { buildToolMetadata } from "@/lib/seo";
import { ExamRoutineClient } from "./ExamRoutineClient";

export const metadata = buildToolMetadata("exam-routine");

export default function ExamRoutinePage() {
  return <ExamRoutineClient />;
}
