import { redirect } from "next/navigation";
import { requireAuthenticatedUser } from "@/lib/auth-guards";
import { getHomePathForRole } from "@/lib/role-access";
import { getLiveAppSettings, getLiveBusRoutes } from "@/lib/site-config";
import DriverPortalClient from "./DriverPortalClient";

export default async function DriverPortalPage() {
  const authRes = await requireAuthenticatedUser();
  if (!authRes.ok) {
    redirect("/login?callbackUrl=%2Fdashboard%2Fbus%2Fdriver");
  }
  if (authRes.user.role !== "DRIVER" && authRes.user.role !== "ADMIN") {
    redirect(getHomePathForRole(authRes.user.role, authRes.user.hasActiveMembership));
  }
  const [routes, settings] = await Promise.all([
    getLiveBusRoutes(),
    getLiveAppSettings(),
  ]);
  const liveTrackingEnabled =
    authRes.user.role === "ADMIN" || settings.features.busLiveTracking;

  return (
    <DriverPortalClient
      routes={routes}
      liveTrackingEnabled={liveTrackingEnabled}
    />
  );
}
