import { redirect } from "next/navigation";
import { requireAuthenticatedUser } from "@/lib/auth-guards";
import { getHomePathForRole } from "@/lib/role-access";
import DriverPortalClient from "./DriverPortalClient";

export default async function DriverPortalPage() {
  const authRes = await requireAuthenticatedUser();
  if (!authRes.ok) {
    redirect("/login?callbackUrl=%2Fdashboard%2Fbus%2Fdriver");
  }
  if (authRes.user.role !== "DRIVER" && authRes.user.role !== "ADMIN") {
    redirect(getHomePathForRole(authRes.user.role, authRes.user.hasActiveMembership));
  }
  return <DriverPortalClient />;
}
