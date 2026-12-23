import type { Metadata } from "next";
import { isGoogleOAuthConfigured } from "@/auth";
import { getLiveAppSettings, getLiveMembershipConfig } from "@/lib/site-config";
import RegisterClient from "./RegisterClient";

export const metadata: Metadata = {
  title: "Create Account",
  description:
    "Create your SEU Companion student account with your official id@seu.edu.bd email and get your 1st semester free.",
  robots: { index: false, follow: false },
};

export default async function RegisterPage() {
  const [settings, membership] = await Promise.all([
    getLiveAppSettings(),
    getLiveMembershipConfig(),
  ]);
  return (
    <RegisterClient
      googleEnabled={isGoogleOAuthConfigured}
      registrationsEnabled={settings.features.registrations}
      freeFirstSemesterEnabled={membership.freeFirstSemesterEnabled}
      semesterDurationDays={membership.semesterDurationDays}
    />
  );
}
