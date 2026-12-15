import type { Metadata } from "next";
import Link from "next/link";
import { GraduationCap, ShieldCheck, Sparkles, Heart, ArrowRight } from "lucide-react";
import { PublicNavbar } from "@/components/PublicNavbar";
import { SiteFooter } from "@/components/SiteFooter";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "About SEU Companion",
  description:
    "Learn about SEU Companion — the student-built academic & campus platform for Southeast University (SEU), Dhaka, with 11 free public tools and a Cloud Student Pass.",
  path: "/about",
});

export default function AboutPage() {
  return (
    <div className="min-h-dvh flex flex-col bg-bg-dark text-text-primary">
      <PublicNavbar />
      <main className="flex-1 pt-[calc(5.5rem+env(safe-area-inset-top,0px))] sm:pt-[calc(6rem+env(safe-area-inset-top,0px))] pb-16 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto w-full space-y-8">
        <div className="space-y-3">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-2xl sm:rounded-full bg-accent/15 text-accent text-xs font-semibold">
            <GraduationCap className="w-3.5 h-3.5 flex-shrink-0" /> Built by SEU Students, for SEU Students
          </span>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight">
            About <span className="gradient-text">SEU Companion</span>
          </h1>
          <p className="text-sm sm:text-base text-text-secondary leading-relaxed">
            SEU Companion is an independent, student-built web platform created to simplify daily
            academic life at Southeast University (Permanent Campus, Tejgaon, Dhaka). All 11 core
            calculators, cover page PDFs, bus maps, and academic references are 100% free without
            sign-in—supported by our affordable SEU Student Dashboard Pass.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              icon: Sparkles,
              title: "11 Free Public Tools",
              desc: "CGPA, 75% attendance, tuition estimator, marks target, cover page PDFs, bus map, all-department curricula & more—always free with zero login.",
            },
            {
              icon: ShieldCheck,
              title: "Privacy-First",
              desc: "Public calculators run locally with zero login; blood donor phone numbers are protected behind server-verified human checks.",
            },
            {
              icon: Heart,
              title: "SEU Student Pass",
              desc: "Activate a Student Pass via bKash, Nagad, or Access Code to unlock cloud sync, 10-screenshot UMS OCR, AI Study Studio, live bus GPS & ATS resumes.",
            },
          ].map((item) => (
            <div key={item.title} className="glass-card p-5 space-y-2.5">
              <item.icon className="w-5 h-5 text-accent" />
              <h2 className="text-sm font-bold text-text-primary">{item.title}</h2>
              <p className="text-xs text-text-secondary leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>

        <div className="glass-card p-4 sm:p-6 space-y-3 text-sm text-text-secondary leading-relaxed">
          <h2 className="text-base font-bold text-text-primary">Disclaimer &amp; Official Notice</h2>
          <p>
            SEU Companion is an unofficial student project and is not formally affiliated with the
            Southeast University administration. Always cross-verify official exam dates, billing
            ledgers, and advising rules on{" "}
            <a
              href="https://ums.seu.edu.bd/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent underline"
            >
              ums.seu.edu.bd
            </a>{" "}
            and{" "}
            <a
              href="https://www.seu.edu.bd/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent underline"
            >
              seu.edu.bd
            </a>
            .
          </p>
          <div className="pt-2 flex flex-wrap gap-3">
            <Link
              href="/tools"
              className="inline-flex items-center gap-1.5 min-h-10 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold"
            >
              Explore All 11 Tools <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <Link
              href="/privacy"
              className="inline-flex items-center min-h-10 px-4 py-2.5 rounded-xl border border-border text-xs font-semibold text-text-primary hover:border-accent"
            >
              Read Privacy Policy
            </Link>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
