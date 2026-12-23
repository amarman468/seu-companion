"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn, getSession } from "next-auth/react";
import { ACTIVATE_PATH, getSafeCallbackUrl } from "@/lib/role-access";
import {
  extractSeuStudentId,
  isSeuStudentEmail,
  SEU_STUDENT_EMAIL_ERROR,
} from "@/lib/seu-identity";
import { motion } from "framer-motion";
import {
  GraduationCap,
  Mail,
  Lock,
  Eye,
  EyeOff,
  User,
  Hash,
  ArrowRight,
  BookOpen,
  ChevronDown,
  AlertCircle,
  Sparkles,
  Wrench,
  PauseCircle,
  CheckCircle2,
} from "lucide-react";
import { SEU_PROGRAMS } from "@/lib/constants";
import { useUiConfig } from "@/components/studio/StudioContext";
import { registerUser } from "./actions";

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

  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [emailInput, setEmailInput] = useState("");
  const [studentIdInput, setStudentIdInput] = useState("");
  const router = useRouter();
  const searchParams = useSearchParams();
  const safeCallbackUrl = getSafeCallbackUrl(searchParams.get("callbackUrl"));
  const dashboardTarget = safeCallbackUrl || "/dashboard";
  const activateTarget = safeCallbackUrl
    ? `${ACTIVATE_PATH}?callbackUrl=${encodeURIComponent(safeCallbackUrl)}`
    : ACTIVATE_PATH;

  const handleEmailChange = (value: string) => {
    setEmailInput(value);
    const derived = extractSeuStudentId(value);
    if (derived) {
      setStudentIdInput(derived);
    }
  };

  const handleStudentIdChange = (value: string) => {
    const digitsOnly = value.replace(/\D/g, "").slice(0, 16);
    setStudentIdInput(digitsOnly);
    const trimmedEmail = emailInput.trim().toLowerCase();
    if (!trimmedEmail || trimmedEmail.endsWith("@seu.edu.bd")) {
      setEmailInput(digitsOnly ? `${digitsOnly}@seu.edu.bd` : "");
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsLoading(true);
    setError("");

    const formData = new FormData(e.currentTarget);
    const email = (formData.get("email") as string)?.trim().toLowerCase();
    const submittedId = (formData.get("studentId") as string)?.trim();
    const password = formData.get("password") as string;

    if (!isSeuStudentEmail(email)) {
      setError(SEU_STUDENT_EMAIL_ERROR);
      setIsLoading(false);
      return;
    }

    const expectedId = extractSeuStudentId(email);
    if (expectedId && submittedId && submittedId !== expectedId) {
      setError(`Student ID must match your SEU email ID (${expectedId}).`);
      setIsLoading(false);
      return;
    }

    try {
      const result = await registerUser(formData);

      if (result.error) {
        setError(result.error);
        return;
      }

      const res = await signIn("credentials", {
        email,
        password,
        redirect: false,
      });

      if (!res || res.error || !res.ok) {
        router.push(
          safeCallbackUrl
            ? `/login?registered=1&callbackUrl=${encodeURIComponent(safeCallbackUrl)}`
            : "/login?registered=1"
        );
      } else {
        let session = await getSession();
        if (!session?.user) {
          await new Promise((resolve) => setTimeout(resolve, 150));
          session = await getSession();
        }
        const destination =
          result.freeFirstSemesterGranted || session?.user?.hasActiveMembership
            ? dashboardTarget
            : activateTarget;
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
                Create your {siteName} account
              </h1>
              {ui.brand.badgeText && (
                <span className="studio-pill flex-shrink-0 hidden sm:inline-flex">
                  {ui.brand.badgeText}
                </span>
              )}
            </div>
            <p className="text-xs sm:text-[13px] text-text-muted mt-1 leading-relaxed">
              {freeFirstSemesterEnabled
                ? `Official id@seu.edu.bd students get their 1st semester (${semesterDurationDays} days) completely free. Renew afterwards via bKash, Nagad, or Access Code.`
                : "Register with your official id@seu.edu.bd email to activate your Student Dashboard Pass via bKash, Nagad, or Access Code."}
            </p>
          </div>

          <div className="p-5 sm:p-7 bg-bg-card/85">
            {freeFirstSemesterEnabled && (
              <div className="mb-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-xs flex items-start gap-2.5 leading-relaxed">
                <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <span>
                  <strong>1st Semester Free:</strong> New{" "}
                  <code className="font-mono font-semibold">id@seu.edu.bd</code> sign-ups unlock
                  all Student Pass studios free for {semesterDurationDays} days (1st semester
                  only).
                </span>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="mb-4 p-3.5 rounded-xl bg-danger/10 border border-danger/25 text-danger text-xs sm:text-sm flex items-start gap-2.5"
              >
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {googleEnabled && (
              <>
                <button
                  type="button"
                  onClick={() => signIn("google", { redirectTo: dashboardTarget })}
                  className="w-full flex items-center justify-center gap-2.5 px-4 py-3 rounded-xl bg-bg-input border border-border hover:border-border-hover hover:bg-bg-card-hover text-text-primary text-sm font-semibold transition-colors duration-150 mb-4"
                >
                  <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 24 24" aria-hidden="true">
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
                  Sign up with SEU Google (id@seu.edu.bd)
                </button>
                <div className="relative my-4 flex items-center gap-3">
                  <div className="border-t border-border/80 flex-1" />
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                    or register with email
                  </span>
                  <div className="border-t border-border/80 flex-1" />
                </div>
              </>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="name"
                  className="block text-xs font-semibold text-text-secondary mb-1.5"
                >
                  Full Name
                </label>
                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" />
                  <input
                    id="name"
                    name="name"
                    type="text"
                    autoComplete="name"
                    required
                    placeholder="Your full name"
                    className="studio-input w-full pl-10 pr-4 py-2.5 sm:py-3 text-base sm:text-sm"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="email"
                  className="block text-xs font-semibold text-text-secondary mb-1.5"
                >
                  SEU Student Email (id@seu.edu.bd)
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
                    value={emailInput}
                    onChange={(e) => handleEmailChange(e.target.value)}
                    placeholder="2021110000123@seu.edu.bd"
                    className="studio-input w-full pl-10 pr-4 py-2.5 sm:py-3 text-base sm:text-sm font-mono"
                  />
                </div>
                <p className="mt-1 text-[11px] text-text-muted">
                  Only official numeric <span className="font-mono">id@seu.edu.bd</span> student
                  emails are accepted.
                </p>
              </div>

              <div>
                <label
                  htmlFor="studentId"
                  className="block text-xs font-semibold text-text-secondary mb-1.5"
                >
                  Student ID
                </label>
                <div className="relative">
                  <Hash className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" />
                  <input
                    id="studentId"
                    name="studentId"
                    type="text"
                    inputMode="numeric"
                    required
                    value={studentIdInput}
                    onChange={(e) => handleStudentIdChange(e.target.value)}
                    placeholder="e.g. 2021110000123"
                    className="studio-input w-full pl-10 pr-4 py-2.5 sm:py-3 text-base sm:text-sm font-mono tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-3">
                <div className="sm:col-span-2 min-w-0">
                  <label
                    htmlFor="department"
                    className="block text-xs font-semibold text-text-secondary mb-1.5"
                  >
                    Program
                  </label>
                  <div className="relative">
                    <BookOpen className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" />
                    <select
                      id="department"
                      name="department"
                      required
                      className="studio-input w-full min-w-0 pl-10 pr-9 py-2.5 sm:py-3 text-base sm:text-sm appearance-none cursor-pointer truncate"
                    >
                      <option value="" className="bg-bg-card text-text-primary">
                        Select Program
                      </option>
                      {SEU_PROGRAMS.map((prog) => (
                        <option
                          key={prog.id}
                          value={prog.id}
                          className="bg-bg-card text-text-primary"
                        >
                          {prog.name}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" />
                  </div>
                </div>
                <div className="min-w-0">
                  <label
                    htmlFor="batch"
                    className="block text-xs font-semibold text-text-secondary mb-1.5"
                  >
                    Batch
                  </label>
                  <input
                    id="batch"
                    name="batch"
                    type="text"
                    inputMode="numeric"
                    required
                    placeholder="e.g. 52"
                    className="studio-input w-full px-3.5 py-2.5 sm:py-3 text-base sm:text-sm font-mono tabular-nums"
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
                    autoComplete="new-password"
                    required
                    minLength={8}
                    placeholder="Min. 8 characters"
                    className="studio-input w-full pl-10 pr-12 py-2.5 sm:py-3 text-base sm:text-sm"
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
                className="studio-cta w-full flex items-center justify-center gap-2 px-4 py-3 text-sm shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isLoading ? (
                  <div className="w-5 h-5 border-2 border-current/30 border-t-current rounded-full animate-spin" />
                ) : (
                  <>
                    {freeFirstSemesterEnabled
                      ? "Start Free 1st Semester"
                      : "Continue to Pass Activation"}
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
        )}

        {/* Footer links */}
        <div className="space-y-3 text-center">
          <p className="text-sm text-text-secondary">
            Already have an account?{" "}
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
