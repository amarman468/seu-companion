import type { Metadata } from "next";
import { PublicNavbar } from "@/components/PublicNavbar";
import { SiteFooter } from "@/components/SiteFooter";
import { buildPageMetadata } from "@/lib/seo";
import { LandingClient } from "./_components/LandingClient";
import { LANDING_FAQ_ITEMS } from "./_components/landing-data";

export const metadata: Metadata = buildPageMetadata({
  title: "SEU Companion — Free All-in-One Student Hub for Southeast University",
  description:
    "11 zero-login student tools + cloud-synced Advising Clash Solver, Exam Routine AI OCR, ATS Resume Studio, AI Study Studio, Live Bus GPS & 318 Faculty Reviews — 100% free forever.",
  path: "/",
  absoluteTitle: true,
});

const FAQ_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: LANDING_FAQ_ITEMS.map((item) => ({
    "@type": "Question",
    name: item.q,
    acceptedAnswer: {
      "@type": "Answer",
      text: item.a,
    },
  })),
};

export default function LandingPage() {
  return (
    <div className="relative min-h-dvh flex flex-col overflow-x-clip bg-bg-dark text-text-primary">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(FAQ_JSON_LD) }}
      />

      {/* Subtle ambient background */}
      <div className="fixed inset-0 -z-10 overflow-hidden pointer-events-none">
        <div className="absolute -top-[35%] -left-[15%] w-[560px] h-[560px] rounded-full bg-primary/12 blur-[128px]" />
        <div className="absolute -bottom-[20%] -right-[15%] w-[480px] h-[480px] rounded-full bg-accent/10 blur-[128px]" />
      </div>

      <PublicNavbar />
      <LandingClient />
      <SiteFooter />
    </div>
  );
}
