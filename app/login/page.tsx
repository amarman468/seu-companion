"use client";

import { Suspense, useState, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn, getSession } from "next-auth/react";
import { ACTIVATE_PATH, getHomePathForRole, getSafeCallbackUrl } from "@/lib/role-access";
import { motion } from "framer-motion";
import {
  GraduationCap,
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
} from "lucide-react";
import { getAuthProviders } from "@/app/register/actions";

function mapAuthErrorCode(code: string | null): string {
  if (!code) return "";
  switch (code) {
    case "AccountSuspended":
    case "account_suspended":
      return "Your account has been suspended. Please contact SEU Companion administration.";
    case "OAuthAccountNotLinked":
      return "This email is already registered with password sign-in. Sign in with your email and password instead.";
    case "AccessDenied":
      return "Access denied. Please contact SEU Companion administration if you believe this is an error.";
    case "Configuration":
      return "Authentication provider is temporarily misconfigured. Please try again later.";
    case "Verification":
      return "Your verification link has expired or is invalid.";
    case "rate_limited":
      return "Too many login attempts. Please wait a few minutes and try again.";
    case "credentials":
    case "CredentialsSignin":
      return "Invalid email or password.";
    default:
      return "Sign in failed. Please try again.";
  }
}

function LoginForm() {
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const searchParams = useSearchParams();
  const urlError = mapAuthErrorCode(searchParams.get("code") || searchParams.get("error"));
  const justRegistered = searchParams.get("registered") === "1";
  const safeCallbackUrl = getSafeCallbackUrl(searchParams.get("callbackUrl"));
  const [dismissedUrlError, setDismissedUrlError] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();

  const displayedError = error || (dismissedUrlError ? "" : urlError);

  useEffect(() => {
    getAuthProviders()
      .then((res) => setGoogleEnabled(res.google))
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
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
      <div className="fixed inset-0 -z-10 overflow-hidden pointer-events-none">
        <div className="absolute -top-[30%] -left-[10%] w-[500px] h-[500px] rounded-full bg-primary/10 blur-[128px]" />
        <div className="absolute -bottom-[20%] -right-[10%] w-[400px] h-[400px] rounded-full bg-accent/8 blur-[128px]" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="w-full max-w-md"
      >
        <div className="text-center mb-6 sm:mb-8">
          <Link href="/" className="inline-flex items-center gap-2">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary-light to-accent flex items-center justify-center">
              <GraduationCap className="w-6 h-6 text-white" />
            </div>
            <span className="text-xl font-bold">
              SEU <span className="gradient-text">Companion</span>
            </span>
          </Link>
          <h1 className="text-lg font-bold text-text-primary mt-3">Sign in to SEU Companion</h1>
          <p className="text-text-secondary text-sm mt-1">
            Welcome back! Sign in to continue to your cloud workspace.
          </p>
        </div>

        <div className="glass-card p-5 sm:p-8">
          {justRegistered && !displayedError && (
            <div
              role="status"
              className="mb-4 p-3 rounded-lg bg-success/10 border border-success/25 text-success text-sm text-center"
            >
              Account created successfully! Please sign in with your email and password.
            </div>
          )}

          {displayedError && (
            <div
              role="alert"
              className="mb-4 p-3 rounded-lg bg-danger/10 border border-danger/20 text-danger text-sm text-center"
            >
              {displayedError}
            </div>
          )}

          {googleEnabled && (
            <>
              <button
                type="button"
                onClick={() => signIn("google", { callbackUrl: safeCallbackUrl || "/dashboard" })}
                className="w-full flex items-center justify-center gap-2.5 px-4 py-3 rounded-xl bg-bg-card border border-border hover:border-border-hover text-text-primary text-sm font-medium transition-all mb-4"
              >
                Continue with Google
              </button>
              <div className="relative my-4 flex items-center justify-center">
                <div className="border-t border-border w-full" />
                <span className="px-3 text-xs text-text-muted bg-bg-card">or</span>
                <div className="border-t border-border w-full" />
              </div>
            </>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="email"
                className="block text-sm font-medium text-text-secondary mb-1.5"
              >
                Email Address
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  placeholder="you@seu.edu.bd"
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-bg-card border border-border text-text-primary placeholder:text-text-muted text-sm focus:outline-none focus:border-primary-light focus:ring-1 focus:ring-primary-light/50 transition-all"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-sm font-medium text-text-secondary mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  placeholder="••••••••"
                  className="w-full pl-10 pr-12 py-3 rounded-xl bg-bg-card border border-border text-text-primary placeholder:text-text-muted text-sm focus:outline-none focus:border-primary-light focus:ring-1 focus:ring-primary-light/50 transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex items-center justify-center min-w-10 min-h-10 rounded-lg text-text-muted hover:text-text-secondary transition-colors"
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
              className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-primary-light to-primary text-white font-medium text-sm hover:shadow-lg hover:shadow-primary/25 transition-all duration-300 hover:-translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
            >
              {isLoading ? (
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  Sign In
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        </div>

        <p className="text-center text-sm text-text-secondary mt-6">
          Don&apos;t have an account?{" "}
          <Link
            href={
              safeCallbackUrl
                ? `/register?callbackUrl=${encodeURIComponent(safeCallbackUrl)}`
                : "/register"
            }
            className="text-accent hover:text-accent-glow font-medium transition-colors"
          >
            Get Student Pass
          </Link>
        </p>
      </motion.div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <LoginForm />
    </Suspense>
  );
}
