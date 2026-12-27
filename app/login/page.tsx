import type { Metadata } from "next";
import { isGoogleOAuthConfigured } from "@/auth";
import { getLiveMembershipConfig } from "@/lib/site-config";
import LoginClient from "./LoginClient";

export const metadata: Metadata = {
  title: "Sign In",
  description:
    "Sign in to your SEU Companion cloud student dashboard with your verified id@seu.edu.bd SEU Google Workspace account.",
  robots: { index: false, follow: false },
};

export default async function LoginPage() {
  const membership = await getLiveMembershipConfig();
  return (
    <LoginClient
      googleEnabled={isGoogleOAuthConfigured}
      freeFirstSemesterEnabled={membership.freeFirstSemesterEnabled}
      semesterDurationDays={membership.semesterDurationDays}
    />
  );
}
