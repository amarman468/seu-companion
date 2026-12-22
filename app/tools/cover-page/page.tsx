import facultyRaw from "@/records/faculty.json";
import { unstable_cache } from "next/cache";
import prisma from "@/lib/prisma";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { buildToolMetadata } from "@/lib/seo";
import { ToolStructuredData } from "@/components/ToolStructuredData";
import { getCurrentSeuSemester } from "@/lib/seu-live-sync";
import { getLiveAppSettings } from "@/lib/site-config";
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

const getCachedPublicFacultyOptions = unstable_cache(
  async (): Promise<FacultyOption[]> => {
    try {
      const rows = await prisma.faculty.findMany({
        select: { name: true, initials: true },
        orderBy: { name: "asc" },
        take: 2000,
      });
      if (rows.length >= 50) {
        return rows.map((r) => ({ name: r.name, initials: r.initials || "" }));
      }
      return staticFacultyFallback;
    } catch (err) {
      if (process.env.NEXT_PHASE === "phase-production-build") {
        return staticFacultyFallback;
      }
      throw err;
    }
  },
  ["public-cover-page-faculty-v2"],
  { tags: [CACHE_TAGS.faculty], revalidate: 3600 }
);

async function getPublicFacultyOptions(): Promise<FacultyOption[]> {
  try {
    return await getCachedPublicFacultyOptions();
  } catch (err) {
    console.error("[cover-page] Falling back to static faculty list:", err);
    return staticFacultyFallback;
  }
}

export default async function CoverPageGeneratorPage() {
  const [facultyOptions, settings] = await Promise.all([
    getPublicFacultyOptions(),
    typeof getLiveAppSettings === "function" ? getLiveAppSettings() : Promise.resolve(null),
  ]);
  const defaultSemester =
    settings?.currentSemesterOverride?.trim() || getCurrentSeuSemester();

  return (
    <>
      <ToolStructuredData slug="cover-page" />
      <CoverPageClient facultyOptions={facultyOptions} defaultSemester={defaultSemester} />
    </>
  );
}
