import datasetRaw from "@/records/seu-programs-curriculum.json";
import { buildToolMetadata } from "@/lib/seo";
import { ToolStructuredData } from "@/components/ToolStructuredData";
import type { SeuCurriculaDataset } from "@/lib/curriculum-data";
import { getPublicCourseFacultyMap, getPublicFacultyPickerList } from "@/lib/course-faculty";
import { CurriculumClient } from "./CurriculumClient";

export const revalidate = 300;
export const metadata = buildToolMetadata("curriculum");

export default async function CurriculumPage() {
  const dataset = datasetRaw as SeuCurriculaDataset;
  const [facultyOptions, courseFacultyMap] = await Promise.all([
    getPublicFacultyPickerList(),
    getPublicCourseFacultyMap(),
  ]);

  return (
    <>
      <ToolStructuredData slug="curriculum" />
      <CurriculumClient
        programs={dataset.programs}
        facultyOptions={facultyOptions}
        courseFacultyMap={courseFacultyMap}
      />
    </>
  );
}
