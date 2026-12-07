import fs from "node:fs";
import path from "node:path";
import { buildToolMetadata } from "@/lib/seo";
import { CurriculumClient, type CurriculumData } from "./CurriculumClient";

export const metadata = buildToolMetadata("curriculum");

function loadCurriculum(): CurriculumData {
  try {
    const raw = fs.readFileSync(path.join(process.cwd(), "records", "cse-curriculum.json"), "utf8");
    return JSON.parse(raw) as CurriculumData;
  } catch {
    return {
      program: "B.Sc. in Computer Science & Engineering",
      total_semesters: 12,
      total_credits: 150,
      semesters: [],
    };
  }
}

export default function CurriculumPage() {
  const data = loadCurriculum();
  return <CurriculumClient data={data} />;
}
