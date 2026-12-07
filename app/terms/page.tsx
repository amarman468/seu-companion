import type { Metadata } from "next";
import { PublicNavbar } from "@/components/PublicNavbar";
import { SiteFooter } from "@/components/SiteFooter";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Terms of Use",
  description: "Terms of use and academic accuracy disclaimer for SEU Companion.",
  path: "/terms",
});

export default function TermsPage() {
  return (
    <div className="min-h-dvh flex flex-col bg-bg-dark text-text-primary">
      <PublicNavbar />
      <main className="flex-1 pt-[calc(5.5rem+env(safe-area-inset-top,0px))] sm:pt-[calc(6rem+env(safe-area-inset-top,0px))] pb-16 px-4 sm:px-6 lg:px-8 max-w-3xl mx-auto w-full space-y-6">
        <div className="space-y-2">
          <h1 className="text-3xl font-extrabold">Terms of Use</h1>
          <p className="text-xs text-text-muted">Effective Date: December 2026 · SEU Companion</p>
        </div>

        <div className="glass-card p-4 sm:p-6 space-y-5 text-sm text-text-secondary leading-relaxed">
          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-text-primary">1. Unofficial Student Companion</h2>
            <p>
              SEU Companion is an independent, free utility created for Southeast University (SEU)
              students. Calculations (CGPA, tuition estimates, attendance eligibility, and marks
              targets) are provided for planning convenience. Official records on SEU UMS always take
              precedence.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-text-primary">2. Respectful Community Conduct</h2>
            <p>
              Users posting on the Community Forum, Faculty Reviews, Study Resources, Blood Donor
              Directory, or Bus Sightings agree to share honest, respectful, and lawful content.
              Spam, harassment, defamatory reviews, or fake emergency listings may result in content
              removal or account suspension.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-text-primary">3. Medical &amp; Emergency Disclaimer</h2>
            <p>
              The Blood Donor Directory connects voluntary student donors. Always verify blood
              typing, cross-matching, and donor health screening at a licensed hospital or blood
              bank before any transfusion.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-text-primary">4. Service Availability</h2>
            <p>
              Third-party integrations such as Codeforces ratings, OpenStreetMap tiles, and AI
              responses are provided on a best-effort basis and may occasionally experience rate
              limits or downtime outside our control.
            </p>
          </section>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
