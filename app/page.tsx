import type { Metadata } from "next";
import { PublicNavbar } from "@/components/PublicNavbar";
import { SiteFooter } from "@/components/SiteFooter";
import { PUBLIC_TOOLS, buildPageMetadata } from "@/lib/seo";
import { getLiveMembershipConfig } from "@/lib/site-config";
import { LandingClient } from "./_components/LandingClient";

export const metadata: Metadata = buildPageMetadata({
  title: "SEU Companion — All-in-One Student Hub for Southeast University",
  description: `${PUBLIC_TOOLS.length} free zero-login student tools + SEU Student Pass for Past Question Bank, UniChat, Campus Mart, Campus To-Let, Advising Clash Solver, Exam Routine AI OCR, ATS Resume Studio, AI Study Studio, Live Bus GPS & Live SEU Faculty Reviews.`,
  path: "/",
  absoluteTitle: true,
});

export default async function LandingPage() {
  const membershipConfig = await getLiveMembershipConfig();
  return (
    <div className="relative min-h-svh flex flex-col overflow-x-clip bg-bg-dark text-text-primary">
      <PublicNavbar />
      <LandingClient freeFirstSemesterEnabled={membershipConfig.freeFirstSemesterEnabled} />
      <SiteFooter />
    </div>
  );
}
