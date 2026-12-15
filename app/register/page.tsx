"use client";

import { Suspense, useState, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { ACTIVATE_PATH, getSafeCallbackUrl } from "@/lib/role-access";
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
} from "lucide-react";
import { SEU_PROGRAMS } from "@/lib/constants";
import { registerUser, getAuthProviders } from "./actions";

function RegisterForm() {
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();
  const searchParams = useSearchParams();
  const safeCallbackUrl = getSafeCallbackUrl(searchParams.get("callbackUrl"));
  const activateTarget = safeCallbackUrl
    ? `${ACTIVATE_PATH}?callbackUrl=${encodeURIComponent(safeCallbackUrl)}`
    : ACTIVATE_PATH;

  useEffect(() => {
    getAuthProviders()
      .then((res) => setGoogleEnabled(res.google))
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsLoading(true);
    setError("");

    const formData = new FormData(e.currentTarget);
    const email = (formData.get("email") as string)?.trim().toLowerCase();
    const password = formData.get("password") as string;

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
        router.push(activateTarget);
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
        <div className="absolute -top-[30%] -right-[10%] w-[500px] h-[500px] rounded-full bg-accent/8 blur-[128px]" />
        <div className="absolute -bottom-[20%] -left-[10%] w-[400px] h-[400px] rounded-full bg-primary/10 blur-[128px]" />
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
          <h1 className="text-lg font-bold text-text-primary mt-3">Create your SEU account</h1>
          <p className="text-text-secondary text-sm mt-1">
            All 11 public tools are free without login. Create an account to activate your Student
            Dashboard Pass (bKash / Nagad / Access Code).
          </p>
        </div>

        <div className="glass-card p-5 sm:p-8">
          {error && (
            <div
              role="alert"
              className="mb-4 p-3 rounded-lg bg-danger/10 border border-danger/20 text-danger text-sm text-center"
            >
              {error}
            </div>
          )}

          {googleEnabled && (
            <>
              <button
                type="button"
                onClick={() => signIn("google", { callbackUrl: activateTarget })}
                className="w-full flex items-center justify-center gap-2.5 px-4 py-3 rounded-xl bg-bg-card border border-border hover:border-border-hover text-text-primary text-sm font-medium transition-all mb-4"
              >
                Sign up with Google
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
                htmlFor="name"
                className="block text-sm font-medium text-text-secondary mb-1.5"
              >
                Full Name
              </label>
              <div className="relative">
                <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
                <input
                  id="name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  required
                  placeholder="Your full name"
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-bg-card border border-border text-text-primary placeholder:text-text-muted text-sm focus:outline-none focus:border-primary-light focus:ring-1 focus:ring-primary-light/50 transition-all"
                />
              </div>
            </div>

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
                htmlFor="studentId"
                className="block text-sm font-medium text-text-secondary mb-1.5"
              >
                Student ID
              </label>
              <div className="relative">
                <Hash className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
                <input
                  id="studentId"
                  name="studentId"
                  type="text"
                  inputMode="numeric"
                  required
                  placeholder="e.g. 2021110000123"
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-bg-card border border-border text-text-primary placeholder:text-text-muted text-sm focus:outline-none focus:border-primary-light focus:ring-1 focus:ring-primary-light/50 transition-all"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-3">
              <div className="sm:col-span-2 min-w-0">
                <label
                  htmlFor="department"
                  className="block text-sm font-medium text-text-secondary mb-1.5"
                >
                  Program
                </label>
                <div className="relative">
                  <BookOpen className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" />
                  <select
                    id="department"
                    name="department"
                    required
                    className="w-full min-w-0 pl-10 pr-9 py-3 rounded-xl bg-bg-card border border-border text-text-primary text-sm focus:outline-none focus:border-primary-light focus:ring-1 focus:ring-primary-light/50 transition-all appearance-none cursor-pointer truncate"
                  >
                    <option value="">Select Program</option>
                    {SEU_PROGRAMS.map((prog) => (
                      <option key={prog.id} value={prog.id}>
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
                  className="block text-sm font-medium text-text-secondary mb-1.5"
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
                  className="w-full px-4 py-3 rounded-xl bg-bg-card border border-border text-text-primary placeholder:text-text-muted text-sm focus:outline-none focus:border-primary-light focus:ring-1 focus:ring-primary-light/50 transition-all"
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
                  autoComplete="new-password"
                  required
                  minLength={8}
                  placeholder="Min. 8 characters"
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
              className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 font-semibold text-sm hover:shadow-lg hover:shadow-amber-500/25 transition-all duration-300 hover:-translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
            >
              {isLoading ? (
                <div className="w-5 h-5 border-2 border-slate-950/30 border-t-slate-950 rounded-full animate-spin" />
              ) : (
                <>
                  Continue to Pass Activation
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        </div>

        <p className="text-center text-sm text-text-secondary mt-6">
          Already have an account?{" "}
          <Link
            href={
              safeCallbackUrl
                ? `/login?callbackUrl=${encodeURIComponent(safeCallbackUrl)}`
                : "/login"
            }
            className="text-accent hover:text-accent-glow font-medium transition-colors"
          >
            Sign in
          </Link>
        </p>
      </motion.div>
    </main>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <RegisterForm />
    </Suspense>
  );
}
