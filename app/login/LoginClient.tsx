"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn, getSession } from "next-auth/react";
import { ACTIVATE_PATH, getHomePathForRole, getSafeCallbackUrl } from "@/lib/role-access";
import {
  SEU_GOOGLE_SIGNIN_REQUIRED_ERROR,
  SEU_STUDENT_EMAIL_ERROR,
  SEU_WORKSPACE_REQUIRED_ERROR,
} from "@/lib/seu-identity";
import { motion } from "framer-motion";
import {
  GraduationCap,
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Sparkles,
  Wrench,
  ShieldCheck,
  ChevronDown,
} from "lucide-react";
import { useUiConfig } from "@/components/studio/StudioContext";

function mapAuthErrorCode(code: string | null): string {
  if (!code) return "";
  switch (code) {
    case "AccountSuspended":
    case "account_suspended":
      return "Your account has been suspended. Please contact SEU Companion administration.";
    case "SeuEmailRequired":
    case "seu_student_email_required":
      return SEU_STUDENT_EMAIL_ERROR;
    case "StudentGoogleOnly":
    case "student_google_only":
      return SEU_GOOGLE_SIGNIN_REQUIRED_ERROR;
    case "SeuWorkspaceRequired":
      return SEU_WORKSPACE_REQUIRED_ERROR;
    case "RegistrationsPaused":
    case "registrations_paused":
      return "New student registrations are temporarily paused by Campus Admin. Existing accounts can still sign in.";
    case "OAuthAccountNotLinked":
      return "This account could not be linked automatically. Staff accounts should sign in with email & password below.";
    case "AccessDenied":
      return "Access denied. Please sign in with your official id@seu.edu.bd SEU Google account.";
    case "Configuration":
      return "Google Sign-In is temporarily misconfigured. Please contact Campus Admin.";
    case "Verification":
      return "Your Google account email is not verified. Please verify your SEU Google account and try again.";
    case "rate_limited":
      return "Too many login attempts. Please wait a few minutes and try again.";
    case "credentials":
    case "CredentialsSignin":
      return "Invalid Admin or Driver email or password.";
    default:
      return "Sign in failed. Please try again.";
  }
}

function LoginForm({
  googleEnabled,
  freeFirstSemesterEnabled,
  semesterDurationDays,
}: {
  googleEnabled: boolean;
  freeFirstSemesterEnabled: boolean;
  semesterDurationDays: number;
}) {
  const ui = useUiConfig();
  const siteName = `${ui.brand.siteNamePrefix} ${ui.brand.siteNameAccent}`.trim();

  const searchParams = useSearchParams();
  const rawErrorCode = searchParams.get("code") || searchParams.get("error");
  const urlError = mapAuthErrorCode(rawErrorCode);
  const justRegistered = searchParams.get("registered") === "1";
  const safeCallbackUrl = getSafeCallbackUrl(searchParams.get("callbackUrl"));
  const wantsStaffForm =
    searchParams.get("staff") === "1" ||
    rawErrorCode === "CredentialsSignin" ||
    rawErrorCode === "credentials";

  const [showStaffForm, setShowStaffForm] = useState(wantsStaffForm || !googleEnabled);
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [dismissedUrlError, setDismissedUrlError] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();

  const displayedError = error || (dismissedUrlError ? "" : urlError);

  const handleGoogleSignIn = () => {
    setIsGoogleLoading(true);
    setError("");
    setDismissedUrlError(true);
    void signIn("google", { redirectTo: safeCallbackUrl || "/dashboard" });
  };

  const handleStaffSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsLoading(true);
    setError("");
    setDismissedUrlError(true);

    const formData = new FormData(e.currentTarget);
    const email = (formData.get("email") as string)?.trim().toLowerCase();
    const password = formData.get("password") as string;

    try {
      const res = await signIn("credentials", {
        email,
        password,
        redirect: false,
      });

      if (!res || res.error || !res.ok) {
        setError(mapAuthErrorCode(res?.code || res?.error || "CredentialsSignin"));
      } else {
        let session = await getSession();
        if (!session?.user) {
          await new Promise((resolve) => setTimeout(resolve, 150));
          session = await getSession();
        }
        const role = session?.user?.role;
        const hasActivePass = session?.user?.hasActiveMembership ?? false;
        const activateTarget = safeCallbackUrl
          ? `${ACTIVATE_PATH}?callbackUrl=${encodeURIComponent(safeCallbackUrl)}`
          : ACTIVATE_PATH;
        const destination = !session?.user
          ? safeCallbackUrl || "/dashboard"
          : role === "DRIVER"
            ? getHomePathForRole("DRIVER")
            : role !== "ADMIN" && !hasActivePass
              ? activateTarget
              : safeCallbackUrl || getHomePathForRole(role, hasActivePass);
        router.push(destination);
        router.refresh();
      }
    } catch {
      setError("An unexpected error occurred");
    } finally {
      setIsLoading(false);
    }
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
        <div className="studio-surface overflow-hidden">
          <div className="px-5 py-4 sm:px-7 sm:py-5 border-b border-border/80 bg-bg-sidebar/50">
            <div className="flex items-center justify-between gap-2">
              <h1 className="text-lg sm:text-xl font-bold tracking-tight text-text-primary">
                Sign in to {siteName}
              </h1>
              <span className="studio-pill flex-shrink-0 hidden sm:inline-flex">
                <ShieldCheck className="w-3 h-3 text-emerald-500" />
                SEU Verified
              </span>
            </div>
            <p className="text-xs sm:text-[13px] text-text-muted mt-1 leading-relaxed">
              {ui.brand.tagline || "Sign in with your verified SEU Google Workspace account."}
            </p>
          </div>

          <div className="p-5 sm:p-7 bg-bg-card/85 space-y-4">
            <div className="p-3.5 rounded-xl bg-accent/10 border border-accent/25 text-xs text-text-secondary leading-relaxed space-y-1">
              <p>
                <span className="font-semibold text-text-primary">SEU Students:</span> sign in with
                your official{" "}
                <code className="px-1 py-0.5 rounded bg-bg-input border border-border/80 font-mono text-[11px] text-text-primary">
                  id@seu.edu.bd
                </code>{" "}
                Google account. Google verifies your real SEU ID automatically.
              </p>
              {freeFirstSemesterEnabled && (
                <p className="text-emerald-700 dark:text-emerald-300 font-medium">
                  Every new verified student gets the{" "}
                  <strong>1st semester ({semesterDurationDays} days) free</strong>.
                </p>
              )}
            </div>

            {justRegistered && !displayedError && (
              <div
                role="status"
                className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-xs sm:text-sm flex items-start gap-2.5"
              >
                <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <span>Continue with your verified SEU Google account to open your dashboard.</span>
              </div>
            )}

            {displayedError && (
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-danger/10 border border-danger/25 text-danger text-xs sm:text-sm flex items-start gap-2.5"
              >
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <span>{displayedError}</span>
              </div>
            )}

            {googleEnabled ? (
              <button
                type="button"
                disabled={isGoogleLoading}
                onClick={handleGoogleSignIn}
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
                    Continue with SEU Google (id@seu.edu.bd)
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
                  check back shortly, or use our 13 free public tools without login.
                </span>
              </div>
            )}

            {/* Admin & Bus Driver Staff Sign-In */}
            <div className="pt-2 border-t border-border/80">
              <button
                type="button"
                aria-expanded={showStaffForm}
                onClick={() => setShowStaffForm((prev) => !prev)}
                className="w-full flex items-center justify-between gap-2 py-1.5 text-xs font-semibold text-text-muted hover:text-text-primary transition-colors duration-150"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" />
                  Admin &amp; Driver Password Sign-In
                </span>
                <ChevronDown
                  className={`w-4 h-4 transition-transform duration-150 ${
                    showStaffForm ? "rotate-180" : ""
                  }`}
                />
              </button>

              {showStaffForm && (
                <form onSubmit={handleStaffSubmit} className="mt-3 space-y-3.5">
                  <p className="text-[11px] text-text-muted leading-relaxed">
                    Reserved for Campus Admin and Bus Driver accounts. Students must use{" "}
                    <span className="font-semibold text-text-secondary">Continue with SEU Google</span>{" "}
                    above.
                  </p>
                  <div>
                    <label
                      htmlFor="email"
                      className="block text-xs font-semibold text-text-secondary mb-1.5"
                    >
                      Staff Email
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" />
                      <input
                        id="email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        autoCapitalize="none"
                        autoCorrect="off"
                        required
                        placeholder="admin@seu.edu.bd"
                        className="studio-input w-full pl-10 pr-4 py-2.5 text-base sm:text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="password"
                      className="block text-xs font-semibold text-text-secondary mb-1.5"
                    >
                      Password
                    </label>
                    <div className="relative">
                      <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" />
                      <input
                        id="password"
                        name="password"
                        type={showPassword ? "text" : "password"}
                        autoComplete="current-password"
                        required
                        placeholder="••••••••"
                        className="studio-input w-full pl-10 pr-12 py-2.5 text-base sm:text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex items-center justify-center min-w-10 min-h-10 rounded-lg text-text-muted hover:text-text-primary transition-colors duration-150"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-bg-input border border-border hover:border-border-hover hover:bg-bg-card-hover text-text-primary text-xs sm:text-sm font-semibold transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isLoading ? (
                      <div className="w-4 h-4 border-2 border-current/30 border-t-current rounded-full animate-spin" />
                    ) : (
                      <>
                        Sign In as Admin / Driver
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>

        {/* Footer links */}
        <div className="space-y-3 text-center">
          <p className="text-sm text-text-secondary">
            New to {siteName}?{" "}
            <Link
              href={
                safeCallbackUrl
                  ? `/register?callbackUrl=${encodeURIComponent(safeCallbackUrl)}`
                  : "/register"
              }
              className="text-accent hover:text-accent-glow font-semibold transition-colors duration-150"
            >
              {freeFirstSemesterEnabled ? "Start Free 1st Semester" : "Get Student Pass"}
            </Link>
          </p>
          <div>
            <Link
              href="/tools"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-text-muted hover:text-text-primary transition-colors duration-150"
            >
              <Wrench className="w-3.5 h-3.5 text-accent" />
              Browse 13 free public tools without login
            </Link>
          </div>
        </div>
      </motion.div>
    </main>
  );
}

export default function LoginClient({
  googleEnabled,
  freeFirstSemesterEnabled = true,
  semesterDurationDays = 120,
}: {
  googleEnabled: boolean;
  freeFirstSemesterEnabled?: boolean;
  semesterDurationDays?: number;
}) {
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <LoginForm
        googleEnabled={googleEnabled}
        freeFirstSemesterEnabled={freeFirstSemesterEnabled}
        semesterDurationDays={semesterDurationDays}
      />
    </Suspense>
  );
}
