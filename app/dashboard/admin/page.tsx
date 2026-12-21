import { redirect } from "next/navigation";
import { requireAuthenticatedUser } from "@/lib/auth-guards";
import { getHomePathForRole } from "@/lib/role-access";
import AdminDashboardClient from "./AdminClient";

export default async function AdminDashboardPage() {
  const authRes = await requireAuthenticatedUser();
  if (!authRes.ok) {
    redirect("/login?callbackUrl=%2Fdashboard%2Fadmin");
  }
  if (authRes.user.role !== "ADMIN") {
    redirect(getHomePathForRole(authRes.user.role, authRes.user.hasActiveMembership));
  }
  return <AdminDashboardClient />;
}
