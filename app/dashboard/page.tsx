import { getDashboardStats } from "./actions";
import DashboardClient from "./DashboardClient";

export default async function DashboardPage() {
  const { data: stats } = await getDashboardStats();

  return <DashboardClient stats={stats || {}} />;
}
