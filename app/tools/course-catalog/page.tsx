import datasetRaw from "@/records/seu-programs-curriculum.json";
import { buildToolMetadata } from "@/lib/seo";
import { ToolStructuredData } from "@/components/ToolStructuredData";
import type { SeuCurriculaDataset } from "@/lib/curriculum-data";
import { getPublicCourseFacultyMap, getViewerAccessLevel } from "@/lib/course-faculty";
import { CourseCatalogClient } from "./CourseCatalogClient";

export const metadata = buildToolMetadata("course-catalog");

export default async function CourseCatalogPage() {
  const dataset = datasetRaw as SeuCurriculaDataset;
  const [courseFacultyMap, viewerAccess] = await Promise.all([
    getPublicCourseFacultyMap(),
    getViewerAccessLevel(),
  ]);

  return (
    <>
      <ToolStructuredData slug="course-catalog" />
      <CourseCatalogClient
        programs={dataset.programs}
        courseFacultyMap={courseFacultyMap}
        viewerAccess={viewerAccess}
      />
    </>
  );
}
