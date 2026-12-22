import type { Metadata } from "next";
import { isGoogleOAuthConfigured } from "@/auth";
import { getLiveAppSettings } from "@/lib/site-config";
import RegisterClient from "./RegisterClient";

export const metadata: Metadata = {
  title: "Create Account",
  description: "Create your SEU Companion student account to activate your Cloud Student Pass.",
  robots: { index: false, follow: false },
};

export default async function RegisterPage() {
  const settings = await getLiveAppSettings();
  return (
    <RegisterClient
      googleEnabled={isGoogleOAuthConfigured}
      registrationsEnabled={settings.features.registrations}
    />
  );
}
