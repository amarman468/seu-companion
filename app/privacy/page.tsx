import type { Metadata } from "next";
import { PublicNavbar } from "@/components/PublicNavbar";
import { SiteFooter } from "@/components/SiteFooter";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Privacy Policy",
  description:
    "How SEU Companion protects student data, local-first calculators, cloud dashboard studios, and voluntary community profiles.",
  path: "/privacy",
});

export default function PrivacyPage() {
  return (
    <div className="min-h-dvh flex flex-col bg-bg-dark text-text-primary">
      <PublicNavbar />
      <main id="main-content" className="flex-1 pt-[calc(5.5rem+env(safe-area-inset-top,0px))] sm:pt-[calc(6rem+env(safe-area-inset-top,0px))] pb-16 px-4 sm:px-6 lg:px-8 max-w-3xl mx-auto w-full space-y-6">
        <div className="space-y-2">
          <h1 className="text-3xl font-extrabold">Privacy Policy</h1>
          <p className="text-xs text-text-muted">Effective Date: December 2026 · SEU Companion</p>
        </div>

        <div className="glass-card p-4 sm:p-6 space-y-5 text-sm text-text-secondary leading-relaxed">
          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-text-primary">1. Local-First Public Tools</h2>
            <p>
              Our unsigned public calculators and document tools (CGPA, Attendance, Tuition, Marks
              Tracker, Cover Page Generator, and All-Department Curriculum checklist) store your
              personal inputs locally in your browser&apos;s{" "}
              <code className="font-mono text-xs">localStorage</code>. We do not collect or transmit
              your cover page or calculator entries to our servers. When you optionally mark which
              SEU faculty member taught a course on the Curriculum Tracker, we record only the
              anonymous aggregate course-faculty count (never your completed course list) and apply
              short-lived IP-based rate limiting to prevent abuse. If you create a CodeShare link on{" "}
              <code className="font-mono text-xs">/tools/codeshare</code>, your snippet, language,
              and optional display name are stored temporarily on our servers and automatically
              deleted once the selected expiration window (24h, 7d, or 30d) passes.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-text-primary">2. Optional Cloud Accounts &amp; Studios</h2>
            <p>
              When you create an account and activate a Student Pass, we store your name, email,
              hashed password (bcrypt), optional SEU student ID/department/batch, payment
              verification metadata (sender number and TrxID), and the content you explicitly save
              in your Cloud Dashboard—including your Class Routine, Cloud Exam Routine, Cloud ATS
              Resume, CGPA transcript records, quiz attempts, assignments, Past Question Bank
              uploads (images/PDFs), UniChat messages, Campus Mart listings and seller contact
              details, faculty reviews, and forum posts. Passwords are never stored in plaintext,
              and you can delete your own uploads, chat messages, marketplace listings, saved
              resumes, and exam records directly from their studios at any time.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-text-primary">3. Blood Donor Phone Protection</h2>
            <p>
              Voluntary blood donor phone numbers are never embedded in public HTML responses.
              Numbers remain masked server-side, cannot be revealed while a donor marks themselves
              unavailable, and are only disclosed after passing a rate-limited, server-signed human
              verification check. Donors may update availability or opt out and permanently delete
              their donor profile at any time.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-text-primary">4. AI Study Assistant, Resume Polish &amp; OCR Uploads</h2>
            <p>
              Prompts, resume text submitted to the AI Resume Polisher, and optional PDF/image
              screenshots uploaded to the AI Study Studio or UMS/Exam OCR extractors are transmitted
              to our configured AI provider strictly to generate your response and are not
              permanently stored as raw image or document files on disk.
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
