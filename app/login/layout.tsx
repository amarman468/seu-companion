import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Sign In",
  description:
    "Sign in to SEU Companion to access your cloud-synced Class Routine, Past Question Bank, UniChat, Campus Mart, Advising Clash Solver, Exam Routine AI OCR, ATS Resume Studio, CGPA Tracker, and AI Study Studio.",
  path: "/login",
});

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
