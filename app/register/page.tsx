import { isGoogleOAuthConfigured } from "@/auth";
import RegisterClient from "./RegisterClient";

export default function RegisterPage() {
  return <RegisterClient googleEnabled={isGoogleOAuthConfigured} />;
}
