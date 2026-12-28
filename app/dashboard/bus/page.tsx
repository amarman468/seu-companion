import { redirect } from "next/navigation";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { DRIVER_PORTAL_PATH } from "@/lib/role-access";
import { getLiveAppSettings, getLiveBusRoutes } from "@/lib/site-config";
import { ServerMaintenanceView } from "@/components/ServerMaintenanceView";
import BusTrackerClient from "./BusTrackerClient";

export const dynamic = "force-dynamic";

export default async function BusPage() {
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
    redirect("/login?callbackUrl=%2Fdashboard%2Fbus");
  }

  const [routes, settings] = await Promise.all([
    getLiveBusRoutes(),
    getLiveAppSettings(),
  ]);

  return (
    <BusTrackerClient
      routes={routes}
      liveTrackingEnabled={settings.features.busLiveTracking}
    />
  );
}
