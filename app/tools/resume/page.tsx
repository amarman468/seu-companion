import { permanentRedirect } from "next/navigation";

export default function LegacyResumeRedirectPage() {
  permanentRedirect("/dashboard/resume");
}
