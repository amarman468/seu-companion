import facultyRaw from "@/records/faculty.json";
import { unstable_cache } from "next/cache";
import prisma from "@/lib/prisma";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { buildToolMetadata } from "@/lib/seo";
import { ToolStructuredData } from "@/components/ToolStructuredData";
import { getCurrentSeuSemester } from "@/lib/seu-live-sync";
import { CoverPageClient, type FacultyOption } from "./CoverPageClient";

export const metadata = buildToolMetadata("cover-page");
export const revalidate = 3600;

const staticFacultyFallback: FacultyOption[] = (
  facultyRaw as Array<{ name?: string; initials?: string }>
)
  .filter((f) => Boolean(f.name))
  .map((f) => ({
    name: f.name!,
    initials: f.initials || "",
  }));

const getPublicFacultyOptions = unstable_cache(
  async (): Promise<FacultyOption[]> => {
    try {
      const rows = await prisma.faculty.findMany({
        select: { name: true, initials: true },
        orderBy: { name: "asc" },
        take: 600,
      });
      if (rows.length >= 50) {
        return rows.map((r) => ({ name: r.name, initials: r.initials || "" }));
      }
      return staticFacultyFallback;
    } catch {
      return staticFacultyFallback;
    }
  },
  ["public-cover-page-faculty-v1"],
  { tags: [CACHE_TAGS.faculty], revalidate: 3600 }
);

export default async function CoverPageGeneratorPage() {
  const facultyOptions = await getPublicFacultyOptions();
  const defaultSemester = getCurrentSeuSemester();

  return (
    <>
      <ToolStructuredData slug="cover-page" />
      <CoverPageClient facultyOptions={facultyOptions} defaultSemester={defaultSemester} />
    </>
  );
}
