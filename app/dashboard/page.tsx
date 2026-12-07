import { redirect } from "next/navigation";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { getDashboardStats } from "./actions";
import DashboardClient from "./DashboardClient";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const guard = await requireStudentOrAdmin();
  if (!guard.ok) {
    redirect(guard.status === 403 ? "/login?error=AccountSuspended" : "/login");
  }
  const { data: stats } = await getDashboardStats();

  return <DashboardClient stats={stats || {}} />;
}
