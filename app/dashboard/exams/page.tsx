import { getExamSchedules } from "./actions";
import { ExamRoutineStudioClient } from "./ExamRoutineStudioClient";

export const dynamic = "force-dynamic";

export default async function DashboardExamsPage() {
  const { data } = await getExamSchedules();
  return <ExamRoutineStudioClient initialExams={data} />;
}
