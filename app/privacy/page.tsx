import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";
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
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 text-slate-950 flex items-center justify-center flex-shrink-0 shadow-sm">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-text-primary leading-tight">
                  Privacy Policy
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

        {/* Policy Sections */}
        <div className="studio-card overflow-hidden divide-y divide-border/70 text-sm text-text-secondary leading-relaxed">
          <section className="p-5 sm:p-6 space-y-2">
            <h2 className="text-base font-bold text-text-primary flex items-baseline gap-2">
              <span className="font-mono tabular-nums text-accent text-sm">1.</span>
              <span>Local-First Public Tools</span>
            </h2>
            <p>
              Our unsigned public calculators and document tools (CGPA, Attendance, Tuition, Marks
              Tracker, Cover Page Generator, and All-Department Curriculum checklist) store your
              personal inputs locally in your browser&apos;s{" "}
              <code className="px-1.5 py-0.5 rounded-md bg-bg-input border border-border/80 font-mono text-xs text-text-primary">
                localStorage
              </code>
              . We do not collect or transmit your cover page or calculator entries to our servers.
              When you optionally mark which SEU faculty member taught a course on the Curriculum
              Tracker, we record only the anonymous aggregate course-faculty count (never your
              completed course list) and apply short-lived IP-based rate limiting to prevent abuse.
              If you create a CodeShare link on{" "}
              <code className="px-1.5 py-0.5 rounded-md bg-bg-input border border-border/80 font-mono text-xs text-text-primary">
                /tools/codeshare
              </code>
              , your snippet, language, and optional display name are stored temporarily on our
              servers and automatically deleted once the selected expiration window (24h, 7d, or
              30d) passes.
            </p>
          </section>

          <section className="p-5 sm:p-6 space-y-2">
            <h2 className="text-base font-bold text-text-primary flex items-baseline gap-2">
              <span className="font-mono tabular-nums text-accent text-sm">2.</span>
              <span>Cloud Accounts, Authentication &amp; Private Storage</span>
            </h2>
            <p>
              Student cloud accounts authenticate exclusively through official Southeast University
              Google Workspace OAuth (
              <code className="px-1.5 py-0.5 rounded-md bg-bg-input border border-border/80 font-mono text-xs text-text-primary">
                id@seu.edu.bd
              </code>
              ); we do not collect or store passwords for student accounts. Salted bcrypt password
              hashes (never plaintext) are stored solely for Campus Admin and Bus Driver portal
              accounts. When you use a Student Pass, we store your name, SEU email, optional SEU
              student ID/department/batch, payment verification metadata (sender number and TrxID),
              and the content you explicitly save in your Cloud Dashboard—including your Class
              Routine, Cloud Exam Routine, Cloud ATS Resume, CGPA transcript records, optional
              UMS-synced Tuition Ledger summary, quiz attempts, assignments, Past Question Bank
              uploads (images/PDFs), UniChat messages, Campus Mart listings and seller contact
              details, Campus To-Let housing/roommate listings, contact details, and room photos,
              faculty reviews, and forum posts. If you use our optional{" "}
              <strong className="text-text-primary">Zero-Password UMS 1-Click Sync</strong>{" "}
              (Companion Browser Extension or Web Import Hub), SEU Companion never asks for,
              receives, or stores your UMS password or UMS session cookies—syncing runs via a
              short-lived (10-minute), single-use SHA-256 hashed bearer token paired to your
              verified{" "}
              <code className="px-1.5 py-0.5 rounded-md bg-bg-input border border-border/80 font-mono text-xs text-text-primary">
                id@seu.edu.bd
              </code>{" "}
              student ID, and you can delete your synced Tuition Ledger snapshot in one click at any
              time from{" "}
              <code className="px-1.5 py-0.5 rounded-md bg-bg-input border border-border/80 font-mono text-xs text-text-primary">
                /dashboard/ums-sync
              </code>
              . Uploaded Past Question Bank files and Campus To-Let room photos are stored in
              private Vercel Blob storage and delivered exclusively through authenticated,
              Student-Pass-gated server proxy routes rather than public buckets. You can delete your
              own uploads, chat messages, marketplace listings, Campus To-Let listings and photos,
              saved resumes, and exam records directly from their studios at any time.
            </p>
          </section>

          <section className="p-5 sm:p-6 space-y-2">
            <h2 className="text-base font-bold text-text-primary flex items-baseline gap-2">
              <span className="font-mono tabular-nums text-accent text-sm">3.</span>
              <span>Blood Donor Phone Protection &amp; Community Opt-Out</span>
            </h2>
            <p>
              Voluntary blood donor phone numbers are never embedded in public HTML responses.
              Numbers remain masked server-side, cannot be revealed while a donor marks themselves
              unavailable or is within the 90-day recovery window, and are only disclosed after
              passing a rate-limited, server-signed human verification check. Voluntary Blood Donors
              and Codeforces CP Leaderboard participants retain an unconditional right to mark
              themselves unavailable or permanently delete/unlink their listing at any time—even
              after a Student Pass expires or when a directory is temporarily set to read-only.
            </p>
          </section>

          <section className="p-5 sm:p-6 space-y-2">
            <h2 className="text-base font-bold text-text-primary flex items-baseline gap-2">
              <span className="font-mono tabular-nums text-accent text-sm">4.</span>
              <span>AI Study Assistant, Live Personal Context, Resume Polish &amp; OCR Uploads</span>
            </h2>
            <p>
              AI requests are processed through Google Gemini as our primary provider, with
              automatic fallback to configured NVIDIA NIM, OpenRouter, or OpenAI endpoints when
              needed for reliability. In the authenticated Student Pass AI Study Studio chat, our
              server may share concise, read-only snapshots of your own SEU Companion context (such
              as your saved class routine, upcoming exams, CGPA summary, and pending assignments)
              alongside live public SEU campus data strictly so the assistant can answer your
              planning and study questions; guest AI chats never receive personal account data.
              Prompts, resume text submitted to the AI Resume Polisher, and optional PDF/image
              screenshots uploaded to the AI Study Studio or UMS/Exam OCR extractors are transmitted
              strictly to generate your response and are not permanently stored as raw image or
              document files on disk.
            </p>
          </section>

          <section className="p-5 sm:p-6 space-y-2">
            <h2 className="text-base font-bold text-text-primary flex items-baseline gap-2">
              <span className="font-mono tabular-nums text-accent text-sm">5.</span>
              <span>Data Removal &amp; Unconditional Opt-Out</span>
            </h2>
            <p>
              You can clear local tool data anytime using each tool&apos;s Reset button or your
              browser settings, delete your saved dashboard records, Question Bank papers, Campus
              Mart posts, and Campus To-Let listings/photos directly from their studios, and
              unconditionally opt out of or remove your Blood Donor profile or CP Leaderboard handle
              from their respective pages at any time—whether or not your Student Pass is active.
            </p>
          </section>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
