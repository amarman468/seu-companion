import catalogRaw from "@/records/cse-catalog.json";
import { buildToolMetadata } from "@/lib/seo";
import { ToolStructuredData } from "@/components/ToolStructuredData";
import { CourseCatalogClient, type CatalogData } from "./CourseCatalogClient";

export const metadata = buildToolMetadata("course-catalog");

export default function CourseCatalogPage() {
  return (
    <>
      <ToolStructuredData slug="course-catalog" />
      <CourseCatalogClient data={catalogRaw as CatalogData} />
    </>
  );
}
