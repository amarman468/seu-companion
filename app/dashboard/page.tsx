import { getDashboardStats } from "./actions";
import DashboardClient from "./DashboardClient";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const { data: stats } = await getDashboardStats();

  return <DashboardClient stats={stats || {}} />;
}
