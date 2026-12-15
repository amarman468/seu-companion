import { describe, it, expect } from "vitest";
import {
  canSafelyUpgradeInitials,
  extractCanonicalCourseCode,
  inferDepartmentCodeFromCourseCode,
  isEligibleForAutoCreateFaculty,
  isPlaceholderCourse,
  normalizeCourseCodeKey,
  normalizeDisplayCourseCode,
  normalizeFacultyNameKey,
  parseFacultyLabel,
  resolveProgramDepartmentCode,
  stripCourseSectionSuffix,
} from "@/lib/course-faculty-utils";

describe("Course-Faculty Mapping & Deduplication Helpers", () => {
  it("normalizes course codes consistently regardless of section suffix, spacing, hyphens, or case", () => {
    expect(normalizeCourseCodeKey("cse 2101")).toBe("CSE2101");
    expect(normalizeCourseCodeKey("  EEE  1101 ")).toBe("EEE1101");
    expect(normalizeCourseCodeKey("bph-1102")).toBe("BPH1102");
    expect(normalizeCourseCodeKey("CSE359.1")).toBe("CSE359");
    expect(normalizeCourseCodeKey("CSE443.2")).toBe("CSE443");
    expect(normalizeCourseCodeKey("CSE261L.12")).toBe("CSE261L");
    expect(stripCourseSectionSuffix("CSE359.1")).toBe("CSE359");
    expect(normalizeDisplayCourseCode("CSE359.1")).toBe("CSE359");
    expect(normalizeDisplayCourseCode("eco 461.6")).toBe("ECO461");
    expect(normalizeDisplayCourseCode("General")).toBe("General");
  });

  it("extracts canonical root course codes by stripping UMS section suffixes", () => {
    expect(extractCanonicalCourseCode("CSE443.2")).toBe("CSE443");
    expect(extractCanonicalCourseCode("ECO461.6")).toBe("ECO461");
    expect(extractCanonicalCourseCode("CSE261L.3")).toBe("CSE261L");
    expect(extractCanonicalCourseCode("BPH-1102 (Sec 1)")).toBe("BPH1102");
    expect(extractCanonicalCourseCode("CSE4XXX")).toBeNull();
    expect(extractCanonicalCourseCode("GED-01")).toBeNull();
    expect(extractCanonicalCourseCode("TBA")).toBeNull();
  });

  it("infers canonical SEU departments from departmental course codes only", () => {
    expect(inferDepartmentCodeFromCourseCode("CSE443.2")).toBe("CSE");
    expect(inferDepartmentCodeFromCourseCode("ECO461.6")).toBe("ECO");
    expect(inferDepartmentCodeFromCourseCode("BPH2101")).toBe("PHR");
    expect(inferDepartmentCodeFromCourseCode("FIN301.1")).toBe("BBA");
    expect(inferDepartmentCodeFromCourseCode("EEE181L.1")).toBe("EEE");
    expect(inferDepartmentCodeFromCourseCode("ELL101")).toBe("ENG");
    expect(inferDepartmentCodeFromCourseCode("BEN101")).toBe("BAN");
    expect(inferDepartmentCodeFromCourseCode("LLB201")).toBe("LAW");
    // Cross-departmental service courses return null so faculty aren't misassigned
    expect(inferDepartmentCodeFromCourseCode("MAT141.2")).toBeNull();
    expect(inferDepartmentCodeFromCourseCode("PHY101")).toBeNull();
    expect(inferDepartmentCodeFromCourseCode("STA201")).toBeNull();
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

  it("parses SEU UMS faculty strings with bracketed/parenthesized initials and filters junk", () => {
    expect(parseFacultyLabel("[GMRN] Gazi Maliha Raisa Noor")).toEqual({
      name: "Gazi Maliha Raisa Noor",
      initials: "GMRN",
      hasExplicitInitials: true,
    });
    expect(parseFacultyLabel("[SKDA] Snigdha Krishna Das")).toEqual({
      name: "Snigdha Krishna Das",
      initials: "SKDA",
      hasExplicitInitials: true,
    });
    expect(parseFacultyLabel("Dr. Md. Ashraful Islam (MAI)")).toEqual({
      name: "Dr. Md. Ashraful Islam",
      initials: "MAI",
      hasExplicitInitials: true,
    });
    expect(parseFacultyLabel("Gazi Maliha Raisa Noor")).toEqual({
      name: "Gazi Maliha Raisa Noor",
      initials: null,
      hasExplicitInitials: false,
    });
    expect(parseFacultyLabel("[GMRN]")).toEqual({
      name: null,
      initials: "GMRN",
      hasExplicitInitials: true,
    });
    expect(parseFacultyLabel("GMRN")).toEqual({
      name: null,
      initials: "GMRN",
      hasExplicitInitials: false,
    });

    // Rejects placeholders, rooms, URLs, and malformed inputs
    expect(parseFacultyLabel("TBA")).toBeNull();
    expect(parseFacultyLabel("To Be Announced")).toBeNull();
    expect(parseFacultyLabel("N/A")).toBeNull();
    expect(parseFacultyLabel("Visiting Faculty")).toBeNull();
    expect(parseFacultyLabel("Room 502")).toBeNull();
    expect(parseFacultyLabel("SEU502")).toBeNull();
    expect(parseFacultyLabel("https://seu.edu.bd")).toBeNull();
    expect(parseFacultyLabel("")).toBeNull();
  });

  it("guards auto-creation against incomplete names while accepting real full names", () => {
    expect(isEligibleForAutoCreateFaculty("Gazi Maliha Raisa Noor")).toBe(true);
    expect(isEligibleForAutoCreateFaculty("Md. Tanbeer Jubaer")).toBe(true);
    expect(isEligibleForAutoCreateFaculty("M. A. Rahim")).toBe(true);

    expect(isEligibleForAutoCreateFaculty("Rahman")).toBe(false);
    expect(isEligibleForAutoCreateFaculty("Dr. Rahman")).toBe(false);
    expect(isEligibleForAutoCreateFaculty("A B")).toBe(false);
    expect(isEligibleForAutoCreateFaculty("TBA")).toBe(false);
  });

  it("backfills missing initials and safely upgrades naive seeded initials to official UMS codes", () => {
    // Missing initials -> backfill allowed
    expect(canSafelyUpgradeInitials("Gazi Maliha Raisa Noor", null, "GMRN")).toBe(true);
    // Naive seeded SKD -> official UMS SKDA for Snigdha Krishna Das
    expect(canSafelyUpgradeInitials("Snigdha Krishna Das", "SKD", "SKDA")).toBe(true);
    // Unrelated spam initials rejected
    expect(canSafelyUpgradeInitials("Snigdha Krishna Das", "SKD", "FAKE")).toBe(false);
    // Once upgraded to official non-naive SKDA, another code will not overwrite it
    expect(canSafelyUpgradeInitials("Snigdha Krishna Das", "SKDA", "SKDB")).toBe(false);
    // Same initials -> no-op
    expect(canSafelyUpgradeInitials("Snigdha Krishna Das", "SKDA", "SKDA")).toBe(false);
  });
});
