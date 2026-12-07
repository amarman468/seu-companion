import fs from "node:fs";
import path from "node:path";
import { buildToolMetadata } from "@/lib/seo";
import { CourseCatalogClient, type CatalogData } from "./CourseCatalogClient";

export const metadata = buildToolMetadata("course-catalog");

function loadCatalog(): CatalogData {
  try {
    const raw = fs.readFileSync(path.join(process.cwd(), "records", "cse-catalog.json"), "utf8");
    return JSON.parse(raw) as CatalogData;
  } catch {
    return {
      course_catalog: [],
      electives: { group_A_without_lab: [], group_B_with_lab: [] },
    };
  }
}

export default function CourseCatalogPage() {
  const data = loadCatalog();
  return <CourseCatalogClient data={data} />;
}
