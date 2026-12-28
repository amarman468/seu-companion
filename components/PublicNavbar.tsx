"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { GraduationCap, Search, Menu, X, LayoutDashboard, Crown } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeProvider";
import { useSiteFeatures, useUiConfig } from "@/components/studio/StudioContext";
import type { FeatureFlagKey } from "@/lib/site-config-types";
import { openCommandPalette } from "@/lib/command-palette-trigger";
import { acquireBodyScrollLock } from "@/lib/scroll-lock";

interface PublicNavLink {
  href: string;
  label: string;
  slug?: string;
  feature?: FeatureFlagKey;
}

const TOP_LINKS: readonly PublicNavLink[] = [
  { href: "/tools", label: "All Tools" },
  { href: "/tools/bus", label: "Bus Map", slug: "bus" },
  { href: "/tools/course-catalog", label: "Catalog", slug: "course-catalog" },
  { href: "/tools/curriculum", label: "Curriculum", slug: "curriculum" },
  { href: "/tools/seu-hub", label: "SEU Hub", slug: "seu-hub" },
  { href: "/tools/cp-leaderboard", label: "CP Rank", slug: "cp-leaderboard", feature: "cpLeaderboard" },
  { href: "/tools/blood-donors", label: "Blood Bank", slug: "blood-donors", feature: "bloodDonors" },
];

const MOBILE_DAILY_TOOLS: readonly PublicNavLink[] = [
  { href: "/tools/cgpa", label: "CGPA Calculator", slug: "cgpa" },
  { href: "/tools/attendance", label: "75% Attendance", slug: "attendance" },
  { href: "/tools/tuition", label: "Tuition & Waiver", slug: "tuition" },
  { href: "/tools/marks", label: "Marks Tracker", slug: "marks" },
  { href: "/tools/cover-page", label: "Cover Page PDF", slug: "cover-page" },
  { href: "/tools/codeshare", label: "CodeShare", slug: "codeshare", feature: "codeShare" },
  { href: "/tools/hackathons", label: "Hackathons BD", slug: "hackathons" },
];

export function PublicNavbar() {
  const pathname = usePathname();
  const { data: session, status } = useSession();
  const ui = useUiConfig();
  const features = useSiteFeatures();
  const hasActivePass = session?.user?.hasActiveMembership ?? false;
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const hiddenToolSlugs = new Set(ui.modules.toolsHub.hiddenToolSlugs);
  const isLinkVisible = (link: PublicNavLink) => {
    if (link.feature && features[link.feature] === false) return false;
    if (ui.pageOverrides[link.href]?.isHiddenInNav) return false;
    if (link.slug && hiddenToolSlugs.has(link.slug)) return false;
    return true;
  };

  const visibleTopLinks = TOP_LINKS.filter(isLinkVisible);
  const visibleMobileDailyTools = MOBILE_DAILY_TOOLS.filter(isLinkVisible);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Close mobile drawer on route changes or when resizing up to desktop layout
  useEffect(() => {
    const t = window.setTimeout(() => setMobileOpen(false), 0);
    return () => window.clearTimeout(t);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const releaseLock = acquireBodyScrollLock();
    const mq = window.matchMedia("(min-width: 1024px)");
    const onResizeDesktop = (e: MediaQueryListEvent) => {
      if (e.matches) setMobileOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    mq.addEventListener("change", onResizeDesktop);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      releaseLock();
      mq.removeEventListener("change", onResizeDesktop);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileOpen]);

  return (
    <header
      className={`no-print fixed top-[var(--site-banner-h,0px)] left-0 right-0 z-50 pt-safe px-safe transition-colors duration-150 ${
        scrolled || mobileOpen
          ? "bg-bg-dark/92 backdrop-blur-md border-b border-border/80 shadow-xs"
          : "bg-bg-dark/70 backdrop-blur-sm border-b border-border/40"
      }`}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:px-4 focus:py-2 focus:rounded-xl focus:bg-amber-400 focus:text-slate-950 focus:text-xs focus:font-bold"
      >
        Skip to main content
      </a>
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-14 sm:h-16 gap-1.5 sm:gap-3">
          {/* Brand */}
          <Link
            href="/"
            onClick={() => setMobileOpen(false)}
            className="flex items-center gap-2.5 min-w-0 lg:flex-shrink-0 group"
          >
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-primary-light to-accent flex items-center justify-center flex-shrink-0 shadow-xs">
              <GraduationCap className="w-4.5 h-4.5 sm:w-5 sm:h-5 text-white" />
            </div>
            <div className="min-w-0">
              <span className="block text-sm sm:text-base font-bold tracking-tight text-text-primary truncate whitespace-nowrap leading-tight">
                {ui.brand.siteNamePrefix}{" "}
                <span className="gradient-text">{ui.brand.siteNameAccent}</span>
              </span>
              {ui.brand.badgeText && (
                <span className="hidden sm:block text-[10px] font-medium text-text-muted leading-none mt-0.5 truncate">
                  {ui.brand.badgeText}
                </span>
              )}
            </div>
          </Link>

          {/* Center Nav (Desktop) */}
          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-0.5 xl:gap-1 min-w-0"
          >
            {visibleTopLinks.map((link) => {
              const active =
                link.href === "/tools"
                  ? pathname === "/tools"
                  : pathname === link.href || pathname.startsWith(`${link.href}/`);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={active ? "page" : undefined}
                  className={`px-2.5 xl:px-3 py-1.5 rounded-xl text-xs xl:text-[13px] font-medium whitespace-nowrap border transition-colors duration-150 ${
                    active
                      ? "bg-accent/12 border-accent/30 text-[var(--gradient-text-start)] dark:text-accent shadow-xs font-semibold"
                      : "border-transparent text-text-secondary hover:text-text-primary hover:bg-bg-card/80"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>

          {/* Right Actions */}
          <div className="flex items-center gap-1 sm:gap-2 flex-shrink-0">
            {ui.theme.showQuickJump && (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  openCommandPalette();
                }}
                aria-label="Search tools"
                className="inline-flex items-center justify-center gap-2 min-h-10 min-w-10 px-2.5 sm:px-3 py-1.5 rounded-xl border border-border/80 bg-bg-card/80 text-xs text-text-muted hover:text-text-primary hover:border-border-hover transition-colors duration-150 whitespace-nowrap"
              >
                <Search className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                <span className="hidden sm:inline lg:hidden xl:inline">Search</span>
                <kbd className="hidden md:inline-block lg:hidden xl:inline-block px-1.5 py-0.5 text-[10px] rounded-md bg-bg-input border border-border/80 font-mono text-text-secondary">
                  Ctrl K
                </kbd>
              </button>
            )}

            <ThemeToggle />

            {status === "authenticated" ? (
              hasActivePass ? (
                <Link
                  href="/dashboard"
                  aria-label="Go to Dashboard"
                  className="inline-flex items-center justify-center gap-1.5 min-h-10 min-w-10 px-2.5 sm:px-3.5 py-2 rounded-xl bg-gradient-to-r from-primary-light to-primary text-xs sm:text-sm font-semibold text-white whitespace-nowrap hover:opacity-95 transition-opacity duration-150 shadow-xs"
                >
                  <LayoutDashboard className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                  <span className="sr-only sm:not-sr-only">Dashboard</span>
                </Link>
              ) : (
                <Link
                  href="/activate"
                  aria-label="Activate Student Pass"
                  className="studio-cta inline-flex items-center justify-center gap-1.5 min-h-10 min-w-10 px-2.5 sm:px-3.5 py-2 text-xs sm:text-sm whitespace-nowrap shadow-xs"
                >
                  <Crown className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                  <span className="sr-only sm:not-sr-only">Activate Pass</span>
                </Link>
              )
            ) : features.registrations ? (
              <>
                <Link
                  href="/login"
                  className="hidden sm:inline-flex items-center min-h-10 px-3 py-2 rounded-xl text-sm font-medium text-text-secondary hover:text-text-primary hover:bg-bg-card/80 whitespace-nowrap transition-colors duration-150"
                >
                  Login
                </Link>
                <Link
                  href="/register"
                  className="studio-cta inline-flex items-center justify-center min-h-10 px-3 sm:px-3.5 py-2 text-xs sm:text-sm whitespace-nowrap shadow-xs"
                >
                  Get Pass
                </Link>
              </>
            ) : (
              <Link
                href="/login"
                className="studio-cta inline-flex items-center justify-center min-h-10 px-3 sm:px-3.5 py-2 text-xs sm:text-sm whitespace-nowrap shadow-xs"
              >
                Login
              </Link>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobileOpen}
              aria-controls="public-mobile-nav"
              className="lg:hidden inline-flex items-center justify-center min-h-10 min-w-10 p-2 rounded-xl text-text-muted hover:text-text-primary hover:bg-bg-card/80 transition-colors duration-150"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Menu Sheet */}
      {mobileOpen && (
        <>
          <div
            aria-hidden="true"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden fixed inset-0 top-[calc(3.5rem+var(--site-banner-h,0px)+env(safe-area-inset-top,0px))] sm:top-[calc(4rem+var(--site-banner-h,0px)+env(safe-area-inset-top,0px))] bg-black/50 backdrop-blur-[2px] -z-10"
          />
          <div
            id="public-mobile-nav"
            className="lg:hidden border-t border-border/80 bg-bg-sidebar/98 backdrop-blur-md px-4 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] space-y-1.5 max-h-[calc(100dvh-3.5rem-var(--site-banner-h,0px)-env(safe-area-inset-top,0px))] sm:max-h-[calc(100dvh-4rem-var(--site-banner-h,0px)-env(safe-area-inset-top,0px))] overflow-y-auto overscroll-contain shadow-xl"
          >
            {visibleTopLinks.map((link) => {
              const active =
                link.href === "/tools"
                  ? pathname === "/tools"
                  : pathname === link.href || pathname.startsWith(`${link.href}/`);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={active ? "page" : undefined}
                  onClick={() => setMobileOpen(false)}
                  className={`block px-3.5 py-2.5 rounded-xl text-sm font-medium border transition-colors duration-150 ${
                    active
                      ? "bg-accent/12 border-accent/30 text-[var(--gradient-text-start)] dark:text-accent font-semibold"
                      : "border-transparent text-text-secondary hover:bg-bg-card/80 hover:text-text-primary"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}

            {visibleMobileDailyTools.length > 0 && (
              <div className="pt-2.5 mt-1.5 border-t border-border/80">
                <p className="px-3.5 pb-2 text-[10px] font-bold uppercase tracking-wider text-text-muted">
                  Quick Daily Tools
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {visibleMobileDailyTools.map((tool) => {
                    const active = pathname === tool.href || pathname.startsWith(`${tool.href}/`);
                    return (
                      <Link
                        key={tool.href}
                        href={tool.href}
                        aria-current={active ? "page" : undefined}
                        onClick={() => setMobileOpen(false)}
                        className={`px-3 py-2 rounded-xl text-xs font-medium border transition-colors duration-150 ${
                          active
                            ? "bg-accent/12 text-[var(--gradient-text-start)] dark:text-accent border-accent/30 font-semibold"
                            : "bg-bg-card/80 border-border/80 text-text-secondary hover:text-text-primary hover:border-border-hover"
                        }`}
                      >
                        {tool.label}
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="pt-2 mt-1.5 border-t border-border/80 space-y-1">
              <Link
                href="/about"
                aria-current={pathname === "/about" ? "page" : undefined}
                onClick={() => setMobileOpen(false)}
                className={`block px-3.5 py-2.5 rounded-xl text-sm font-medium border transition-colors duration-150 ${
                  pathname === "/about"
                    ? "bg-accent/12 border-accent/30 text-[var(--gradient-text-start)] dark:text-accent font-semibold"
                    : "border-transparent text-text-secondary hover:bg-bg-card/80 hover:text-text-primary"
                }`}
              >
                About {ui.brand.siteNamePrefix} {ui.brand.siteNameAccent}
              </Link>
              {status !== "authenticated" && (
                <Link
                  href="/login"
                  onClick={() => setMobileOpen(false)}
                  className="block sm:hidden px-3.5 py-2.5 rounded-xl text-sm font-semibold text-[var(--gradient-text-start)] dark:text-accent hover:bg-bg-card/80 transition-colors duration-150"
                >
                  Login to Cloud Dashboard
                </Link>
              )}
            </div>
          </div>
        </>
      )}
    </header>
  );
}
