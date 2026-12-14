import { redirect } from "next/navigation";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { getOfficialSeuNotices } from "@/lib/seu-live-sync";
import { getDashboardStats } from "./actions";
import DashboardClient from "./DashboardClient";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const guard = await requireStudentOrAdmin();
  if (!guard.ok) {
    if (guard.status === 402) redirect("/activate");
    redirect(guard.status === 403 ? "/login?error=AccountSuspended" : "/login");
  }
  const [{ data: stats }, noticesPayload] = await Promise.all([
    getDashboardStats(),
    getOfficialSeuNotices(),
  ]);

  return (
    <DashboardClient
      stats={stats || {}}
      officialNotices={noticesPayload.items.slice(0, 4)}
      noticesLive={noticesPayload.isLive}
    />
  );
}
