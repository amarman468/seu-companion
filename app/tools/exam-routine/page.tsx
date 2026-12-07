import { redirect } from "next/navigation";

export default function LegacyExamRoutineRedirectPage() {
  redirect("/dashboard/exams");
}
