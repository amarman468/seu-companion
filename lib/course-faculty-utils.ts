export type ViewerAccessLevel = "guest" | "unpaid" | "active";

export interface PublicFacultyOption {
  id: string;
  name: string;
  initials: string | null;
  designation: string;
  departments: string[];
}

export interface PublicCourseFacultyEntry {
  facultyId: string;
  name: string;
  initials: string | null;
  designation: string;
  department: string;
  reportCount: number;
  totalReviews: number;
}

export interface CourseFacultyReviewItem {
  id: string;
  courseCode: string | null;
  teachingQuality: number;
  gradingFairness: number;
  helpfulness: number;
  reviewText: string;
  createdAt: string;
}

export interface CourseFacultyReviewDetail {
  facultyId: string;
  name: string;
  initials: string | null;
  designation: string;
  department: string;
  room: string | null;
  reportCount: number;
  overallRating: number;
  avgTeachingQuality: number;
  avgGradingFairness: number;
  avgHelpfulness: number;
  totalReviews: number;
  reviews: CourseFacultyReviewItem[];
}

export function normalizeCourseCodeKey(raw: string): string {
  return String(raw || "")
    .replace(/\s+/g, "")
    .toUpperCase()
    .slice(0, 20);
}

export function normalizeFacultyNameKey(raw: string): string {
  return String(raw || "")
    .toLowerCase()
    .replace(/\b(prof\.?|professor|dr\.?|engr\.?|mr\.?|ms\.?|mrs\.?|md\.?|ph\.?d\.?)\b/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
