import { buildToolMetadata } from "@/lib/seo";
import { AttendanceClient } from "./AttendanceClient";

export const metadata = buildToolMetadata("attendance");

export default function AttendancePage() {
  return <AttendanceClient />;
}
