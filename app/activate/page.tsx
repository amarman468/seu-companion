import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PublicNavbar } from "@/components/PublicNavbar";
import { SiteFooter } from "@/components/SiteFooter";
import { requireStudentOrAdminAllowUnpaid } from "@/lib/auth-guards";
import { getMembershipPlans, getPaymentChannels } from "@/lib/membership";
import { DRIVER_PORTAL_PATH } from "@/lib/role-access";
import { getMyMembershipStatus } from "./actions";
import { ActivateClient } from "./ActivateClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Activate SEU Student Pass — SEU Companion",
  description:
    "Activate your SEU Companion Student Dashboard Pass via bKash, Nagad, or Access Code to unlock Cloud Sync, UMS OCR, AI Study Studio, Exam Routine, and ATS Resume Studio.",
  robots: { index: false, follow: false },
};

export default async function ActivatePage() {
  const guard = await requireStudentOrAdminAllowUnpaid();
  if (!guard.ok) {
    if (guard.status === 403) {
      if (guard.error.includes("Driver")) {
        redirect(DRIVER_PORTAL_PATH);
      }
      redirect("/login?error=AccountSuspended");
    }
    redirect("/login?callbackUrl=%2Factivate");
  }

  const statusRes = await getMyMembershipStatus();
  if (!statusRes.ok) {
    redirect("/login");
  }

  return (
    <div className="min-h-dvh flex flex-col bg-bg-dark text-text-primary">
      <PublicNavbar />
      <main className="flex-1 min-w-0 pt-[calc(4.75rem+env(safe-area-inset-top,0px))] sm:pt-[calc(5.5rem+env(safe-area-inset-top,0px))] pb-16 pl-[calc(1rem+env(safe-area-inset-left,0px))] pr-[calc(1rem+env(safe-area-inset-right,0px))] sm:pl-[calc(1.5rem+env(safe-area-inset-left,0px))] sm:pr-[calc(1.5rem+env(safe-area-inset-right,0px))] lg:pl-[calc(2rem+env(safe-area-inset-left,0px))] lg:pr-[calc(2rem+env(safe-area-inset-right,0px))] max-w-7xl w-full mx-auto">
        <ActivateClient
          initialSnapshot={statusRes.data}
          plans={getMembershipPlans()}
          channels={getPaymentChannels()}
        />
      </main>
      <SiteFooter />
    </div>
  );
}
