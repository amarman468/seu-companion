import { buildToolMetadata } from "@/lib/seo";
import { ToolStructuredData } from "@/components/ToolStructuredData";
import { getBloodDonors } from "./actions";
import { BloodDonorsClient } from "./BloodDonorsClient";

export const metadata = buildToolMetadata("blood-donors");
export const dynamic = "force-dynamic";

export default async function BloodDonorsPage() {
  const { data, error } = await getBloodDonors();
  return (
    <>
      <ToolStructuredData slug="blood-donors" />
      <BloodDonorsClient initialDonors={data} initialError={error ?? null} />
    </>
  );
}
