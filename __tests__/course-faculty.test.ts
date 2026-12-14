import { describe, it, expect } from "vitest";
import { normalizeCourseCodeKey, normalizeFacultyNameKey } from "@/lib/course-faculty-utils";

describe("Course-Faculty Mapping & Deduplication Helpers", () => {
  it("normalizes course codes consistently regardless of spacing or case", () => {
    expect(normalizeCourseCodeKey("cse 2101")).toBe("CSE2101");
    expect(normalizeCourseCodeKey("  EEE  1101 ")).toBe("EEE1101");
    expect(normalizeCourseCodeKey("bph-1102")).toBe("BPH-1102");
  });

  it("normalizes faculty names by stripping academic titles to prevent duplicates", () => {
    expect(normalizeFacultyNameKey("Prof. Dr. Yusuf Mahbubul Islam PhD")).toBe(
      normalizeFacultyNameKey("Yusuf Mahbubul Islam")
    );
    expect(normalizeFacultyNameKey("Engr. Md. Ashraful Alam")).toBe(
      normalizeFacultyNameKey("Ashraful Alam")
    );
    expect(normalizeFacultyNameKey("Mr. John Doe")).toBe(normalizeFacultyNameKey("John Doe"));
  });
});
