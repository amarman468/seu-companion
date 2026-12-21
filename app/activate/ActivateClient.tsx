"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  KeyRound,
  LogOut,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Smartphone,
  Wrench,
  AlertCircle,
  ArrowRight,
  Crown,
} from "lucide-react";
import type { MembershipPlan, PaymentChannels, PlanCode } from "@/lib/membership";
import {
  getMyMembershipStatus,
  redeemAccessCode,
  submitMembershipPayment,
  type MyMembershipSnapshot,
} from "./actions";

const DASHBOARD_BENEFITS = [
  "Advising Clash Solver + 10-Screenshot UMS OCR",
  "Cloud Exam Routine + AI Screenshot Parser & .ics/PDF Export",
  "Cloud ATS Resume Studio (3 Vector Templates + AI Bullet Polish)",
  "AI Study Studio (PDF Slide Analysis + Interactive Smart Quizzes)",
  "Cloud CGPA Sync, UMS Transcript OCR & What-If Simulator",
  "Live Driver GPS Bus Tracker & Crowdsourced Campus Updates",
  "Live SEU Faculty Directory & Course Reviews, Student Forum & Study Resource Library",
  "Blood Donor Registration & Codeforces CP Leaderboard Verification",
];

interface ActivateClientProps {
  initialSnapshot: MyMembershipSnapshot;
  plans: Record<PlanCode, MembershipPlan>;
  channels: PaymentChannels;
  callbackUrl?: string | null;
}

export function ActivateClient({
  initialSnapshot,
  plans,
  channels,
  callbackUrl,
}: ActivateClientProps) {
  const router = useRouter();
  const { update } = useSession();
  const postActivateDestination = callbackUrl || "/dashboard";
  const [snapshot, setSnapshot] = useState<MyMembershipSnapshot>(initialSnapshot);
  const [selectedPlan, setSelectedPlan] = useState<PlanCode>("SEMESTER");
  const [activeTab, setActiveTab] = useState<"mobile" | "code">("mobile");
  const [method, setMethod] = useState<"BKASH_MANUAL" | "NAGAD_MANUAL">("BKASH_MANUAL");
  const [senderPhone, setSenderPhone] = useState("");
  const [trxId, setTrxId] = useState("");
  const [accessCode, setAccessCode] = useState("");
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const hasNagad = Boolean(channels.nagadNumber);
  const activeMethod = !hasNagad && method === "NAGAD_MANUAL" ? "BKASH_MANUAL" : method;
  const activePlan = plans[selectedPlan];
  const pendingPayment = snapshot.payments.find((p) => p.status === "PENDING");
  const isLifetime = snapshot.hasActiveMembership && !snapshot.membershipExpiresAt;
  const latestRejected = !pendingPayment
    ? snapshot.payments.find((p) => p.status === "REJECTED")
    : undefined;

  const activeChannelNumber =
    activeMethod === "BKASH_MANUAL" ? channels.bkashNumber : channels.nagadNumber;
  const activeChannelType =
    activeMethod === "BKASH_MANUAL" ? channels.bkashType : channels.nagadType;

  const copyText = async (value: string, label: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(label);
      window.setTimeout(() => setCopiedField(null), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const refreshStatus = async () => {
    setIsRefreshing(true);
    setError("");
    setSuccessMsg("");
    try {
      const prevPendingId = pendingPayment?.id;
      const res = await getMyMembershipStatus();
      if (res.ok) {
        setSnapshot(res.data);
        const stillPending = res.data.payments.some((p) => p.status === "PENDING");
        const approvedPrevPending =
          prevPendingId &&
          res.data.payments.some((p) => p.id === prevPendingId && p.status === "APPROVED");

        if (
          (!initialSnapshot.hasActiveMembership && res.data.hasActiveMembership) ||
          approvedPrevPending
        ) {
          await update({});
          router.push(postActivateDestination);
          router.refresh();
          return;
        }
        if (stillPending) {
          setSuccessMsg("Your payment is still pending Admin verification. Check again shortly.");
        }
      } else {
        setError(res.error);
      }
    } catch {
      setError("Could not refresh status. Please try again.");
    } finally {
      setIsRefreshing(false);
    }
  };

  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setError("");
    setSuccessMsg("");
    setIsSubmitting(true);
    try {
      const res = await submitMembershipPayment({
        planCode: selectedPlan,
        method: activeMethod,
        senderPhone,
        trxId,
      });
      if (!res.success) {
        setError(res.error || "Failed to submit payment.");
        return;
      }
      setSenderPhone("");
      setTrxId("");
      setSuccessMsg(
        "Payment submitted! We'll verify your TrxID shortly and unlock your Dashboard."
      );
      const updated = await getMyMembershipStatus();
      if (updated.ok) setSnapshot(updated.data);
      await update({});
    } catch {
      setError("Network error while submitting payment. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRedeemCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setError("");
    setSuccessMsg("");
    setIsSubmitting(true);
    try {
      const res = await redeemAccessCode(accessCode);
      if (!res.success) {
        setError(res.error || "Invalid access code.");
        return;
      }
      setAccessCode("");
      setSuccessMsg("Access code redeemed! Unlocking your SEU Dashboard...");
      await update({});
      router.push(postActivateDestination);
      router.refresh();
    } catch {
      setError("Network error while redeeming access code.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const pendingPlanName = pendingPayment
    ? (plans[pendingPayment.planCode as PlanCode]?.name ?? pendingPayment.planCode)
    : activePlan.name;
  const whatsappHref = channels.supportWhatsapp
    ? `https://wa.me/${channels.supportWhatsapp.replace(/[^\d]/g, "")}?text=${encodeURIComponent(
        `Hi! I just paid for SEU Companion (${pendingPlanName}) from ${snapshot.email}${
          pendingPayment ? ` (TrxID: ${pendingPayment.trxId})` : ""
        }. Please verify my pass.`
      )}`
    : null;

  return (
    <div className="max-w-5xl mx-auto space-y-6 sm:space-y-8">
      {/* Top Header */}
      <div className="text-center max-w-2xl mx-auto space-y-3 pt-2">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-xs font-semibold text-amber-700 dark:text-amber-300">
          <Crown className="w-3.5 h-3.5" />
          {snapshot.hasActiveMembership
            ? "Renew or Upgrade Student Pass"
            : "SEU Student Dashboard Pass"}
        </span>
        <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight">
          {snapshot.hasActiveMembership ? (
            <>
              Extend your <span className="gradient-text">SEU Dashboard Pass</span>
            </>
          ) : (
            <>
              Unlock the Full <span className="gradient-text">SEU Cloud Dashboard</span>
            </>
          )}
        </h1>
        <p className="text-sm text-text-secondary leading-relaxed">
          All 13 public tools under{" "}
          <Link href="/tools" className="text-accent font-semibold hover:underline">
            /tools
          </Link>{" "}
          are 100% free forever with no sign-in needed. Activate your Student Pass below to unlock
          cloud sync, AI Study Studio, UMS screenshot OCR, Exam Routine, and ATS Resume Studio.
        </p>
        <p className="text-xs text-text-muted">
          Signed in as <span className="font-medium text-text-primary">{snapshot.email}</span>
          {snapshot.hasActiveMembership && (
            <>
              {" "}
              · Active{" "}
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                {snapshot.membershipExpiresLabel
                  ? `until ${snapshot.membershipExpiresLabel}`
                  : "(Lifetime)"}
              </span>
            </>
          )}
        </p>
      </div>

      {/* Pending Verification Banner */}
      {pendingPayment && (
        <div className="glass-card p-4 sm:p-6 border-amber-500/35 bg-amber-500/5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center flex-shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-bold text-sm sm:text-base text-text-primary">
                  Payment Verification Pending
                </h2>
                <p className="text-xs sm:text-sm text-text-secondary mt-0.5">
                  We received your{" "}
                  <strong>
                    {pendingPayment.method === "BKASH_MANUAL" ? "bKash" : "Nagad"}
                  </strong>{" "}
                  submission of <strong>৳{pendingPayment.amountBdt}</strong> (TrxID:{" "}
                  <code className="px-1.5 py-0.5 rounded bg-bg-card border border-border font-mono text-xs">
                    {pendingPayment.trxId}
                  </code>
                  ). Once verified by Admin, your Dashboard unlocks immediately.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
              <button
                type="button"
                onClick={refreshStatus}
                disabled={isRefreshing}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold hover:bg-amber-300 transition-colors disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
                {isRefreshing ? "Checking..." : "Check Activation Status"}
              </button>
              {whatsappHref && (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-500/25 transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  Fast-Track on WhatsApp
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Rejected Previous Attempt Notice */}
      {latestRejected && !snapshot.hasActiveMembership && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-danger/10 border border-danger/25 text-danger text-xs sm:text-sm flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <div>
            <strong>Previous submission ({latestRejected.trxId}) was rejected.</strong>{" "}
            {latestRejected.adminNote || "Please double-check your Transaction ID and resubmit below."}
          </div>
        </div>
      )}

      {/* Active Lifetime Pass Banner */}
      {isLifetime ? (
        <div className="glass-card p-6 sm:p-8 border-emerald-500/35 bg-emerald-500/10 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
            <Crown className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-xl font-bold text-text-primary">
              You Hold a Lifetime SEU Student Pass
            </h2>
            <p className="text-xs sm:text-sm text-text-secondary max-w-lg mx-auto">
              Your account already has permanent unlimited access to every Cloud Studio, Question
              Bank, UniChat, Campus Mart, AI Study Studio, and Live Bus GPS — no further payments
              or access codes are needed.
            </p>
          </div>
          <Link
            href={postActivateDestination}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-sm font-bold hover:opacity-95"
          >
            Go to Dashboard
          </Link>
        </div>
      ) : (
        <>
          {/* Plan Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {(["SEMESTER", "LIFETIME"] as const).map((code) => {
          const plan = plans[code];
          const isSelected = selectedPlan === code;
          return (
            <button
              key={code}
              type="button"
              onClick={() => setSelectedPlan(code)}
              className={`text-left glass-card p-5 transition-all relative ${
                isSelected
                  ? "border-amber-400 ring-2 ring-amber-400/30"
                  : "hover:border-border-hover"
              }`}
            >
              <div className="flex items-start justify-between gap-2 mb-2">
                <div>
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-accent/15 text-accent text-[10px] font-bold uppercase tracking-wider mb-1.5">
                    {plan.badge}
                  </span>
                  <h2 className="text-lg font-bold text-text-primary">{plan.name}</h2>
                </div>
                <div className="text-right">
                  <p className="text-2xl sm:text-3xl font-extrabold font-mono text-text-primary">
                    ৳{plan.priceBdt}
                  </p>
                  <p className="text-[11px] text-text-muted">
                    {plan.durationDays ? "/ semester" : "one-time"}
                  </p>
                </div>
              </div>
              <p className="text-xs text-text-secondary leading-relaxed">{plan.description}</p>
              <p className="text-[11px] font-medium text-accent mt-3 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {plan.durationLabel}
              </p>
            </button>
          );
        })}
      </div>

      {/* Payment / Access Code + Benefits Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Checkout / Code Form */}
        <div className="lg:col-span-7 glass-card p-5 sm:p-6 space-y-5">
          <div className="flex rounded-xl bg-bg-dark/60 border border-border p-1 gap-1">
            <button
              type="button"
              onClick={() => {
                setActiveTab("mobile");
                setError("");
              }}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                activeTab === "mobile"
                  ? "bg-amber-400 text-slate-950 shadow-sm"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              <Smartphone className="w-4 h-4" />
              {hasNagad ? "bKash / Nagad" : "bKash"}
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab("code");
                setError("");
              }}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                activeTab === "code"
                  ? "bg-amber-400 text-slate-950 shadow-sm"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              <KeyRound className="w-4 h-4" />
              Access Code
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-danger/10 border border-danger/25 text-danger text-xs sm:text-sm"
            >
              {error}
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs sm:text-sm"
            >
              {successMsg}
            </div>
          )}

          {activeTab === "mobile" ? (
            <form onSubmit={handlePaymentSubmit} className="space-y-4">
              {/* Method Switcher (only shown when Nagad is also configured) */}
              {hasNagad && (
                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    { id: "BKASH_MANUAL" as const, label: "bKash", accent: "border-pink-500/40 bg-pink-500/10 text-pink-600 dark:text-pink-400" },
                    { id: "NAGAD_MANUAL" as const, label: "Nagad", accent: "border-orange-500/40 bg-orange-500/10 text-orange-600 dark:text-orange-400" },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMethod(m.id)}
                      className={`py-2.5 px-4 rounded-xl border text-sm font-bold transition-all ${
                        activeMethod === m.id
                          ? m.accent
                          : "border-border bg-bg-card text-text-secondary hover:text-text-primary"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              )}

              {/* Payment Instructions Box */}
              <div className="p-4 rounded-xl bg-bg-dark/60 border border-border space-y-2.5 text-xs sm:text-sm">
                <p className="font-semibold text-text-primary">
                  Step 1: Send{" "}
                  <span className="text-accent font-mono font-bold">৳{activePlan.priceBdt}</span>{" "}
                  via {activeMethod === "BKASH_MANUAL" ? "bKash" : "Nagad"} (Send Money)
                </p>
                {activeChannelNumber ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-bg-card border border-border">
                    <div>
                      <p className="text-[11px] text-text-muted">
                        {activeMethod === "BKASH_MANUAL" ? "bKash" : "Nagad"} {activeChannelType} Number
                      </p>
                      <p className="font-mono font-bold text-base text-text-primary tracking-wide">
                        {activeChannelNumber}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyText(activeChannelNumber, activeMethod)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary/15 text-primary-light dark:text-accent hover:bg-primary/25 text-xs font-semibold transition-colors"
                    >
                      {copiedField === activeMethod ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                ) : (
                  <p className="text-xs text-amber-600 dark:text-amber-400">
                    Payment number not configured yet. Please contact the SEU Companion admin or
                    redeem an Access Code.
                  </p>
                )}
                <p className="text-xs text-text-muted">
                  Reference (optional): your Student ID or email. Then paste your{" "}
                  <strong>Transaction ID (TrxID)</strong> below.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="senderPhone"
                    className="block text-xs font-medium text-text-secondary mb-1.5"
                  >
                    Your {activeMethod === "BKASH_MANUAL" ? "bKash" : "Nagad"} Number *
                  </label>
                  <input
                    id="senderPhone"
                    type="text"
                    inputMode="tel"
                    required
                    value={senderPhone}
                    onChange={(e) => setSenderPhone(e.target.value)}
                    placeholder="017XXXXXXXX"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-primary-light"
                  />
                </div>
                <div>
                  <label
                    htmlFor="trxId"
                    className="block text-xs font-medium text-text-secondary mb-1.5"
                  >
                    Transaction ID (TrxID) *
                  </label>
                  <input
                    id="trxId"
                    type="text"
                    required
                    value={trxId}
                    onChange={(e) => setTrxId(e.target.value.toUpperCase())}
                    placeholder="e.g. BHG7K92X1M"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-bg-card border border-border text-sm font-mono uppercase text-text-primary placeholder:text-text-muted focus:outline-none focus:border-primary-light"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting || Boolean(pendingPayment) || !activeChannelNumber}
                className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 font-bold text-sm hover:shadow-lg hover:shadow-amber-500/25 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSubmitting ? "Submitting..." : `Submit ৳${activePlan.priceBdt} Payment for Verification`}
                {!isSubmitting && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>
          ) : (
            <form onSubmit={handleRedeemCode} className="space-y-4">
              <div className="p-4 rounded-xl bg-bg-dark/60 border border-border text-xs sm:text-sm text-text-secondary leading-relaxed">
                Have a batch CR voucher, campus ambassador code, or instant pass code? Enter it
                below to unlock your Dashboard immediately with zero waiting.
              </div>
              <div>
                <label
                  htmlFor="accessCode"
                  className="block text-xs font-medium text-text-secondary mb-1.5"
                >
                  Access Code *
                </label>
                <input
                  id="accessCode"
                  type="text"
                  required
                  value={accessCode}
                  onChange={(e) => setAccessCode(e.target.value.toUpperCase())}
                  placeholder="e.g. SEU-CSE52-PASS"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-bg-card border border-border text-sm font-mono uppercase text-text-primary placeholder:text-text-muted focus:outline-none focus:border-primary-light"
                />
              </div>
              <button
                type="submit"
                disabled={isSubmitting || !accessCode.trim()}
                className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-primary-light to-primary text-white font-semibold text-sm hover:shadow-lg hover:shadow-primary/25 transition-all disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4" />
                {isSubmitting ? "Redeeming..." : "Redeem & Unlock Instantly"}
              </button>
            </form>
          )}
        </div>

        {/* Right: Everything Included */}
        <div className="lg:col-span-5 glass-card p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 text-accent text-xs font-bold uppercase tracking-wider">
            <ShieldCheck className="w-4 h-4" />
            Included with Your Student Pass
          </div>
          <ul className="space-y-2.5 text-xs sm:text-sm text-text-secondary">
            {DASHBOARD_BENEFITS.map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <div className="pt-4 border-t border-border space-y-2.5">
            <p className="text-xs text-text-muted">
              Just need quick calculators or cover pages? All 13 public tools stay 100% free:
            </p>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/tools"
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-bg-card border border-border hover:border-accent text-xs font-semibold text-text-primary transition-colors"
              >
                <Wrench className="w-3.5 h-3.5 text-accent" />
                Use 13 Free Tools
              </Link>
              {snapshot.hasActiveMembership ? (
                <Link
                  href="/dashboard"
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-primary/15 text-primary-light dark:text-accent text-xs font-semibold hover:bg-primary/25 transition-colors"
                >
                  Back to Dashboard
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => signOut({ redirectTo: "/" })}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-border hover:bg-danger/10 hover:text-danger text-xs font-medium text-text-muted transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
        </>
      )}

      {/* Recent Submissions History */}
      {snapshot.payments.length > 0 && (
        <div className="glass-card p-5 space-y-3">
          <h3 className="text-sm font-bold text-text-primary">Your Recent Payment Submissions</h3>
          <div className="divide-y divide-border text-xs">
            {snapshot.payments.map((p) => (
              <div
                key={p.id}
                className="py-2.5 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className="font-mono font-semibold text-text-primary">{p.trxId}</span>
                  <span className="px-2 py-0.5 rounded bg-bg-card border border-border text-text-muted">
                    {p.method === "BKASH_MANUAL"
                      ? "bKash"
                      : p.method === "NAGAD_MANUAL"
                        ? "Nagad"
                        : p.method === "ACCESS_CODE"
                          ? "Access Code"
                          : p.method}
                  </span>
                  <span className="text-text-secondary">
                    {p.planCode} · ৳{p.amountBdt}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-text-muted">{p.createdAt}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full font-semibold ${
                      p.status === "APPROVED"
                        ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                        : p.status === "REJECTED"
                          ? "bg-danger/15 text-danger"
                          : "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                    }`}
                  >
                    {p.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
