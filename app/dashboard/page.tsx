import { redirect } from "next/navigation";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { DRIVER_PORTAL_PATH } from "@/lib/role-access";
import { getOfficialSeuNotices } from "@/lib/seu-live-sync";
import { ServerMaintenanceView } from "@/components/ServerMaintenanceView";
import { getDashboardStats } from "./actions";
import DashboardClient from "./DashboardClient";

export const dynamic = "force-dynamic";

function raceWithTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    promise.catch(() => null),
    new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), timeoutMs);
    }),
  ]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

export default async function DashboardPage() {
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
    redirect("/login?callbackUrl=%2Fdashboard");
  }

  // Budget official notices fetch to 2s so /dashboard TTFB never stalls if seu.edu.bd hangs
  const noticesWithBudget = raceWithTimeout(getOfficialSeuNotices(), 2000);

  const [{ data: stats, error: statsError }, noticesPayload] = await Promise.all([
    getDashboardStats(),
    noticesWithBudget,
  ]);

  return (
    <DashboardClient
      stats={stats || {}}
      statsError={statsError ?? null}
      officialNotices={noticesPayload?.items.slice(0, 4) ?? []}
      noticesLive={Boolean(noticesPayload?.isLive)}
      initialNowIso={new Date().toISOString()}
    />
  );
}
