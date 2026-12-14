import { describe, it, expect } from "vitest";
import datasetRaw from "@/records/seu-programs-curriculum.json";
import {
  extractPrereqCodes,
  getProgramCatalogCourses,
  type SeuCurriculaDataset,
} from "@/lib/curriculum-data";

describe("SEU All-Department Curricula & Course Catalog Dataset", () => {
  const dataset = datasetRaw as SeuCurriculaDataset;

  it("includes all 12 SEU undergraduate departments plus Legacy CSE and graduate programs", () => {
    const ids = new Set(dataset.programs.map((p) => p.id));
    for (const requiredId of [
      "cse",
      "cse-legacy",
      "swe",
      "ict",
      "eee",
      "tex",
      "arc",
      "bba",
      "eco",
      "eng",
      "ban",
      "law",
      "phr",
      "mba-regular",
      "llm",
    ]) {
      expect(ids.has(requiredId)).toBe(true);
    }
    expect(dataset.programs.length).toBe(20);
  });

  it("has valid semesters, non-empty courses, and positive credits across all programs", () => {
    let totalCatalogCourses = 0;
    for (const prog of dataset.programs) {
      expect(prog.semesters.length).toBeGreaterThan(0);
      expect(prog.total_credits).toBeGreaterThan(0);
      const catalog = getProgramCatalogCourses(prog);
      expect(catalog.length).toBeGreaterThan(0);
      totalCatalogCourses += catalog.length;
      for (const c of catalog) {
        expect(c.code.trim().length).toBeGreaterThan(0);
        expect(c.title.trim().length).toBeGreaterThan(0);
      }
    }
    expect(totalCatalogCourses).toBeGreaterThan(1000);
  });

  it("extracts prerequisite course codes cleanly", () => {
    expect(extractPrereqCodes("Nil")).toEqual([]);
    expect(extractPrereqCodes("CSE1201, MAT1303")).toEqual(["CSE1201", "MAT1303"]);
    expect(extractPrereqCodes("BPH 2201 & BPH2202")).toEqual(["BPH2201", "BPH2202"]);
  });
});
