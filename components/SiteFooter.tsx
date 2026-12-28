"use client";

import Link from "next/link";
import { GraduationCap, ArrowUpRight } from "lucide-react";
import { useSiteFeatures, useUiConfig } from "@/components/studio/StudioContext";
import type { FeatureFlagKey } from "@/lib/site-config-types";

interface FooterLinkItem {
  href: string;
  label: string;
  slug?: string;
  feature?: FeatureFlagKey;
}

const INSTANT_TOOL_LINKS: readonly FooterLinkItem[] = [
  { href: "/tools", label: "All Free Student Tools" },
  { href: "/tools/cgpa", label: "CGPA Calculator", slug: "cgpa" },
  { href: "/tools/attendance", label: "75% Attendance Tracker", slug: "attendance" },
  { href: "/tools/tuition", label: "Tuition & Waiver Calculator", slug: "tuition" },
  { href: "/tools/marks", label: "Marks & Final Target", slug: "marks" },
  { href: "/tools/cover-page", label: "Cover Page PDF Generator", slug: "cover-page" },
  { href: "/tools/codeshare", label: "CodeShare (Lab Links)", slug: "codeshare", feature: "codeShare" },
  { href: "/tools/course-catalog", label: "Course Catalog (1,200+)", slug: "course-catalog" },
  { href: "/tools/curriculum", label: "All-Dept Curricula (20)", slug: "curriculum" },
];

const CAMPUS_CLOUD_LINKS: readonly FooterLinkItem[] = [
  { href: "/tools/seu-hub?tab=campus", label: "Campus Rooms, Clubs & Prayer Times", slug: "seu-hub" },
  { href: "/tools/bus", label: "Bus Routes & Map", slug: "bus" },
  { href: "/dashboard/question-bank", label: "SEU Past Question Bank", feature: "questionBank" },
  { href: "/dashboard/to-let", label: "Campus To-Let & Roommates", feature: "toLet" },
  { href: "/dashboard/exams", label: "Exam Routine (AI OCR)" },
  { href: "/dashboard/resume", label: "ATS Resume Studio (Cloud)" },
  { href: "/tools/hackathons", label: "Bangladesh Hackathons", slug: "hackathons" },
  { href: "/tools/blood-donors", label: "Blood Donor Network", slug: "blood-donors", feature: "bloodDonors" },
  { href: "/tools/cp-leaderboard", label: "CP Leaderboard", slug: "cp-leaderboard", feature: "cpLeaderboard" },
  { href: "/dashboard/advising", label: "Advising Clash Solver" },
];

const SEU_HUB_CALENDAR_LINK: FooterLinkItem = {
  href: "/tools/seu-hub",
  label: "Academic Calendar & Contacts",
  slug: "seu-hub",
};

export function SiteFooter() {
  const ui = useUiConfig();
  const features = useSiteFeatures();
  const hiddenSlugs = new Set(ui.modules.toolsHub.hiddenToolSlugs);

  const isVisible = (link: FooterLinkItem) => {
    if (link.feature && features[link.feature] === false) return false;
    const baseHref = link.href.split("?")[0];
    if (ui.pageOverrides[baseHref]?.isHiddenInNav) return false;
    if (link.slug && hiddenSlugs.has(link.slug)) return false;
    return true;
  };

  const instantLinks = INSTANT_TOOL_LINKS.filter(isVisible);
  const campusLinks = CAMPUS_CLOUD_LINKS.filter(isVisible);
  const brandFullName = `${ui.brand.siteNamePrefix} ${ui.brand.siteNameAccent}`;

  return (
    <footer className="no-print border-t border-border/80 bg-bg-sidebar/60 mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] sm:pb-14">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-10">
          {/* Brand */}
          <div className="space-y-3.5">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-primary-light to-accent flex items-center justify-center shadow-xs flex-shrink-0">
                <GraduationCap className="w-4.5 h-4.5 text-white" />
              </div>
              <span className="font-bold text-base tracking-tight text-text-primary">
                {ui.brand.siteNamePrefix}{" "}
                <span className="gradient-text">{ui.brand.siteNameAccent}</span>
              </span>
            </Link>
            {ui.brand.badgeText && (
              <div>
                <span className="studio-pill text-[11px]">{ui.brand.badgeText}</span>
              </div>
            )}
            <p className="text-xs text-text-secondary leading-relaxed max-w-xs">
              {ui.brand.footerNote ||
                "Independent student-built academic workspace for Southeast University (Permanent Campus, Tejgaon, Dhaka)."}
            </p>
            {ui.brand.tagline && (
              <p className="text-[11px] text-text-muted leading-snug max-w-xs">
                {ui.brand.tagline}
              </p>
            )}
          </div>

          {/* Instant Tools */}
          <div className="space-y-3">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
              Instant Tools
            </h3>
            <ul className="space-y-0.5 sm:space-y-2 text-xs text-text-secondary">
              {instantLinks.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="inline-flex items-center gap-1 py-2 sm:py-0.5 hover:text-accent transition-colors duration-150"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Campus & Cloud */}
          <div className="space-y-3">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
              Campus &amp; Cloud
            </h3>
            <ul className="space-y-0.5 sm:space-y-2 text-xs text-text-secondary">
              {campusLinks.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="inline-flex items-center gap-1 py-2 sm:py-0.5 hover:text-accent transition-colors duration-150"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Legal & Official Links */}
          <div className="space-y-3">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
              About &amp; Official
            </h3>
            <ul className="space-y-0.5 sm:space-y-2 text-xs text-text-secondary">
              <li>
                <Link
                  href="/about"
                  className="inline-flex items-center py-2 sm:py-0.5 hover:text-accent transition-colors duration-150"
                >
                  About {brandFullName}
                </Link>
              </li>
              {isVisible(SEU_HUB_CALENDAR_LINK) && (
                <li>
                  <Link
                    href={SEU_HUB_CALENDAR_LINK.href}
                    className="inline-flex items-center py-2 sm:py-0.5 hover:text-accent transition-colors duration-150"
                  >
                    Academic Calendar &amp; Contacts
                  </Link>
                </li>
              )}
              <li>
                <Link
                  href="/privacy"
                  className="inline-flex items-center py-2 sm:py-0.5 hover:text-accent transition-colors duration-150"
                >
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link
                  href="/terms"
                  className="inline-flex items-center py-2 sm:py-0.5 hover:text-accent transition-colors duration-150"
                >
                  Terms of Use
                </Link>
              </li>
              <li>
                <a
                  href="https://ums.seu.edu.bd/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 py-2 sm:py-0.5 hover:text-accent transition-colors duration-150"
                >
                  SEU UMS Portal <ArrowUpRight className="w-3 h-3" />
                </a>
              </li>
              <li>
                <a
                  href="https://www.seu.edu.bd/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 py-2 sm:py-0.5 hover:text-accent transition-colors duration-150"
                >
                  Southeast University <ArrowUpRight className="w-3 h-3" />
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-border/80 flex flex-col sm:flex-row items-center justify-between text-center sm:text-left gap-3 sm:gap-4 sm:pr-16 text-[11px] text-text-muted">
          <p className="tabular-nums">
            ©{" "}
            <span suppressHydrationWarning className="font-mono">
              {new Date().getUTCFullYear()}
            </span>{" "}
            {brandFullName}. Unofficial student-built companion for Southeast University (SEU),
            Dhaka.
          </p>
          {ui.theme.showQuickJump && (
            <p className="inline-flex items-center gap-1.5">
              <span>Press</span>
              <kbd className="px-1.5 py-0.5 rounded-md bg-bg-card border border-border/80 font-mono text-[10px] text-text-secondary">
                Ctrl+K
              </kbd>
              <span>/</span>
              <kbd className="px-1.5 py-0.5 rounded-md bg-bg-card border border-border/80 font-mono text-[10px] text-text-secondary">
                ⌘K
              </kbd>
              <span>to jump anywhere.</span>
            </p>
          )}
        </div>
      </div>
    </footer>
  );
}
