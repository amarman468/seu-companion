import type { Metadata } from "next";
import { SITE_URL } from "@/lib/constants";

export const metadata: Metadata = {
  title: "Get SEU Student Pass",
  description:
    "Create your SEU Companion account and activate your Student Pass to unlock cloud-synced routines, UMS screenshot OCR, Exam Routine parser, ATS Resume Studio, AI Smart Quizzes, and campus forum.",
  alternates: { canonical: "/register" },
  openGraph: {
    title: "Get SEU Student Pass | SEU Companion",
    description: "13 free public SEU tools + paid Student Dashboard Pass with Question Bank, UniChat, AI Study Studio & UMS OCR.",
    url: `${SITE_URL}/register`,
    siteName: "SEU Companion",
    type: "website",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "SEU Companion" }],
  },
};

export default function RegisterLayout({ children }: { children: React.ReactNode }) {
  return children;
}
