import type { Metadata } from "next";
import { isGoogleOAuthConfigured } from "@/auth";
import { getLiveAppSettings, getLiveMembershipConfig } from "@/lib/site-config";
import RegisterClient from "./RegisterClient";

export const metadata: Metadata = {
  title: "Create Account",
  description:
    "Join SEU Companion with your verified id@seu.edu.bd SEU Google Workspace account and get your 1st semester free.",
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
