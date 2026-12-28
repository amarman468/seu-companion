import type { Metadata } from "next";
import { FileText } from "lucide-react";
import { PublicNavbar } from "@/components/PublicNavbar";
import { SiteFooter } from "@/components/SiteFooter";
import { PUBLIC_TOOLS, buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Terms of Use",
  description: "Terms of use and academic accuracy disclaimer for SEU Companion.",
  path: "/terms",
});

export default function TermsPage() {
  return (
    <div className="relative isolate min-h-dvh flex flex-col bg-bg-dark text-text-primary">
      <div
        aria-hidden="true"
        className="no-print pointer-events-none fixed inset-x-0 top-0 h-72 -z-10 bg-[radial-gradient(ellipse_at_top,color-mix(in_srgb,var(--brand-accent)_6%,transparent),transparent_70%)]"
      />
      <PublicNavbar />
      <main
        id="main-content"
        className="flex-1 pt-[calc(5.25rem+env(safe-area-inset-top,0px))] sm:pt-[calc(6rem+env(safe-area-inset-top,0px))] pb-16 sm:pb-20 px-4 sm:px-6 lg:px-8 max-w-3xl mx-auto w-full space-y-6"
      >
        {/* Studio Header Surface */}
        <header className="studio-surface overflow-hidden">
          <div className="p-5 sm:p-6 flex items-start sm:items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-400 to-violet-500 text-slate-950 flex items-center justify-center flex-shrink-0 shadow-sm">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-text-primary leading-tight">
                  Terms of Use
                </h1>
                <span className="studio-pill font-mono tabular-nums">
                  Effective: Dec 2026
                </span>
              </div>
              <p className="text-xs sm:text-sm text-text-muted leading-snug">
                Effective Date: December 2026 · SEU Companion
              </p>
            </div>
          </div>
        </header>

        {/* Terms Sections */}
        <div className="studio-card overflow-hidden divide-y divide-border/70 text-sm text-text-secondary leading-relaxed">
          <section className="p-5 sm:p-6 space-y-2">
            <h2 className="text-base font-bold text-text-primary flex items-baseline gap-2">
              <span className="font-mono tabular-nums text-accent text-sm">1.</span>
              <span>Unofficial Student Companion, SEU Workspace Eligibility &amp; Student Pass</span>
            </h2>
            <p>
              SEU Companion is an independent platform created for Southeast University (SEU)
              students. All {PUBLIC_TOOLS.length} public utilities under{" "}
              <code className="px-1.5 py-0.5 rounded-md bg-bg-input border border-border/80 font-mono text-xs text-text-primary">
                /tools
              </code>{" "}
              are free without login. Student cloud accounts require signing in with an official
              Southeast University Google Workspace account (
              <code className="px-1.5 py-0.5 rounded-md bg-bg-input border border-border/80 font-mono text-xs text-text-primary">
                id@seu.edu.bd
              </code>
              ). When our complimentary first-semester pass promotion is active, eligible first-time
              verified SEU student accounts receive a complimentary 1st-semester Student Pass upon
              initial sign-in (one complimentary semester per student account, subject to Campus
              Admin availability). Subsequent renewals or Lifetime passes are optional via manual
              bKash/Nagad verification or Access Code, unlocking cloud sync, AI Study Studio, UMS
              OCR, Past Question Bank, UniChat, Campus Mart, Campus To-Let, and Live Bus GPS.
              Calculations (CGPA, tuition estimates, attendance eligibility, and marks targets) are
              provided for planning convenience; official records on SEU UMS always take precedence.
              Pass fees are non-refundable once activated except for verified duplicate payments.
            </p>
          </section>

          <section className="p-5 sm:p-6 space-y-2">
            <h2 className="text-base font-bold text-text-primary flex items-baseline gap-2">
              <span className="font-mono tabular-nums text-accent text-sm">2.</span>
              <span>Respectful Community Conduct, Campus Mart &amp; Campus To-Let</span>
            </h2>
            <p>
              Users posting on the Community Forum, UniChat, Past Question Bank, CodeShare, Campus
              Mart, Campus To-Let, Faculty Reviews, Study Resources, Blood Donor Directory, or Bus
              Sightings agree to share honest, respectful, and lawful content (never copyrighted
              textbooks or exam leaks of active exams). Campus Mart is a peer-to-peer student
              bulletin board—SEU Companion does not broker payments or guarantee items; always
              inspect items in person at campus before paying. Likewise, Campus To-Let is strictly a
              peer-to-peer housing and roommate notice board: SEU Companion does not own, inspect,
              verify, broker, or guarantee any seat, room, sublet, flat, landlord, or roommate, nor
              does it process rent or security deposits. Always visit accommodations in person,
              verify landlord and roommate identities (NID and written rental terms), and never send
              advance payments before inspecting the space. Spam, harassment, scams, broker
              impersonation, defamatory reviews, or fake emergency listings may result in content
              removal or account suspension.
            </p>
          </section>

          <section className="p-5 sm:p-6 space-y-2">
            <h2 className="text-base font-bold text-text-primary flex items-baseline gap-2">
              <span className="font-mono tabular-nums text-accent text-sm">3.</span>
              <span>Medical &amp; Emergency Disclaimer</span>
            </h2>
            <p>
              The Blood Donor Directory connects voluntary student donors. Always verify blood
              typing, cross-matching, and donor health screening at a licensed hospital or blood
              bank before any transfusion.
            </p>
          </section>

          <section className="p-5 sm:p-6 space-y-2">
            <h2 className="text-base font-bold text-text-primary flex items-baseline gap-2">
              <span className="font-mono tabular-nums text-accent text-sm">4.</span>
              <span>Service Availability</span>
            </h2>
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
