import { describe, it, expect } from "vitest";
import {
  EMPTY_RESUME,
  SAMPLE_SEU_RESUME,
  evaluateResumeAts,
  hasResumeContent,
  moveArrayItem,
  normalizeResumeTemplate,
  sanitizeResumeData,
} from "@/lib/resume-utils";

describe("resume-utils", () => {
  it("normalizes templates with safe fallback", () => {
    expect(normalizeResumeTemplate("classic")).toBe("classic");
    expect(normalizeResumeTemplate("modern")).toBe("modern");
    expect(normalizeResumeTemplate("compact")).toBe("compact");
    expect(normalizeResumeTemplate("unknown")).toBe("classic");
    expect(normalizeResumeTemplate(null)).toBe("classic");
  });

  it("sanitizes arbitrary JSON payloads safely and clamps lengths", () => {
    const bad = {
      name: "A".repeat(250),
      email: "student@seu.edu.bd",
      links: [{ platform: "GitHub", url: "github.com/u" }, null, "bad"],
      achievements: ["ICPC", 42, null],
    };
    const cleaned = sanitizeResumeData(bad);
    expect(cleaned.name).toHaveLength(120);
    expect(cleaned.links).toHaveLength(1);
    expect(cleaned.links[0].id).toBe("l-0");
    expect(cleaned.achievements).toEqual(["ICPC"]);
    expect(hasResumeContent(cleaned)).toBe(true);
    expect(hasResumeContent(EMPTY_RESUME)).toBe(false);
    expect(hasResumeContent({ ...EMPTY_RESUME, softSkills: "Leadership" })).toBe(true);
    expect(hasResumeContent({ ...EMPTY_RESUME, languages: "Bengali, English" })).toBe(true);
    expect(
      hasResumeContent({
        ...EMPTY_RESUME,
        links: [{ id: "l-0", platform: "GitHub", url: "https://github.com/student" }],
      })
    ).toBe(true);
  });

  it("reorders array items cleanly within bounds", () => {
    expect(moveArrayItem(["a", "b", "c"], 1, -1)).toEqual(["b", "a", "c"]);
    expect(moveArrayItem(["a", "b", "c"], 1, 1)).toEqual(["a", "c", "b"]);
    expect(moveArrayItem(["a", "b", "c"], 0, -1)).toEqual(["a", "b", "c"]);
    expect(moveArrayItem(["a", "b", "c"], 2, 1)).toEqual(["a", "b", "c"]);
  });

  it("scores sample SEU resume at 100% ATS readiness with ideal 1-page density", () => {
    const sampleAts = evaluateResumeAts(SAMPLE_SEU_RESUME);
    expect(sampleAts.score).toBe(100);
    expect(sampleAts.checks.every((c) => c.ok)).toBe(true);
    expect(sampleAts.wordCount).toBeGreaterThan(100);

    const emptyAts = evaluateResumeAts(EMPTY_RESUME);
    expect(emptyAts.score).toBe(0);
    expect(emptyAts.pageEstimate).toBe("Empty");
  });
});
