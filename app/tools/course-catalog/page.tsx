import datasetRaw from "@/records/seu-programs-curriculum.json";
import { buildToolMetadata } from "@/lib/seo";
import { ToolStructuredData } from "@/components/ToolStructuredData";
import type { SeuCurriculaDataset } from "@/lib/curriculum-data";
import { CourseCatalogClient } from "./CourseCatalogClient";

export const metadata = buildToolMetadata("course-catalog");

export default function CourseCatalogPage() {
  const dataset = datasetRaw as SeuCurriculaDataset;
  return (
    <>
      <ToolStructuredData slug="course-catalog" />
      <CourseCatalogClient programs={dataset.programs} />
    </>
  );
}
