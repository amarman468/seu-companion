import { describe, it, expect } from "vitest";
import datasetRaw from "@/records/seu-programs-curriculum.json";
import {
  buildAiQuizHref,
  buildAiStudyHref,
  buildAiSyllabusHref,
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

  it("provides syllabus topics for every course across all 20 programs", () => {
    for (const prog of dataset.programs) {
      const allCourses = [
        ...prog.semesters.flatMap((s) => s.courses),
        ...prog.electiveTracks.flatMap((t) => t.courses),
      ];
      for (const c of allCourses) {
        expect(Array.isArray(c.topics), `${prog.id} ${c.code} missing topics`).toBe(true);
        expect((c.topics || []).length, `${prog.id} ${c.code} empty topics`).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("builds pre-filled AI Studio deep links for Study, Syllabus Guide, and Quiz", () => {
    const sample = { code: "EEE1101", title: "Electrical Circuits I", topics: ["Ohm's Law", "Mesh Analysis"] };

    const studyUrl = new URL(buildAiStudyHref(sample, "EEE"), "https://seu-companion.vercel.app");
    expect(studyUrl.pathname).toBe("/dashboard/ai");
    expect(studyUrl.searchParams.get("tab")).toBe("chat");
    expect(studyUrl.searchParams.get("code")).toBe("EEE1101");
    expect(studyUrl.searchParams.get("topic")).toBe("Electrical Circuits I");
    expect(studyUrl.searchParams.get("prompt")).toContain("EEE1101");

    const syllabusUrl = new URL(buildAiSyllabusHref(sample, "EEE"), "https://seu-companion.vercel.app");
    expect(syllabusUrl.pathname).toBe("/dashboard/ai");
    expect(syllabusUrl.searchParams.get("tab")).toBe("chat");
    expect(syllabusUrl.searchParams.get("prompt")).toContain("Mesh Analysis");

    const quizUrl = new URL(buildAiQuizHref(sample), "https://seu-companion.vercel.app");
    expect(quizUrl.pathname).toBe("/dashboard/ai");
    expect(quizUrl.searchParams.get("tab")).toBe("quiz");
    expect(quizUrl.searchParams.get("code")).toBe("EEE1101");
    expect(quizUrl.searchParams.get("topic")).toBe("Electrical Circuits I");
  });
});
