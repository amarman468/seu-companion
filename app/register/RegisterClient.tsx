"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { getSafeCallbackUrl } from "@/lib/role-access";
import { motion } from "framer-motion";
import {
  GraduationCap,
  ArrowRight,
  AlertCircle,
  Sparkles,
  Wrench,
  PauseCircle,
  CheckCircle2,
  ShieldCheck,
} from "lucide-react";
import { useUiConfig } from "@/components/studio/StudioContext";

function RegisterForm({
  googleEnabled,
  registrationsEnabled,
  freeFirstSemesterEnabled,
  semesterDurationDays,
}: {
  googleEnabled: boolean;
  registrationsEnabled: boolean;
  freeFirstSemesterEnabled: boolean;
  semesterDurationDays: number;
}) {
  const ui = useUiConfig();
  const siteName = `${ui.brand.siteNamePrefix} ${ui.brand.siteNameAccent}`.trim();

  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const searchParams = useSearchParams();
  const safeCallbackUrl = getSafeCallbackUrl(searchParams.get("callbackUrl"));
  const dashboardTarget = safeCallbackUrl || "/dashboard";

  const handleGoogleSignUp = () => {
    setIsGoogleLoading(true);
    void signIn("google", { redirectTo: dashboardTarget });
  };

  return (
    <main className="min-h-dvh flex items-center justify-center relative px-4 pt-[calc(2rem+env(safe-area-inset-top,0px))] pb-[calc(2rem+env(safe-area-inset-bottom,0px))] sm:pt-[calc(3rem+env(safe-area-inset-top,0px))] sm:pb-[calc(3rem+env(safe-area-inset-bottom,0px))]">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="w-full max-w-md space-y-5"
      >
        {/* Studio Brand Lockup */}
        <div className="flex flex-col items-center text-center gap-2.5">
          <Link href="/" className="inline-flex items-center gap-2.5 group">
            <div className="w-11 h-11 rounded-2xl studio-badge-accent flex items-center justify-center shadow-sm transition-transform duration-150 group-hover:scale-[1.03]">
              <GraduationCap className="w-6 h-6" />
            </div>
            <div className="text-left">
              <span className="text-xl font-extrabold tracking-tight text-text-primary block leading-none">
                {ui.brand.siteNamePrefix}{" "}
                <span className="gradient-text">{ui.brand.siteNameAccent}</span>
              </span>
              {ui.brand.badgeText && (
                <span className="inline-flex items-center gap-1 mt-1 text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                  <Sparkles className="w-2.5 h-2.5 text-accent" />
                  {ui.brand.badgeText}
                </span>
              )}
            </div>
          </Link>
        </div>

        {/* Executive Studio Auth Surface */}
        {!registrationsEnabled ? (
          <div className="studio-surface overflow-hidden">
            <div className="px-5 py-4 sm:px-7 sm:py-5 border-b border-border/80 bg-bg-sidebar/50 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h1 className="text-lg sm:text-xl font-bold tracking-tight text-text-primary">
                  Registrations Temporarily Paused
                </h1>
                <p className="text-xs sm:text-[13px] text-text-muted mt-1 leading-relaxed">
                  New account sign-ups are currently paused by Campus Admin.
                </p>
              </div>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[11px] font-semibold flex-shrink-0">
                <PauseCircle className="w-3.5 h-3.5" />
                Paused
              </span>
            </div>
            <div className="p-5 sm:p-7 bg-bg-card/85 space-y-4">
              <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
                Existing {siteName} students can continue signing in normally, and all free public
                tools remain open with zero login required.
              </p>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <Link
                  href={
                    safeCallbackUrl
                      ? `/login?callbackUrl=${encodeURIComponent(safeCallbackUrl)}`
                      : "/login"
                  }
                  className="studio-cta flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm shadow-sm"
                >
                  Sign In to Existing Account
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  href="/tools"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-bg-input border border-border hover:border-border-hover text-xs sm:text-sm font-semibold text-text-primary transition-colors duration-150"
                >
                  <Wrench className="w-4 h-4 text-accent" />
                  Free Tools
                </Link>
              </div>
            </div>
          </div>
        ) : (
          <div className="studio-surface overflow-hidden">
            <div className="px-5 py-4 sm:px-7 sm:py-5 border-b border-border/80 bg-bg-sidebar/50">
              <div className="flex items-center justify-between gap-2">
                <h1 className="text-lg sm:text-xl font-bold tracking-tight text-text-primary">
                  Join {siteName} with SEU Google
                </h1>
                <span className="studio-pill flex-shrink-0 hidden sm:inline-flex">
                  <ShieldCheck className="w-3 h-3 text-emerald-500" />
                  Verified ID
                </span>
              </div>
              <p className="text-xs sm:text-[13px] text-text-muted mt-1 leading-relaxed">
                {freeFirstSemesterEnabled
                  ? `Sign up in 1 click using your official id@seu.edu.bd Google Workspace account and unlock your 1st semester (${semesterDurationDays} days) completely free.`
                  : "Sign up in 1 click using your official id@seu.edu.bd Google Workspace account to activate your Student Dashboard Pass."}
              </p>
            </div>

            <div className="p-5 sm:p-7 bg-bg-card/85 space-y-4">
              {freeFirstSemesterEnabled && (
                <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-xs flex items-start gap-2.5 leading-relaxed">
                  <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <span>
                    <strong>1st Semester Free:</strong> Every verified{" "}
                    <code className="font-mono font-semibold">id@seu.edu.bd</code> student gets all
                    Student Pass studios free for {semesterDurationDays} days (1st semester only;
                    renew afterwards via bKash, Nagad, or Access Code).
                  </span>
                </div>
              )}

              <div className="p-3.5 rounded-xl bg-bg-sidebar/70 border border-border/80 space-y-2 text-xs text-text-secondary">
                <p className="font-semibold text-text-primary flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-accent flex-shrink-0" />
                  Why SEU Google Sign-In only?
                </p>
                <ul className="space-y-1.5 pl-5 list-disc leading-relaxed">
                  <li>
                    Google Workspace verifies that you truly own your{" "}
                    <code className="font-mono text-[11px] text-text-primary">id@seu.edu.bd</code>{" "}
                    student inbox — keeping fake IDs and impersonators out of Campus Mart, To-Let,
                    and UniChat.
                  </li>
                  <li>
                    Your numeric SEU Student ID is extracted automatically — no password to remember
                    or reset.
                  </li>
                </ul>
              </div>

              {googleEnabled ? (
                <button
                  type="button"
                  disabled={isGoogleLoading}
                  onClick={handleGoogleSignUp}
                  className="studio-cta w-full flex items-center justify-center gap-2.5 px-4 py-3.5 text-sm shadow-sm disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isGoogleLoading ? (
                    <div className="w-5 h-5 border-2 border-current/30 border-t-current rounded-full animate-spin" />
                  ) : (
                    <>
                      <span className="w-5 h-5 rounded-full bg-white flex items-center justify-center flex-shrink-0">
                        <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" aria-hidden="true">
                          <path
                            fill="#4285F4"
                            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                          />
                          <path
                            fill="#34A853"
                            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                          />
                          <path
                            fill="#FBBC05"
                            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                          />
                          <path
                            fill="#EA4335"
                            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                          />
                        </svg>
                      </span>
                      {freeFirstSemesterEnabled
                        ? "Start Free 1st Semester with SEU Google"
                        : "Continue with SEU Google (id@seu.edu.bd)"}
                    </>
                  )}
                </button>
              ) : (
                <div
                  role="status"
                  className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-200 text-xs leading-relaxed flex items-start gap-2.5"
                >
                  <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <span>
                    SEU Google Sign-In is currently being configured by the administrator. Please
                    check back shortly, or browse all 13 free public tools without signing in.
                  </span>
                </div>
              )}

              <p className="text-[11px] text-center text-text-muted leading-relaxed">
                Don&apos;t have your{" "}
                <span className="font-mono text-text-secondary">id@seu.edu.bd</span> Google password
                yet? Contact SEU IT Office (<span className="font-mono">it@seu.edu.bd</span>).
              </p>
            </div>
          </div>
        )}

        {/* Footer links */}
        <div className="space-y-3 text-center">
          <p className="text-sm text-text-secondary">
            Already verified or signing in as Admin/Driver?{" "}
            <Link
              href={
                safeCallbackUrl
                  ? `/login?callbackUrl=${encodeURIComponent(safeCallbackUrl)}`
                  : "/login"
              }
              className="text-accent hover:text-accent-glow font-semibold transition-colors duration-150"
            >
              Sign in
            </Link>
          </p>
          <div>
            <Link
              href="/tools"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-text-muted hover:text-text-primary transition-colors duration-150"
            >
              <Wrench className="w-3.5 h-3.5 text-accent" />
              All 13 public tools stay free without login
            </Link>
          </div>
        </div>
      </motion.div>
    </main>
  );
}

export default function RegisterClient({
  googleEnabled,
  registrationsEnabled = true,
  freeFirstSemesterEnabled = true,
  semesterDurationDays = 120,
}: {
  googleEnabled: boolean;
  registrationsEnabled?: boolean;
  freeFirstSemesterEnabled?: boolean;
  semesterDurationDays?: number;
}) {
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <RegisterForm
        googleEnabled={googleEnabled}
        registrationsEnabled={registrationsEnabled}
        freeFirstSemesterEnabled={freeFirstSemesterEnabled}
        semesterDurationDays={semesterDurationDays}
      />
    </Suspense>
  );
}
