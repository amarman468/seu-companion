import type { Metadata } from "next";
import { SITE_URL } from "@/lib/constants";

export const metadata: Metadata = {
  title: "Sign In",
  description:
    "Sign in to SEU Companion to access your cloud-synced Class Routine, Advising Clash Solver, Exam Routine AI OCR, ATS Resume Studio, CGPA Tracker, and AI Study Studio.",
  alternates: { canonical: "/login" },
  openGraph: {
    title: "Sign In | SEU Companion",
    description: "Sign in to your Southeast University Companion Student Dashboard workspace.",
    url: `${SITE_URL}/login`,
    siteName: "SEU Companion",
    type: "website",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "SEU Companion" }],
  },
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
