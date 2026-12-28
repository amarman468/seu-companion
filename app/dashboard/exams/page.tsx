import { redirect } from "next/navigation";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { DRIVER_PORTAL_PATH } from "@/lib/role-access";
import { ServerMaintenanceView } from "@/components/ServerMaintenanceView";
import { getExamSchedules } from "./actions";
import { ExamRoutineStudioClient } from "./ExamRoutineStudioClient";

export const dynamic = "force-dynamic";

export default async function DashboardExamsPage() {
  const guard = await requireStudentOrAdmin();
  if (!guard.ok) {
    if (guard.status === 503) {
      return <ServerMaintenanceView message={guard.error} />;
    }
    if (guard.status === 402) redirect("/activate");
    if (guard.status === 403) {
      if (guard.error.includes("Driver")) redirect(DRIVER_PORTAL_PATH);
      redirect("/login?error=AccountSuspended");
    }
    redirect("/login?callbackUrl=%2Fdashboard%2Fexams");
  }
  const { data, error } = await getExamSchedules();
  return <ExamRoutineStudioClient initialExams={data} initialError={error ?? null} />;
}
