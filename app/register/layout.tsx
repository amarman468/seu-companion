import type { Metadata } from "next";
import { SITE_URL } from "@/lib/constants";

export const metadata: Metadata = {
  title: "Create Free Account",
  description:
    "Create your free SEU Companion account to unlock cloud-synced routines, UMS screenshot OCR, Exam Routine parser, ATS Resume Studio, AI Smart Quizzes, and campus forum.",
  alternates: { canonical: "/register" },
  openGraph: {
    title: "Create Free Account | SEU Companion",
    description: "Join Southeast University's 100% free student academic and campus hub.",
    url: `${SITE_URL}/register`,
    siteName: "SEU Companion",
    type: "website",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "SEU Companion" }],
  },
};

export default function RegisterLayout({ children }: { children: React.ReactNode }) {
  return children;
}
