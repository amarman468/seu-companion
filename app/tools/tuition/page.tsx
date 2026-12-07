import { buildToolMetadata } from "@/lib/seo";
import { TuitionClient } from "./TuitionClient";

export const metadata = buildToolMetadata("tuition");

export default function TuitionPage() {
  return <TuitionClient />;
}
