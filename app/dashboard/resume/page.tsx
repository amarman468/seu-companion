import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { getStudentResume } from "./actions";
import { EMPTY_RESUME } from "@/lib/resume-utils";
import { ResumeStudioClient } from "./ResumeStudioClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Resume Builder Studio — SEU Companion",
  description:
    "Cloud-synced ATS student resume builder with 3 vector PDF templates, AI phrasing polish, and 1-click SEU profile & CGPA autofill.",
};

export default async function DashboardResumePage() {
  const guard = await requireStudentOrAdmin();
  if (!guard.ok) {
    if (guard.status === 402) redirect("/activate");
    redirect(guard.status === 403 ? "/login?error=AccountSuspended" : "/login?callbackUrl=/dashboard/resume");
  }

  const res = await getStudentResume();
  const initial = res.data ?? {
    exists: false,
    template: "classic" as const,
    data: EMPTY_RESUME,
    updatedAt: null,
  };

  return (
    <ResumeStudioClient
      initialData={initial.data}
      initialTemplate={initial.template}
      initialExists={initial.exists}
      initialUpdatedAt={initial.updatedAt}
      initialError={res.error ?? null}
    />
  );
}
