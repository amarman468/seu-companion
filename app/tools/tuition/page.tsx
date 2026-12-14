import { buildToolMetadata } from "@/lib/seo";
import { ToolStructuredData } from "@/components/ToolStructuredData";
import { getOfficialSeuTuition } from "@/lib/seu-live-sync";
import { TuitionClient } from "./TuitionClient";

export const metadata = buildToolMetadata("tuition");
export const revalidate = 86400;

export default async function TuitionPage() {
  const tuitionData = await getOfficialSeuTuition();

  return (
    <>
      <ToolStructuredData slug="tuition" />
      <TuitionClient tuitionData={tuitionData} />
    </>
  );
}
