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
      "Generate Classic, Modern, Minimal, or Lab Report Southeast University cover pages with 13-digit SEU student ID boxes, live SEU faculty autofill, custom crest, and 1-click free vector PDF download.",
    keywords: ["SEU cover page generator", "Southeast University assignment cover page PDF", "SEU lab report cover"],
    category: "Documents",
    badge: "Free PDF",
  },
  {
    slug: "course-catalog",
    path: "/tools/course-catalog",
    title: "SEU All-Department Course Catalog (20 Programs, 1,200+ Courses)",
    shortTitle: "Course Catalog",
    description:
      "Search 1,200+ Southeast University courses across all 12 undergraduate departments (CSE, SWE, ICT, EEE, Textile, Architecture, BBA, Economics, English, Bangla, Law, Pharmacy) and 7 graduate programs with credits, prerequisites, and major tracks.",
    keywords: [
      "SEU course catalog",
      "Southeast University courses",
      "SEU prerequisites",
      "SEU CSE EEE BBA Pharmacy Law Textile courses",
    ],
    category: "Academics",
    badge: "All 12 Depts",
  },
  {
    slug: "curriculum",
    path: "/tools/curriculum",
    title: "SEU All-Department Semester-Wise Curriculum Roadmap (20 Programs)",
    shortTitle: "SEU Curricula",
    description:
      "Explore official semester-by-semester curricula for all 12 SEU undergraduate departments (CSE, SWE, ICT, EEE, Textile, Architecture, BBA, Economics, English, Bangla, Law, Pharmacy) plus MBA, LLM, MDS & MA with prerequisite highlighting and progress tracking.",
    keywords: [
      "SEU curriculum",
      "Southeast University semester plan",
      "SEU CSE EEE BBA Pharmacy Law Architecture Textile curriculum",
    ],
    category: "Academics",
    badge: "20 Programs",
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
      "Interactive monthly Southeast University academic calendar with .ics export, official UMS/Library/Portal links, Tejgaon permanent campus info, and department contacts.",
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
  {
    slug: "codeshare",
    path: "/tools/codeshare",
    title: "SEU CodeShare — Instant No-Signup Lab Code Sharing",
    shortTitle: "CodeShare",
    description:
      "Share C, C++, Java, Python, SQL, or HTML/CSS lab code instantly with an auto-expiring short link—no sign-in required.",
    keywords: ["SEU codeshare", "lab code share", "Southeast University CSE lab code", "code snippet link"],
    category: "Documents",
    badge: "No Login",
  },
  {
    slug: "hackathons",
    path: "/tools/hackathons",
    title: "Bangladesh Hackathon & Programming Contest Tracker",
    shortTitle: "Hackathon Tracker BD",
    description:
      "Track upcoming and past Bangladesh university hackathons, ICPC, NCPC, AI/ML datathons, and tech fests relevant to SEU students.",
    keywords: ["Bangladesh hackathons", "SEU programming contests", "BD ICPC NCPC", "university tech fest Dhaka"],
    category: "Academics",
    badge: "BD Contests",
  },
  {
    slug: "campus-guide",
    path: "/tools/campus-guide",
    title: "SEU Campus Guide — Floor Finder, Clubs, Contacts, FAQ & Prayer Times",
    shortTitle: "SEU Campus Guide",
    description:
      "Find SEU Permanent Campus floors & labs, important university contacts, policy FAQs, student clubs, and live Dhaka/Tejgaon prayer times.",
    keywords: ["SEU campus guide", "SEU floor map", "SEU clubs", "SEU Tejgaon prayer times", "Southeast University FAQ"],
    category: "Campus & Community",
    badge: "All-in-One",
  },
];

const DEFAULT_OG_IMAGES = [
  {
    url: "/opengraph-image",
    width: 1200,
    height: 630,
    alt: "SEU Companion — All-in-One Student Hub for Southeast University",
  },
];

export function buildPageMetadata(opts: {
  title: string;
  description: string;
  path: string;
  keywords?: string[];
  absoluteTitle?: boolean;
}): Metadata {
  const canonicalUrl = opts.path === "/" ? SITE_URL : `${SITE_URL}${opts.path}`;
  const ogTitle = opts.absoluteTitle ? opts.title : `${opts.title} | SEU Companion`;
  return {
    title: opts.absoluteTitle ? { absolute: opts.title } : opts.title,
    description: opts.description,
    ...(opts.keywords ? { keywords: opts.keywords } : {}),
    alternates: { canonical: opts.path },
    openGraph: {
      title: ogTitle,
      description: opts.description,
      url: canonicalUrl,
      siteName: "SEU Companion",
      locale: "en_US",
      type: "website",
      images: DEFAULT_OG_IMAGES,
    },
    twitter: {
      card: "summary_large_image",
      title: ogTitle,
      description: opts.description,
      images: ["/opengraph-image"],
    },
  };
}

export function buildToolMetadata(slug: string): Metadata {
  const tool = PUBLIC_TOOLS.find((t) => t.slug === slug);
  if (!tool) {
    return { title: "SEU Student Tools" };
  }
  return buildPageMetadata({
    title: tool.title,
    description: tool.description,
    path: tool.path,
    keywords: tool.keywords,
  });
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
