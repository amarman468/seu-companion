import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PublicNavbar } from "@/components/PublicNavbar";
import { ServerMaintenanceView } from "@/components/ServerMaintenanceView";
import { SiteFooter } from "@/components/SiteFooter";
import { requireStudentOrAdminAllowUnpaid } from "@/lib/auth-guards";
import { getLiveAppSettings, getLiveMembershipPlansAndChannels } from "@/lib/site-config";
import { DRIVER_PORTAL_PATH, getSafeCallbackUrl } from "@/lib/role-access";
import { getMyMembershipStatus } from "./actions";
import { ActivateClient } from "./ActivateClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Activate SEU Student Pass",
  description:
    "Activate your SEU Companion Student Dashboard Pass via bKash, Nagad, or Access Code to unlock Cloud Sync, UMS OCR, AI Study Studio, Exam Routine, and ATS Resume Studio.",
  robots: { index: false, follow: false },
};

export default async function ActivatePage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string | string[]; renew?: string | string[] }>;
}) {
  const resolvedSearchParams = await searchParams;
  const rawCb = Array.isArray(resolvedSearchParams.callbackUrl)
    ? resolvedSearchParams.callbackUrl[0]
    : resolvedSearchParams.callbackUrl;
  const rawRenew = Array.isArray(resolvedSearchParams.renew)
    ? resolvedSearchParams.renew[0]
    : resolvedSearchParams.renew;
  const isRenew = rawRenew === "1";
  const safeCallbackUrl = getSafeCallbackUrl(rawCb);

  const guard = await requireStudentOrAdminAllowUnpaid();
  if (!guard.ok) {
    if (guard.status === 503) {
      return <ServerMaintenanceView message={guard.error} />;
    }
    if (guard.status === 403) {
      if (guard.error.includes("Driver")) {
        redirect(DRIVER_PORTAL_PATH);
      }
      redirect("/login?error=AccountSuspended");
    }
    if (isRenew) {
      redirect("/login?callbackUrl=%2Factivate%3Frenew%3D1");
    }
    redirect(
      safeCallbackUrl
        ? `/login?callbackUrl=${encodeURIComponent(safeCallbackUrl)}`
        : "/login"
    );
  }

  const retryParams = new URLSearchParams();
  if (isRenew) retryParams.set("renew", "1");
  if (safeCallbackUrl) retryParams.set("callbackUrl", safeCallbackUrl);
  const retryHref = retryParams.toString() ? `/activate?${retryParams.toString()}` : "/activate";

  const [statusRes, { plans, channels }, appSettings] = await Promise.all([
    getMyMembershipStatus(),
    getLiveMembershipPlansAndChannels(),
    getLiveAppSettings(),
  ]);
  const paymentSubmissionsEnabled =
    appSettings.features.paymentSubmissions || guard.user.role === "ADMIN";

  if (!statusRes.ok) {
    // Render a safe retry state instead of redirecting to /login (which proxy.ts bounces back to /activate)
    return (
      <div className="min-h-dvh flex flex-col bg-bg-dark text-text-primary">
        <PublicNavbar />
        <main id="main-content" className="flex-1 flex items-center justify-center px-4 py-24">
          <div className="studio-card max-w-md w-full p-6 text-center space-y-3">
            <h1 className="text-lg font-bold">Could not load your pass status</h1>
            <p className="text-xs text-text-secondary">
              {statusRes.error || "A temporary database issue occurred. Please refresh this page."}
            </p>
            <a
              href={retryHref}
              className="studio-cta inline-flex items-center justify-center px-4 py-2 text-xs font-bold"
            >
              Retry
            </a>
          </div>
        </main>
        <SiteFooter />
      </div>
    );
  }

  return (
    <div className="min-h-dvh flex flex-col bg-bg-dark text-text-primary">
      <PublicNavbar />
      <main id="main-content" className="flex-1 min-w-0 pt-[calc(4.75rem+env(safe-area-inset-top,0px))] sm:pt-[calc(5.5rem+env(safe-area-inset-top,0px))] pb-16 pl-[calc(1rem+env(safe-area-inset-left,0px))] pr-[calc(1rem+env(safe-area-inset-right,0px))] sm:pl-[calc(1.5rem+env(safe-area-inset-left,0px))] sm:pr-[calc(1.5rem+env(safe-area-inset-right,0px))] lg:pl-[calc(2rem+env(safe-area-inset-left,0px))] lg:pr-[calc(2rem+env(safe-area-inset-right,0px))] max-w-7xl w-full mx-auto">
        <ActivateClient
          initialSnapshot={statusRes.data}
          plans={plans}
          channels={channels}
          callbackUrl={safeCallbackUrl}
          paymentSubmissionsEnabled={paymentSubmissionsEnabled}
        />
      </main>
      <SiteFooter />
    </div>
  );
}
