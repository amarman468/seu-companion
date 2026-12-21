import Link from "next/link";
import { GraduationCap, ArrowUpRight } from "lucide-react";

export function SiteFooter() {
  return (
    <footer className="no-print border-t border-border bg-bg-sidebar/60 mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] sm:pb-16">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          {/* Brand */}
          <div className="space-y-3">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-primary-light to-accent flex items-center justify-center shadow-sm">
                <GraduationCap className="w-4.5 h-4.5 text-white" />
              </div>
              <span className="font-bold text-base tracking-tight text-text-primary">
                SEU <span className="gradient-text">Companion</span>
              </span>
            </Link>
            <p className="text-xs text-text-secondary leading-relaxed max-w-xs">
              Student-built academic and campus hub for Southeast University (SEU), Permanent
              Campus, Tejgaon, Dhaka. 13 public tools free without login, plus the Cloud Student
              Pass.
            </p>
            <p className="text-xs text-text-muted">
              Independent project for Southeast University students
            </p>
          </div>

          {/* Instant Tools */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-text-primary">
              Instant Tools
            </h3>
            <ul className="space-y-0.5 sm:space-y-2 text-xs text-text-secondary">
              {[
                { href: "/tools", label: "All 13 Free Student Tools" },
                { href: "/tools/cgpa", label: "CGPA Calculator" },
                { href: "/tools/attendance", label: "75% Attendance Tracker" },
                { href: "/tools/tuition", label: "Tuition & Waiver Calculator" },
                { href: "/tools/marks", label: "Marks & Final Target" },
                { href: "/tools/cover-page", label: "Cover Page PDF Generator" },
                { href: "/tools/codeshare", label: "CodeShare (Lab Links)" },
                { href: "/tools/course-catalog", label: "Course Catalog (1,200+)" },
                { href: "/tools/curriculum", label: "All-Dept Curricula (20)" },
              ].map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="inline-flex items-center gap-1 py-2 sm:py-0.5 hover:text-accent transition-colors"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Campus & Cloud */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-text-primary">
              Campus &amp; Cloud
            </h3>
            <ul className="space-y-0.5 sm:space-y-2 text-xs text-text-secondary">
              {[
                { href: "/tools/seu-hub?tab=campus", label: "Campus Rooms, Clubs & Prayer Times" },
                { href: "/tools/bus", label: "Bus Routes & Map" },
                { href: "/dashboard/question-bank", label: "SEU Past Question Bank" },
                { href: "/dashboard/exams", label: "Exam Routine (AI OCR)" },
                { href: "/dashboard/resume", label: "ATS Resume Studio (Cloud)" },
                { href: "/tools/hackathons", label: "Bangladesh Hackathons" },
                { href: "/tools/blood-donors", label: "Blood Donor Network" },
                { href: "/tools/cp-leaderboard", label: "CP Leaderboard" },
                { href: "/dashboard/advising", label: "Advising Clash Solver" },
              ].map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="inline-flex items-center gap-1 py-2 sm:py-0.5 hover:text-accent transition-colors"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Legal & Official Links */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-text-primary">
              About &amp; Official
            </h3>
            <ul className="space-y-0.5 sm:space-y-2 text-xs text-text-secondary">
              <li>
                <Link href="/about" className="inline-flex items-center py-2 sm:py-0.5 hover:text-accent transition-colors">
                  About SEU Companion
                </Link>
              </li>
              <li>
                <Link href="/tools/seu-hub" className="inline-flex items-center py-2 sm:py-0.5 hover:text-accent transition-colors">
                  Academic Calendar &amp; Contacts
                </Link>
              </li>
              <li>
                <Link href="/privacy" className="inline-flex items-center py-2 sm:py-0.5 hover:text-accent transition-colors">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link href="/terms" className="inline-flex items-center py-2 sm:py-0.5 hover:text-accent transition-colors">
                  Terms of Use
                </Link>
              </li>
              <li>
                <a
                  href="https://ums.seu.edu.bd/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 py-2 sm:py-0.5 hover:text-accent transition-colors"
                >
                  SEU UMS Portal <ArrowUpRight className="w-3 h-3" />
                </a>
              </li>
              <li>
                <a
                  href="https://www.seu.edu.bd/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 py-2 sm:py-0.5 hover:text-accent transition-colors"
                >
                  Southeast University <ArrowUpRight className="w-3 h-3" />
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-border flex flex-col sm:flex-row items-center justify-between text-center sm:text-left gap-3 sm:gap-4 sm:pr-16 text-[11px] text-text-muted">
          <p suppressHydrationWarning>
            © {new Date().getUTCFullYear()} SEU Companion. Unofficial student-built companion for
            Southeast University (SEU), Dhaka.
          </p>
          <p>Press Ctrl+K / ⌘K anytime to jump to any tool.</p>
        </div>
      </div>
    </footer>
  );
}
