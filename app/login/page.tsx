import { isGoogleOAuthConfigured } from "@/auth";
import LoginClient from "./LoginClient";

export default function LoginPage() {
  return <LoginClient googleEnabled={isGoogleOAuthConfigured} />;
}
