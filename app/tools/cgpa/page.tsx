import { buildToolMetadata } from "@/lib/seo";
import { QuickCgpaClient } from "./QuickCgpaClient";

export const metadata = buildToolMetadata("cgpa");

export default function PublicCgpaPage() {
  return <QuickCgpaClient />;
}
