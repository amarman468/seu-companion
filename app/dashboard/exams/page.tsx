import { redirect } from "next/navigation";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { getExamSchedules } from "./actions";
import { ExamRoutineStudioClient } from "./ExamRoutineStudioClient";

export const dynamic = "force-dynamic";

export default async function DashboardExamsPage() {
  const guard = await requireStudentOrAdmin();
  if (!guard.ok) {
    if (guard.status === 402) redirect("/activate");
    redirect(guard.status === 403 ? "/login?error=AccountSuspended" : "/login?callbackUrl=/dashboard/exams");
  }
  const { data, error } = await getExamSchedules();
  return <ExamRoutineStudioClient initialExams={data} initialError={error ?? null} />;
}
