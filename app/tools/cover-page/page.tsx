import fs from "node:fs";
import path from "node:path";
import { buildToolMetadata } from "@/lib/seo";
import { CoverPageClient, type FacultyOption } from "./CoverPageClient";

export const metadata = buildToolMetadata("cover-page");

function loadFacultyOptions(): FacultyOption[] {
  try {
    const raw = fs.readFileSync(path.join(process.cwd(), "records", "faculty.json"), "utf8");
    const list = JSON.parse(raw) as Array<{ name?: string; initials?: string }>;
    return list
      .filter((f) => f.name)
      .map((f) => ({
        name: f.name!,
        initials: f.initials || "",
      }));
  } catch {
    return [];
  }
}

export default function CoverPageGeneratorPage() {
  const facultyOptions = loadFacultyOptions();
  return <CoverPageClient facultyOptions={facultyOptions} />;
}
