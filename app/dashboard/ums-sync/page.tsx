import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { getLiveAppSettings } from "@/lib/site-config";
import { getUmsSyncSummaryForUser } from "@/lib/ums-sync";
import { ServerMaintenanceView } from "@/components/ServerMaintenanceView";
import UmsSyncClient from "./UmsSyncClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "UMS 1-Click Sync",
  description:
    "Zero-password academic sync from ums.seu.edu.bd for your SEU profile, class routine, CGPA transcript, exam schedule, and tuition ledger.",
  robots: { index: false, follow: false },
};

export default async function UmsSyncPage() {
  const guard = await requireStudentOrAdmin();
  if (!guard.ok) {
    if (guard.status === 503) {
      return <ServerMaintenanceView message={guard.error} />;
    }
    if (guard.status === 402) {
      redirect("/activate?callbackUrl=%2Fdashboard%2Fums-sync");
    }
    if (guard.status === 403) {
      redirect("/dashboard/bus/driver");
    }
    redirect("/login?callbackUrl=%2Fdashboard%2Fums-sync");
  }

  const [summary, settings] = await Promise.all([
    getUmsSyncSummaryForUser(guard.user.id),
    getLiveAppSettings(),
  ]);

  const featureEnabled = guard.user.role === "ADMIN" || settings.features.umsSync !== false;

  return (
    <UmsSyncClient
      initialSummary={summary}
      featureEnabled={featureEnabled}
      isAdmin={guard.user.role === "ADMIN"}
    />
  );
}
