import { redirect } from "next/navigation";
import { requireDriverOrAdmin } from "@/lib/auth-guards";
import { DASHBOARD_HOME_PATH } from "@/lib/role-access";
import { getLiveAppSettings, getLiveBusRoutes } from "@/lib/site-config";
import { ServerMaintenanceView } from "@/components/ServerMaintenanceView";
import DriverPortalClient from "./DriverPortalClient";

export const dynamic = "force-dynamic";

export default async function DriverPortalPage() {
  const guard = await requireDriverOrAdmin();
  if (!guard.ok) {
    if (guard.status === 503) {
      return <ServerMaintenanceView message={guard.error} />;
    }
    if (guard.status === 403) {
      if (guard.error.includes("Driver or Admin")) {
        redirect(DASHBOARD_HOME_PATH);
      }
      redirect("/login?error=AccountSuspended");
    }
    redirect("/login?callbackUrl=%2Fdashboard%2Fbus%2Fdriver");
  }

  const [routes, settings] = await Promise.all([
    getLiveBusRoutes(),
    getLiveAppSettings(),
  ]);
  const liveTrackingEnabled =
    guard.user.role === "ADMIN" || settings.features.busLiveTracking;

  return (
    <DriverPortalClient
      routes={routes}
      liveTrackingEnabled={liveTrackingEnabled}
    />
  );
}
