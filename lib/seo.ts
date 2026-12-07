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
  },
  {
    slug: "cover-page",
    path: "/tools/cover-page",
    title: "SEU Assignment & Lab Cover Page Generator (Free PDF)",
    shortTitle: "Cover Page Generator",
    description:
      "Generate Classic, Modern, Minimal, or Lab Report Southeast University cover pages with 13-digit SEU student ID boxes, 318 faculty autofill, custom crest, and 1-click free vector PDF download.",
    keywords: ["SEU cover page generator", "Southeast University assignment cover page PDF", "SEU lab report cover"],
    category: "Documents",
    badge: "Free PDF",
  },
  {
    slug: "resume",
    path: "/tools/resume",
    title: "SEU Student Resume Builder (Free ATS Vector A4 PDF)",
    shortTitle: "Resume Builder",
    description:
      "Build an ATS-friendly A4 student resume with live preview, ATS readiness score, sample template, and crisp selectable-text vector PDF download—100% free forever.",
    keywords: ["SEU resume builder", "student CV maker", "ATS resume PDF Bangladesh"],
    category: "Documents",
    badge: "Free PDF",
  },
  {
    slug: "course-catalog",
    path: "/tools/course-catalog",
    title: "SEU CSE Course Catalog (111+ Courses, Prerequisites & Topics)",
    shortTitle: "Course Catalog",
    description:
      "Search 111+ Southeast University CSE core and elective courses with credits, prerequisite chains, full syllabus topics, and 1-click AI quiz practice.",
    keywords: ["SEU course catalog", "Southeast University CSE courses", "SEU prerequisites", "CSE syllabus"],
    category: "Academics",
  },
  {
    slug: "curriculum",
    path: "/tools/curriculum",
    title: "SEU CSE Semester-Wise Curriculum Roadmap (150 Credits)",
    shortTitle: "CSE Curriculum",
    description:
      "Explore the complete 12-semester, 150-credit B.Sc. in CSE curriculum at Southeast University with interactive syllabus modals, prerequisite highlighting, and completion tracking.",
    keywords: ["SEU CSE curriculum", "Southeast University semester plan", "CSE 150 credits roadmap"],
    category: "Academics",
  },
  {
    slug: "exam-routine",
    path: "/tools/exam-routine",
    title: "SEU Exam Routine Finder & Countdown Timeline (PNG & PDF)",
    shortTitle: "Exam Routine",
    description:
      "Build, paste, or filter your Southeast University midterm/final exam schedule with multi-course chips, live day countdowns, and 1-click free PNG poster & PDF export.",
    keywords: ["SEU exam routine", "Southeast University exam schedule", "SEU final routine"],
    category: "Academics",
    badge: "PNG & PDF",
  },
  {
    slug: "bus",
    path: "/tools/bus",
    title: "SEU Shuttle Bus Routes, Interactive Map & Pickup Schedules",
    shortTitle: "Bus Routes & Map",
    description:
      "Explore all 8 Southeast University Dhaka shuttle routes on an interactive stop-by-stop map with morning pickup times, landmarks, return schedules, and live GPS bus status.",
    keywords: ["SEU bus routes", "Southeast University shuttle schedule", "SEU Tejgaon bus map"],
    category: "Campus & Community",
    badge: "Interactive Map",
  },
  {
    slug: "seu-hub",
    path: "/tools/seu-hub",
    title: "SEU Quick Hub — Interactive Academic Calendar, Portals & Contacts",
    shortTitle: "SEU Quick Hub",
    description:
      "Interactive monthly Southeast University academic calendar with .ics export, official UMS/LMS/Library links, Tejgaon permanent campus info, and department contacts.",
    keywords: ["SEU academic calendar", "SEU UMS portal", "Southeast University contacts", "SEU Tejgaon campus"],
    category: "Campus & Community",
  },
  {
    slug: "blood-donors",
    path: "/tools/blood-donors",
    title: "SEU Blood Donor Directory",
    shortTitle: "Blood Donors",
    description:
      "Find eligible Southeast University student blood donors by blood group with server-protected phone privacy, or volunteer as a campus donor.",
    keywords: ["SEU blood bank", "Southeast University blood donors", "SEU emergency blood"],
    category: "Campus & Community",
  },
  {
    slug: "cp-leaderboard",
    path: "/tools/cp-leaderboard",
    title: "SEU Competitive Programming (Codeforces) Leaderboard",
    shortTitle: "CP Leaderboard",
    description:
      "Live Codeforces ratings, avatars, ranks, and 90-day problem-solving activity leaderboard for Southeast University competitive programmers.",
    keywords: ["SEU Codeforces leaderboard", "SEU competitive programming", "SEU ACM ICPC"],
    category: "Campus & Community",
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

export function buildToolJsonLd(slug: string) {
  const tool = PUBLIC_TOOLS.find((t) => t.slug === slug);
  if (!tool) return null;
  const fullUrl = `${SITE_URL}${tool.path}`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        name: tool.title,
        description: tool.description,
        url: fullUrl,
        applicationCategory: "EducationalApplication",
        operatingSystem: "Web",
        offers: {
          "@type": "Offer",
          price: "0",
          priceCurrency: "BDT",
        },
        publisher: {
          "@type": "Organization",
          name: "SEU Companion",
          url: SITE_URL,
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
          { "@type": "ListItem", position: 2, name: "Student Tools", item: `${SITE_URL}/tools` },
          { "@type": "ListItem", position: 3, name: tool.shortTitle, item: fullUrl },
        ],
      },
    ],
  };
}
