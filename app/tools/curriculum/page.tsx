import curriculumRaw from "@/records/cse-curriculum.json";
import catalogRaw from "@/records/cse-catalog.json";
import { buildToolMetadata } from "@/lib/seo";
import { ToolStructuredData } from "@/components/ToolStructuredData";
import { CurriculumClient, type CurriculumData } from "./CurriculumClient";

export const metadata = buildToolMetadata("curriculum");

type RawCatalogEntry = { code: string; topics?: string[] };
const catalogObj = catalogRaw as {
  course_catalog: RawCatalogEntry[];
  electives: {
    group_A_without_lab: RawCatalogEntry[];
    group_B_with_lab: RawCatalogEntry[];
  };
};

const topicsByCode: Record<string, string[]> = {};
for (const entry of [
  ...catalogObj.course_catalog,
  ...catalogObj.electives.group_A_without_lab,
  ...catalogObj.electives.group_B_with_lab,
]) {
  if (entry.code && Array.isArray(entry.topics) && entry.topics.length > 0) {
    topicsByCode[entry.code.toUpperCase()] = entry.topics;
  }
}

export default function CurriculumPage() {
  return (
    <>
      <ToolStructuredData slug="curriculum" />
      <CurriculumClient
        data={curriculumRaw as CurriculumData}
        topicsByCode={topicsByCode}
      />
    </>
  );
}
