import datasetRaw from "@/records/seu-programs-curriculum.json";
import { buildToolMetadata } from "@/lib/seo";
import { ToolStructuredData } from "@/components/ToolStructuredData";
import type { SeuCurriculaDataset } from "@/lib/curriculum-data";
import { getPublicFacultyPickerList, getViewerAccessLevel } from "@/lib/course-faculty";
import { CurriculumClient } from "./CurriculumClient";

export const metadata = buildToolMetadata("curriculum");

export default async function CurriculumPage() {
  const dataset = datasetRaw as SeuCurriculaDataset;
  const [facultyOptions, viewerAccess] = await Promise.all([
    getPublicFacultyPickerList(),
    getViewerAccessLevel(),
  ]);

  return (
    <>
      <ToolStructuredData slug="curriculum" />
      <CurriculumClient
        programs={dataset.programs}
        facultyOptions={facultyOptions}
        viewerAccess={viewerAccess}
      />
    </>
  );
}
