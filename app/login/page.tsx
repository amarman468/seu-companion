import type { Metadata } from "next";
import { isGoogleOAuthConfigured } from "@/auth";
import LoginClient from "./LoginClient";

export const metadata: Metadata = {
  title: "Sign In",
  description: "Sign in to your SEU Companion cloud student dashboard.",
  robots: { index: false, follow: false },
};

export default function LoginPage() {
  return <LoginClient googleEnabled={isGoogleOAuthConfigured} />;
}
