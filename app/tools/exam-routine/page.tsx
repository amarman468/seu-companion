import { permanentRedirect } from "next/navigation";

export default function LegacyExamRoutineRedirectPage() {
  permanentRedirect("/dashboard/exams");
}
