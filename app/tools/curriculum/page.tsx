import datasetRaw from "@/records/seu-programs-curriculum.json";
import { buildToolMetadata } from "@/lib/seo";
import { ToolStructuredData } from "@/components/ToolStructuredData";
import type { SeuCurriculaDataset } from "@/lib/curriculum-data";
import { CurriculumClient } from "./CurriculumClient";

export const metadata = buildToolMetadata("curriculum");

export default function CurriculumPage() {
  const dataset = datasetRaw as SeuCurriculaDataset;
  return (
    <>
      <ToolStructuredData slug="curriculum" />
      <CurriculumClient programs={dataset.programs} />
    </>
  );
}
