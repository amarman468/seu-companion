import type { Metadata } from "next";
import { SITE_URL } from "@/lib/constants";

export interface PublicToolMeta {
  slug: string;
  path: string;
  title: string;
  shortTitle: string;
  description: string;
  keywords: string[];
  category: "Calculators" | "Documents" | "Academics" | "Campus & Community";
  badge?: string;
}

export const PUBLIC_TOOLS: PublicToolMeta[] = [
  {
    slug: "cgpa",
    path: "/tools/cgpa",
    title: "SEU CGPA Calculator (Official UGC 4.00 Scale)",
    shortTitle: "CGPA Calculator",
    description:
      "Calculate your Southeast University (SEU) semester GPA and cumulative CGPA instantly using the official Bangladesh UGC 4.00 grading scale—no sign-in required.",
    keywords: ["SEU CGPA calculator", "Southeast University GPA", "UGC grading scale", "SEU result calculator"],
    category: "Calculators",
  },
  {
    slug: "attendance",
    path: "/tools/attendance",
    title: "SEU Attendance Calculator (75% Eligibility Tracker)",
    shortTitle: "Attendance Calculator",
    description:
      "Check your Southeast University class attendance percentage, see how many classes you can safely skip, or how many consecutive classes you must attend to stay above 75%.",
    keywords: ["SEU attendance calculator", "75% attendance", "Southeast University attendance tracker"],
    category: "Calculators",
    badge: "New",
  },
  {
    slug: "tuition",
    path: "/tools/tuition",
    title: "SEU Tuition Fee & Waiver Calculator",
    shortTitle: "Tuition Calculator",
    description:
      "Estimate your Southeast University semester tuition fee with merit/sibling waivers, lab & bus fees, and official 40% / 30% / 30% installment breakdown.",
    keywords: ["SEU tuition calculator", "Southeast University waiver calculator", "SEU installment fees"],
    category: "Calculators",
    badge: "New",
  },
  {
    slug: "marks",
    path: "/tools/marks",
    title: "SEU Semester Marks & Final Grade Target Tracker",
    shortTitle: "Marks Tracker",
    description:
      "Track Midterm, CT, Attendance, Assignment, and Presentation marks per course and see the exact Final exam marks needed to secure your target grade (A+, A, A-, etc.).",
    keywords: ["SEU marks tracker", "SEU final exam target", "Southeast University assessment tracker"],
    category: "Calculators",
    badge: "New",
  },
  {
    slug: "cover-page",
    path: "/tools/cover-page",
    title: "SEU Assignment & Lab Cover Page Generator (PDF)",
    shortTitle: "Cover Page Generator",
    description:
      "Generate clean Classic or Modern Southeast University assignment and lab report cover pages with 13-digit SEU student ID boxes, faculty autofill, and vector PDF export.",
    keywords: ["SEU cover page generator", "Southeast University assignment cover page PDF", "SEU lab report cover"],
    category: "Documents",
    badge: "New",
  },
  {
    slug: "resume",
    path: "/tools/resume",
    title: "SEU Student Resume Builder (ATS-Friendly A4 PDF)",
    shortTitle: "Resume Builder",
    description:
      "Build an ATS-friendly A4 student resume with live preview and crisp selectable-text PDF export, tailored for Southeast University students and fresh graduates.",
    keywords: ["SEU resume builder", "student CV maker", "ATS resume PDF Bangladesh"],
    category: "Documents",
    badge: "New",
  },
  {
    slug: "course-catalog",
    path: "/tools/course-catalog",
    title: "SEU CSE Course Catalog (111+ Courses, Prerequisites & Topics)",
    shortTitle: "Course Catalog",
    description:
      "Search 111+ Southeast University CSE core and elective courses with credits, prerequisite chains, and full syllabus topics.",
    keywords: ["SEU course catalog", "Southeast University CSE courses", "SEU prerequisites", "CSE syllabus"],
    category: "Academics",
    badge: "New",
  },
  {
    slug: "curriculum",
    path: "/tools/curriculum",
    title: "SEU CSE Semester-Wise Curriculum Roadmap (150 Credits)",
    shortTitle: "CSE Curriculum",
    description:
      "Explore the complete 12-semester, 150-credit B.Sc. in CSE curriculum at Southeast University with prerequisites and interactive completed-course tracking.",
    keywords: ["SEU CSE curriculum", "Southeast University semester plan", "CSE 150 credits roadmap"],
    category: "Academics",
    badge: "New",
  },
  {
    slug: "exam-routine",
    path: "/tools/exam-routine",
    title: "SEU Exam Routine Finder & Countdown Timeline",
    shortTitle: "Exam Routine",
    description:
      "Build and search your Southeast University midterm/final exam schedule by course & section, see live day countdowns, and export as a printable schedule.",
    keywords: ["SEU exam routine", "Southeast University exam schedule", "SEU final routine"],
    category: "Academics",
    badge: "New",
  },
  {
    slug: "seu-hub",
    path: "/tools/seu-hub",
    title: "SEU Quick Hub — Academic Calendar, Portals, Contacts & Campus Info",
    shortTitle: "SEU Quick Hub",
    description:
      "Interactive Southeast University academic calendar, official UMS/LMS/Library portal links, Tejgaon permanent campus info, and important department contacts.",
    keywords: ["SEU academic calendar", "SEU UMS portal", "Southeast University contacts", "SEU Tejgaon campus"],
    category: "Campus & Community",
    badge: "New",
  },
  {
    slug: "blood-donors",
    path: "/tools/blood-donors",
    title: "SEU Blood Donor Directory",
    shortTitle: "Blood Donors",
    description:
      "Find verified Southeast University student blood donors by blood group with privacy-protected phone numbers, or volunteer as a donor.",
    keywords: ["SEU blood bank", "Southeast University blood donors", "SEU emergency blood"],
    category: "Campus & Community",
    badge: "New",
  },
  {
    slug: "cp-leaderboard",
    path: "/tools/cp-leaderboard",
    title: "SEU Competitive Programming (Codeforces) Leaderboard",
    shortTitle: "CP Leaderboard",
    description:
      "Live Codeforces ratings, ranks, and 3-month problem-solving activity leaderboard for Southeast University competitive programmers.",
    keywords: ["SEU Codeforces leaderboard", "SEU competitive programming", "SEU ACM ICPC"],
    category: "Campus & Community",
    badge: "New",
  },
];

export function buildToolMetadata(slug: string): Metadata {
  const tool = PUBLIC_TOOLS.find((t) => t.slug === slug);
  if (!tool) {
    return { title: "SEU Student Tools" };
  }
  const canonicalUrl = `${SITE_URL}${tool.path}`;
  return {
    title: tool.title,
    description: tool.description,
    keywords: tool.keywords,
    alternates: {
      canonical: tool.path,
    },
    openGraph: {
      title: `${tool.title} | SEU Companion`,
      description: tool.description,
      url: canonicalUrl,
      siteName: "SEU Companion",
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: `${tool.title} | SEU Companion`,
      description: tool.description,
    },
  };
}
