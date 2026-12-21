"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { GraduationCap, Search, Menu, X, LayoutDashboard, Crown } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeProvider";
import { openCommandPalette } from "@/lib/command-palette-trigger";
import { acquireBodyScrollLock } from "@/lib/scroll-lock";

const TOP_LINKS = [
  { href: "/tools", label: "All Tools" },
  { href: "/tools/bus", label: "Bus Map" },
  { href: "/tools/course-catalog", label: "Catalog" },
  { href: "/tools/curriculum", label: "Curriculum" },
  { href: "/tools/seu-hub", label: "SEU Hub" },
  { href: "/tools/cp-leaderboard", label: "CP Rank" },
  { href: "/tools/blood-donors", label: "Blood Bank" },
];

const MOBILE_DAILY_TOOLS = [
  { href: "/tools/cgpa", label: "CGPA Calculator" },
  { href: "/tools/attendance", label: "75% Attendance" },
  { href: "/tools/tuition", label: "Tuition & Waiver" },
  { href: "/tools/marks", label: "Marks Tracker" },
  { href: "/tools/cover-page", label: "Cover Page PDF" },
  { href: "/tools/codeshare", label: "CodeShare" },
  { href: "/tools/hackathons", label: "Hackathons BD" },
];

export function PublicNavbar() {
  const pathname = usePathname();
  const { data: session, status } = useSession();
  const hasActivePass = session?.user?.hasActiveMembership ?? false;
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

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
      className={`no-print fixed top-0 left-0 right-0 z-50 pt-safe px-safe transition-all duration-200 ${
        scrolled || mobileOpen
          ? "bg-bg-dark/95 backdrop-blur-md border-b border-border shadow-sm"
          : "bg-bg-dark/65 backdrop-blur-sm border-b border-transparent"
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
            className="flex items-center gap-2 min-w-0 lg:flex-shrink-0"
          >
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-primary-light to-amber-500 flex items-center justify-center flex-shrink-0">
              <GraduationCap className="w-4.5 h-4.5 sm:w-5 sm:h-5 text-white" />
            </div>
            <span className="text-sm sm:text-lg font-bold text-text-primary truncate whitespace-nowrap">
              SEU <span className="gradient-text">Companion</span>
            </span>
          </Link>

          {/* Center Nav (Desktop) */}
          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-0.5 xl:gap-1 min-w-0"
          >
            {TOP_LINKS.map((link) => {
              const active =
                link.href === "/tools"
                  ? pathname === "/tools"
                  : pathname === link.href || pathname.startsWith(`${link.href}/`);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={active ? "page" : undefined}
                  className={`px-2 xl:px-3 py-1.5 rounded-lg text-xs xl:text-sm font-medium whitespace-nowrap transition-colors ${
                    active
                      ? "bg-primary/15 text-accent"
                      : "text-text-secondary hover:text-text-primary hover:bg-bg-card-hover"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>

          {/* Right Actions */}
          <div className="flex items-center gap-1 sm:gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                openCommandPalette();
              }}
              aria-label="Search tools"
              className="inline-flex items-center justify-center gap-2 min-h-10 min-w-10 px-2.5 sm:px-3 py-2 rounded-xl border border-border bg-bg-card/70 text-xs text-text-muted hover:text-text-primary hover:border-border-hover transition-colors whitespace-nowrap"
            >
              <Search className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              <span className="hidden sm:inline lg:hidden xl:inline">Search</span>
              <kbd className="hidden md:inline-block lg:hidden xl:inline-block px-1.5 py-0.5 text-[10px] rounded bg-bg-dark border border-border font-mono">
                Ctrl K
              </kbd>
            </button>

            <ThemeToggle />

            {status === "authenticated" ? (
              hasActivePass ? (
                <Link
                  href="/dashboard"
                  aria-label="Go to Dashboard"
                  className="inline-flex items-center justify-center gap-1.5 min-h-10 min-w-10 px-2.5 sm:px-3.5 py-2 rounded-xl bg-gradient-to-r from-primary-light to-primary text-xs sm:text-sm font-medium text-white whitespace-nowrap hover:shadow-md transition-all"
                >
                  <LayoutDashboard className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                  <span className="sr-only sm:not-sr-only">Dashboard</span>
                </Link>
              ) : (
                <Link
                  href="/activate"
                  aria-label="Activate Student Pass"
                  className="inline-flex items-center justify-center gap-1.5 min-h-10 min-w-10 px-2.5 sm:px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-xs sm:text-sm font-semibold text-slate-950 whitespace-nowrap hover:opacity-95 transition-opacity"
                >
                  <Crown className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                  <span className="sr-only sm:not-sr-only">Activate Pass</span>
                </Link>
              )
            ) : (
              <>
                <Link
                  href="/login"
                  className="hidden sm:inline-flex items-center min-h-10 px-3 py-2 rounded-xl text-sm font-medium text-text-secondary hover:text-text-primary whitespace-nowrap transition-colors"
                >
                  Login
                </Link>
                <Link
                  href="/register"
                  className="inline-flex items-center justify-center min-h-10 px-3 sm:px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs sm:text-sm font-semibold whitespace-nowrap hover:opacity-95 transition-opacity"
                >
                  Get Pass
                </Link>
              </>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobileOpen}
              className="lg:hidden inline-flex items-center justify-center min-h-10 min-w-10 p-2 rounded-xl text-text-muted hover:text-text-primary hover:bg-bg-card-hover transition-colors"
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
            className="lg:hidden fixed inset-0 top-14 sm:top-16 bg-black/50 backdrop-blur-[2px] -z-10"
          />
          <div className="lg:hidden border-t border-border bg-bg-dark/98 backdrop-blur-md px-4 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] space-y-1.5 max-h-[calc(100dvh-3.5rem-env(safe-area-inset-top,0px))] sm:max-h-[calc(100dvh-4rem-env(safe-area-inset-top,0px))] overflow-y-auto overscroll-contain shadow-xl">
          {TOP_LINKS.map((link) => {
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
                className={`block px-3.5 py-2.5 rounded-xl text-sm font-medium ${
                  active
                    ? "bg-primary/15 text-accent"
                    : "text-text-secondary hover:bg-bg-card-hover hover:text-text-primary"
                }`}
              >
                {link.label}
              </Link>
            );
          })}

          <div className="pt-2 mt-1 border-t border-border">
            <p className="px-3.5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-text-muted">
              Quick Daily Tools
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {MOBILE_DAILY_TOOLS.map((tool) => {
                const active = pathname === tool.href || pathname.startsWith(`${tool.href}/`);
                return (
                  <Link
                    key={tool.href}
                    href={tool.href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setMobileOpen(false)}
                    className={`px-3 py-2 rounded-xl text-xs font-medium border transition-colors ${
                      active
                        ? "bg-primary/15 text-accent border-primary/30"
                        : "bg-bg-card/60 border-border text-text-secondary hover:text-text-primary"
                    }`}
                  >
                    {tool.label}
                  </Link>
                );
              })}
            </div>
          </div>

          <Link
            href="/about"
            aria-current={pathname === "/about" ? "page" : undefined}
            onClick={() => setMobileOpen(false)}
            className={`block px-3.5 py-2.5 rounded-xl text-sm font-medium ${
              pathname === "/about"
                ? "bg-primary/15 text-accent"
                : "text-text-secondary hover:bg-bg-card-hover hover:text-text-primary"
            }`}
          >
            About SEU Companion
          </Link>
          {status !== "authenticated" && (
            <Link
              href="/login"
              onClick={() => setMobileOpen(false)}
              className="block sm:hidden px-3.5 py-2.5 rounded-xl text-sm font-semibold text-accent hover:bg-bg-card-hover"
            >
              Login to Cloud Dashboard
            </Link>
          )}
          </div>
        </>
      )}
    </header>
  );
}
