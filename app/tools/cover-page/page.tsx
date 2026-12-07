import facultyRaw from "@/records/faculty.json";
import { buildToolMetadata } from "@/lib/seo";
import { ToolStructuredData } from "@/components/ToolStructuredData";
import { CoverPageClient, type FacultyOption } from "./CoverPageClient";

export const metadata = buildToolMetadata("cover-page");

const facultyOptions: FacultyOption[] = (
  facultyRaw as Array<{ name?: string; initials?: string }>
)
  .filter((f) => Boolean(f.name))
  .map((f) => ({
    name: f.name!,
    initials: f.initials || "",
  }));

export default function CoverPageGeneratorPage() {
  return (
    <>
      <ToolStructuredData slug="cover-page" />
      <CoverPageClient facultyOptions={facultyOptions} />
    </>
  );
}
