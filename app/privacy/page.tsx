import type { Metadata } from "next";
import { PublicNavbar } from "@/components/PublicNavbar";
import { SiteFooter } from "@/components/SiteFooter";
import { SITE_URL } from "@/lib/constants";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How SEU Companion protects student data, local calculations, and voluntary community profiles.",
  alternates: { canonical: "/privacy" },
  openGraph: { url: `${SITE_URL}/privacy` },
};

export default function PrivacyPage() {
  return (
    <div className="min-h-dvh flex flex-col bg-bg-dark text-text-primary">
      <PublicNavbar />
      <main className="flex-1 pt-24 pb-16 px-4 sm:px-6 lg:px-8 max-w-3xl mx-auto w-full space-y-6">
        <div className="space-y-2">
          <h1 className="text-3xl font-extrabold">Privacy Policy</h1>
          <p className="text-xs text-text-muted">Effective Date: December 2026 · SEU Companion</p>
        </div>

        <div className="glass-card p-6 space-y-5 text-sm text-text-secondary leading-relaxed">
          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-text-primary">1. Local-First Public Tools</h2>
            <p>
              Our public calculators and document generators (CGPA, Attendance, Tuition, Marks
              Tracker, Cover Page Generator, ATS Resume Builder, Exam Routine, and CSE Curriculum
              checklist) store your inputs locally in your browser&apos;s{" "}
              <code className="font-mono text-xs">localStorage</code>. We do not collect or transmit
              your resume, cover page, or calculator entries to our servers.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-text-primary">2. Optional Cloud Accounts</h2>
            <p>
              When you choose to create a free account, we store your name, email, hashed password
              (bcrypt), optional SEU student ID/department/batch, and the schedules, grades, quiz
              attempts, or posts you explicitly save. Passwords are never stored in plaintext.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-text-primary">3. Blood Donor Phone Protection</h2>
            <p>
              Voluntary blood donor phone numbers are never embedded in public HTML responses.
              Numbers remain masked server-side and are only disclosed after passing a rate-limited,
              server-signed human verification check. Donors may update availability or opt out and
              permanently delete their donor profile at any time.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-text-primary">4. AI Study Assistant &amp; Uploads</h2>
            <p>
              Prompts and optional PDF/image attachments submitted to the AI Study Studio or OCR
              extractors are processed strictly to generate your response and are not permanently
              stored on disk.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-text-primary">5. Data Removal</h2>
            <p>
              You can clear local tool data anytime using each tool&apos;s Reset button or your
              browser settings, and opt out of Blood Donor or CP Leaderboard listings directly from
              their respective pages.
            </p>
          </section>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
