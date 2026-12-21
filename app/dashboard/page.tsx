import { redirect } from "next/navigation";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { DRIVER_PORTAL_PATH } from "@/lib/role-access";
import { getOfficialSeuNotices } from "@/lib/seu-live-sync";
import { getDashboardStats } from "./actions";
import DashboardClient from "./DashboardClient";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const guard = await requireStudentOrAdmin();
  if (!guard.ok) {
    if (guard.status === 402) redirect("/activate");
    if (guard.status === 403) {
      if (guard.error.includes("Driver")) redirect(DRIVER_PORTAL_PATH);
      redirect("/login?error=AccountSuspended");
    }
    redirect("/login?callbackUrl=%2Fdashboard");
  }

  // Budget official notices fetch to 2s so /dashboard TTFB never stalls if seu.edu.bd hangs
  const noticesWithBudget = Promise.race([
    getOfficialSeuNotices(),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), 2000)),
  ]);

  const [{ data: stats }, noticesPayload] = await Promise.all([
    getDashboardStats(),
    noticesWithBudget,
  ]);

  return (
    <DashboardClient
      stats={stats || {}}
      officialNotices={noticesPayload?.items.slice(0, 4) ?? []}
      noticesLive={Boolean(noticesPayload?.isLive)}
      initialNowIso={new Date().toISOString()}
    />
  );
}
