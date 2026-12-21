import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Get SEU Student Pass",
  description:
    "13 free public SEU tools + paid Student Dashboard Pass with Past Question Bank, UniChat, Campus Mart, AI Study Studio, UMS OCR, Exam Routine parser, and ATS Resume Studio.",
  path: "/register",
});

export default function RegisterLayout({ children }: { children: React.ReactNode }) {
  return children;
}
