import { describe, it, expect } from "vitest";
import {
  isPlaceholderCourse,
  normalizeCourseCodeKey,
  normalizeFacultyNameKey,
  resolveProgramDepartmentCode,
} from "@/lib/course-faculty-utils";

describe("Course-Faculty Mapping & Deduplication Helpers", () => {
  it("normalizes course codes consistently regardless of spacing, hyphens, or case", () => {
    expect(normalizeCourseCodeKey("cse 2101")).toBe("CSE2101");
    expect(normalizeCourseCodeKey("  EEE  1101 ")).toBe("EEE1101");
    expect(normalizeCourseCodeKey("bph-1102")).toBe("BPH1102");
  });

  it("identifies placeholder curriculum slots while keeping real course codes", () => {
    expect(isPlaceholderCourse("CSE4XXX")).toBe(true);
    expect(isPlaceholderCourse("Elective I")).toBe(true);
    expect(isPlaceholderCourse("Major Course I", "Major Track Elective")).toBe(true);
    expect(isPlaceholderCourse("GED-01", "General Education Elective")).toBe(true);
    expect(isPlaceholderCourse("CSE2101", "Data Structures")).toBe(false);
    expect(isPlaceholderCourse("BPH1102L", "Pharmaceutical Chemistry Lab")).toBe(false);
    expect(isPlaceholderCourse("ARC1101", "Design Studio I")).toBe(false);
  });

  it("maps undergraduate and graduate program codes to canonical SEU department codes", () => {
    expect(resolveProgramDepartmentCode("CSE (141)")).toBe("CSE");
    expect(resolveProgramDepartmentCode("MBA (Regular)")).toBe("BBA");
    expect(resolveProgramDepartmentCode("MBA (Friday)")).toBe("BBA");
    expect(resolveProgramDepartmentCode("EMBA")).toBe("BBA");
    expect(resolveProgramDepartmentCode("MDS")).toBe("ECO");
    expect(resolveProgramDepartmentCode("LLM")).toBe("LAW");
    expect(resolveProgramDepartmentCode("MA-ENG")).toBe("ENG");
    expect(resolveProgramDepartmentCode("MA-BAN")).toBe("BAN");
  });

  it("normalizes faculty names by stripping academic titles to prevent duplicates", () => {
    expect(normalizeFacultyNameKey("Prof. Dr. Yusuf Mahbubul Islam PhD")).toBe(
      normalizeFacultyNameKey("Yusuf Mahbubul Islam")
    );
    expect(normalizeFacultyNameKey("Engr. Md. Ashraful Alam")).toBe(
      normalizeFacultyNameKey("Ashraful Alam")
    );
    expect(normalizeFacultyNameKey("Mr. John Doe")).toBe(normalizeFacultyNameKey("John Doe"));
    expect(normalizeFacultyNameKey("Prof. Dr.")).toBe("");
  });
});
