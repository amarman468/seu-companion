import { buildToolMetadata } from "@/lib/seo";
import { ToolStructuredData } from "@/components/ToolStructuredData";
import { AttendanceClient } from "./AttendanceClient";

export const metadata = buildToolMetadata("attendance");

export default function AttendancePage() {
  return (
    <>
      <ToolStructuredData slug="attendance" />
      <AttendanceClient />
    </>
  );
}
