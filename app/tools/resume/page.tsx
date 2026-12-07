import { redirect } from "next/navigation";

export default function LegacyResumeRedirectPage() {
  redirect("/dashboard/resume");
}
