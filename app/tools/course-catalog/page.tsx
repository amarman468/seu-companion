import datasetRaw from "@/records/seu-programs-curriculum.json";
import { buildToolMetadata } from "@/lib/seo";
import { ToolStructuredData } from "@/components/ToolStructuredData";
import type { SeuCurriculaDataset } from "@/lib/curriculum-data";
import { getPublicCourseFacultyMap } from "@/lib/course-faculty";
import { getLiveMembershipConfig } from "@/lib/site-config";
import { CourseCatalogClient } from "./CourseCatalogClient";

export const revalidate = 300;
export const metadata = buildToolMetadata("course-catalog");

export default async function CourseCatalogPage() {
  const dataset = datasetRaw as SeuCurriculaDataset;
  const [courseFacultyMap, membershipConfig] = await Promise.all([
    getPublicCourseFacultyMap(),
    typeof getLiveMembershipConfig === "function"
      ? getLiveMembershipConfig()
      : Promise.resolve(null),
  ]);

  return (
    <>
      <ToolStructuredData slug="course-catalog" />
      <CourseCatalogClient
        programs={dataset.programs}
        courseFacultyMap={courseFacultyMap}
        semesterPriceBdt={membershipConfig?.semesterPriceBdt}
      />
    </>
  );
}
