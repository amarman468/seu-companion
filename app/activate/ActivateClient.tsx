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
  Receipt,
  Mail,
  PauseCircle,
} from "lucide-react";
import type { MembershipPlan, PaymentChannels, PlanCode } from "@/lib/membership";
import { useUiConfig } from "@/components/studio/StudioContext";
import { StudioSection } from "@/components/studio/StudioUI";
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
  "Campus To-Let & Roommate Finder (Verified SEU Seats, Rooms & Flats with Photos)",
  "Live SEU Faculty Directory & Course Reviews, Student Forum & Study Resource Library",
  "Blood Donor Registration & Codeforces CP Leaderboard Verification",
];

interface ActivateClientProps {
  initialSnapshot: MyMembershipSnapshot;
  plans: Record<PlanCode, MembershipPlan>;
  channels: PaymentChannels;
  callbackUrl?: string | null;
  paymentSubmissionsEnabled?: boolean;
}

export function ActivateClient({
  initialSnapshot,
  plans,
  channels,
  callbackUrl,
  paymentSubmissionsEnabled = true,
}: ActivateClientProps) {
  const router = useRouter();
  const { update } = useSession();
  const ui = useUiConfig();
  const siteName = `${ui.brand.siteNamePrefix} ${ui.brand.siteNameAccent}`.trim();

  const hasBkash = Boolean(channels.bkashNumber?.trim());
  const hasNagad = Boolean(channels.nagadNumber?.trim());

  const postActivateDestination = callbackUrl || "/dashboard";
  const [snapshot, setSnapshot] = useState<MyMembershipSnapshot>(initialSnapshot);
  const [selectedPlan, setSelectedPlan] = useState<PlanCode>("SEMESTER");
  const [activeTab, setActiveTab] = useState<"mobile" | "code">(
    paymentSubmissionsEnabled ? "mobile" : "code"
  );
  const [method, setMethod] = useState<"BKASH_MANUAL" | "NAGAD_MANUAL">(() =>
    !hasBkash && hasNagad ? "NAGAD_MANUAL" : "BKASH_MANUAL"
  );
  const [senderPhone, setSenderPhone] = useState("");
  const [trxId, setTrxId] = useState("");
  const [accessCode, setAccessCode] = useState("");
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const activeMethod: "BKASH_MANUAL" | "NAGAD_MANUAL" =
    method === "NAGAD_MANUAL" && !hasNagad
      ? "BKASH_MANUAL"
      : method === "BKASH_MANUAL" && !hasBkash && hasNagad
        ? "NAGAD_MANUAL"
        : method;
  const activePlan = plans[selectedPlan];
  const pendingPayment = snapshot.payments.find((p) => p.status === "PENDING");
  const isLifetime = snapshot.hasActiveMembership && !snapshot.membershipExpiresAt;
  const latestRejected = !pendingPayment
    ? snapshot.payments.find((p) => p.status === "REJECTED")
    : undefined;

  const activeChannelNumber =
    activeMethod === "BKASH_MANUAL" ? channels.bkashNumber?.trim() : channels.nagadNumber?.trim();
  const activeChannelType =
    activeMethod === "BKASH_MANUAL" ? channels.bkashType : channels.nagadType;
  const mobileTabLabel =
    hasBkash && hasNagad ? "bKash / Nagad" : hasNagad ? "Nagad" : "bKash";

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
  const whatsappDigits = channels.supportWhatsapp?.replace(/[^\d]/g, "") || "";
  const whatsappHref = whatsappDigits
    ? `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
        `Hi! I just paid for ${siteName} (${pendingPlanName}) from ${snapshot.email}${
          pendingPayment ? ` (TrxID: ${pendingPayment.trxId})` : ""
        }. Please verify my pass.`
      )}`
    : null;
  const supportEmail = channels.supportEmail?.trim() || "";
  const supportEmailHref = supportEmail
    ? `mailto:${supportEmail}?subject=${encodeURIComponent(
        `${siteName} Student Pass Support (${snapshot.email})`
      )}`
    : null;

  return (
    <div className="max-w-5xl mx-auto space-y-5 sm:space-y-6">
      {/* Studio Top Header Surface */}
      <div className="studio-surface overflow-hidden">
        <div className="px-5 py-5 sm:px-7 sm:py-6 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl studio-badge-accent flex items-center justify-center flex-shrink-0 shadow-sm">
              <Crown className="w-6 h-6" />
            </div>
            <div className="min-w-0 space-y-1.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                  <Sparkles className="w-3 h-3" />
                  {snapshot.hasActiveMembership
                    ? "Renew or Upgrade Student Pass"
                    : `${siteName} Student Pass`}
                </span>
                {ui.brand.badgeText && (
                  <span className="studio-pill">{ui.brand.badgeText}</span>
                )}
              </div>
              <h1 className="text-xl sm:text-3xl font-extrabold tracking-tight text-text-primary leading-tight">
                {snapshot.hasActiveMembership ? (
                  <>
                    Extend your{" "}
                    <span className="gradient-text">
                      {ui.brand.siteNamePrefix} {ui.brand.siteNameAccent} Pass
                    </span>
                  </>
                ) : (
                  <>
                    Unlock the Full{" "}
                    <span className="gradient-text">
                      {ui.brand.siteNamePrefix} {ui.brand.siteNameAccent}
                    </span>{" "}
                    Dashboard
                  </>
                )}
              </h1>
              <p className="text-xs sm:text-sm text-text-secondary leading-relaxed max-w-2xl">
                All 13 public tools under{" "}
                <Link href="/tools" className="text-accent font-semibold hover:underline">
                  /tools
                </Link>{" "}
                are 100% free forever with no sign-in needed. New{" "}
                <span className="font-mono text-text-primary">id@seu.edu.bd</span> sign-ups get
                their 1st semester free — renew for your next semester or upgrade to Lifetime below.
              </p>
            </div>
          </div>
        </div>

        {/* Account & Pass Status Strip */}
        <div className="px-5 py-3 sm:px-7 border-t border-border/80 bg-bg-sidebar/50 flex flex-wrap items-center justify-between gap-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-text-muted min-w-0">
            <span>Signed in as</span>
            <span className="font-semibold text-text-primary truncate">{snapshot.email}</span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {snapshot.hasActiveMembership ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 font-semibold text-[11px] font-mono tabular-nums">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {snapshot.membershipExpiresLabel
                  ? `Active until ${snapshot.membershipExpiresLabel}`
                  : "Active · Lifetime Pass"}
              </span>
            ) : pendingPayment ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 font-semibold text-[11px]">
                <Clock className="w-3.5 h-3.5" />
                Verification Pending
              </span>
            ) : snapshot.membershipExpiresLabel ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-danger/12 border border-danger/25 text-danger font-semibold text-[11px] font-mono tabular-nums">
                <AlertCircle className="w-3.5 h-3.5" />
                Expired on {snapshot.membershipExpiresLabel}
              </span>
            ) : (
              <span className="studio-pill">Pass Inactive</span>
            )}
          </div>
        </div>
      </div>

      {/* Pending Verification Banner */}
      {pendingPayment && (
        <div className="studio-card p-4 sm:p-6 border-amber-500/35 bg-amber-500/5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-400 flex items-center justify-center flex-shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-bold text-sm sm:text-base text-text-primary">
                  Payment Verification Pending
                </h2>
                <p className="text-xs sm:text-sm text-text-secondary mt-0.5 leading-relaxed">
                  We received your{" "}
                  <strong className="text-text-primary">
                    {pendingPayment.method === "BKASH_MANUAL" ? "bKash" : "Nagad"}
                  </strong>{" "}
                  submission of{" "}
                  <strong className="font-mono tabular-nums text-text-primary">
                    ৳{pendingPayment.amountBdt}
                  </strong>{" "}
                  (TrxID:{" "}
                  <code className="px-1.5 py-0.5 rounded-md bg-bg-input border border-border font-mono tabular-nums text-xs text-text-primary">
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
                className="studio-cta inline-flex items-center gap-1.5 px-4 py-2 text-xs disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
                {isRefreshing ? "Checking..." : "Check Activation Status"}
              </button>
              {whatsappHref && (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-500/20 transition-colors duration-150"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  Fast-Track on WhatsApp
                </a>
              )}
              {supportEmailHref && (
                <a
                  href={supportEmailHref}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-bg-card border border-border hover:border-border-hover text-text-secondary hover:text-text-primary text-xs font-semibold transition-colors duration-150"
                >
                  <Mail className="w-3.5 h-3.5 text-accent" />
                  Email Support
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
            <strong>
              Previous submission (<span className="font-mono">{latestRejected.trxId}</span>) was
              rejected.
            </strong>{" "}
            {latestRejected.adminNote ||
              "Please double-check your Transaction ID and resubmit below."}
          </div>
        </div>
      )}

      {/* Active Lifetime Pass Banner */}
      {isLifetime ? (
        <div className="studio-surface p-6 sm:p-8 border-emerald-500/35 bg-emerald-500/8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
            <Crown className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-xl font-bold text-text-primary">
              You Hold a Lifetime {siteName} Pass
            </h2>
            <p className="text-xs sm:text-sm text-text-secondary max-w-lg mx-auto leading-relaxed">
              Your account already has permanent unlimited access to every Cloud Studio, Question
              Bank, UniChat, Campus Mart, AI Study Studio, and Live Bus GPS — no further payments
              or access codes are needed.
            </p>
          </div>
          <Link
            href={postActivateDestination}
            className="studio-cta inline-flex items-center gap-2 px-5 py-2.5 text-sm shadow-sm"
          >
            Go to Dashboard
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      ) : (
        <>
          {/* Plan Selector Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {(["SEMESTER", "LIFETIME"] as const).map((code) => {
              const plan = plans[code];
              const isSelected = selectedPlan === code;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => setSelectedPlan(code)}
                  className={`text-left studio-card p-5 sm:p-6 relative transition-[border-color,box-shadow] duration-150 ${
                    isSelected
                      ? "border-amber-400 ring-2 ring-amber-400/25"
                      : "hover:border-border-hover"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 mb-1.5">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-accent/15 border border-accent/25 text-accent text-[10px] font-bold uppercase tracking-wider">
                          {plan.badge}
                        </span>
                        {isSelected && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-bold">
                            <Check className="w-3 h-3" />
                            Selected
                          </span>
                        )}
                      </div>
                      <h2 className="text-lg font-bold text-text-primary">{plan.name}</h2>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <p className="text-2xl sm:text-3xl font-extrabold font-mono tabular-nums text-text-primary leading-none">
                        ৳{plan.priceBdt}
                      </p>
                      <p className="text-[11px] text-text-muted mt-1 font-medium">
                        {plan.durationDays ? "/ semester" : "one-time"}
                      </p>
                    </div>
                  </div>
                  <p className="text-xs text-text-secondary leading-relaxed">{plan.description}</p>
                  <div className="mt-3.5 pt-3 border-t border-border/70 flex items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold text-accent flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
                      <span className="font-mono tabular-nums">{plan.durationLabel}</span>
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Payment / Access Code + Benefits Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left: Checkout / Code Studio Section */}
            <StudioSection
              className="lg:col-span-7"
              title={activeTab === "mobile" ? "Mobile Banking Verification" : "Instant Access Code"}
              subtitle={
                activeTab === "mobile"
                  ? `Selected plan: ${activePlan.name} (৳${activePlan.priceBdt})`
                  : "Redeem a CR voucher or ambassador code immediately"
              }
              badge={
                <span className="studio-pill font-mono tabular-nums">৳{activePlan.priceBdt}</span>
              }
              bodyClassName="p-5 sm:p-6 space-y-5"
            >
              {/* Segmented Tab Switcher */}
              <div className="flex rounded-xl bg-bg-input border border-border/80 p-1 gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("mobile");
                    setError("");
                  }}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs sm:text-sm font-semibold transition-colors duration-150 ${
                    activeTab === "mobile"
                      ? "studio-cta shadow-sm"
                      : "text-text-secondary hover:text-text-primary"
                  }`}
                >
                  <Smartphone className="w-4 h-4" />
                  {mobileTabLabel}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("code");
                    setError("");
                  }}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs sm:text-sm font-semibold transition-colors duration-150 ${
                    activeTab === "code"
                      ? "studio-cta shadow-sm"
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
                  className="p-3.5 rounded-xl bg-danger/10 border border-danger/25 text-danger text-xs sm:text-sm flex items-start gap-2.5"
                >
                  <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {successMsg && (
                <div
                  role="status"
                  className="p-3.5 rounded-xl bg-emerald-500/12 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs sm:text-sm flex items-start gap-2.5"
                >
                  <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <span>{successMsg}</span>
                </div>
              )}

              {activeTab === "mobile" ? (
                !paymentSubmissionsEnabled ? (
                  <div className="p-4 sm:p-5 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-3">
                    <div className="flex items-start gap-3">
                      <PauseCircle className="w-5 h-5 text-amber-700 dark:text-amber-300 flex-shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <h3 className="text-sm font-bold text-text-primary">
                          Mobile Payment Submissions Temporarily Paused
                        </h3>
                        <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
                          Manual bKash &amp; Nagad verification is currently paused by Campus
                          Admin. Please do not send money until submissions resume — if you have an
                          Access Code, you can still redeem it immediately.
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab("code");
                          setError("");
                        }}
                        className="studio-cta inline-flex items-center gap-1.5 px-4 py-2 text-xs shadow-xs"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        Switch to Access Code
                      </button>
                      {supportEmailHref && (
                        <a
                          href={supportEmailHref}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors duration-150"
                        >
                          <Mail className="w-3.5 h-3.5 text-accent" />
                          {supportEmail}
                        </a>
                      )}
                    </div>
                  </div>
                ) : (
                <form onSubmit={handlePaymentSubmit} className="space-y-4">
                  {/* Method Switcher (only shown when both bKash and Nagad are configured) */}
                  {hasBkash && hasNagad && (
                    <div className="grid grid-cols-2 gap-2.5">
                      {[
                        {
                          id: "BKASH_MANUAL" as const,
                          label: "bKash",
                          accent:
                            "border-pink-500/45 bg-pink-500/12 text-pink-700 dark:text-pink-300",
                        },
                        {
                          id: "NAGAD_MANUAL" as const,
                          label: "Nagad",
                          accent:
                            "border-orange-500/45 bg-orange-500/12 text-orange-700 dark:text-orange-300",
                        },
                      ].map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setMethod(m.id)}
                          className={`py-2.5 px-4 rounded-xl border text-sm font-bold transition-colors duration-150 ${
                            activeMethod === m.id
                              ? m.accent
                              : "border-border bg-bg-input text-text-secondary hover:text-text-primary hover:border-border-hover"
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Step 1 Payment Instructions Surface */}
                  <div className="p-4 rounded-xl bg-bg-sidebar/60 border border-border/80 space-y-3 text-xs sm:text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-text-primary">
                        Step 1: Send{" "}
                        <span className="text-accent font-mono tabular-nums font-bold">
                          ৳{activePlan.priceBdt}
                        </span>{" "}
                        via {activeMethod === "BKASH_MANUAL" ? "bKash" : "Nagad"}
                      </p>
                      <span className="studio-pill">Send Money</span>
                    </div>

                    {activeChannelNumber ? (
                      <div className="flex flex-wrap items-center justify-between gap-2.5 p-3 rounded-xl bg-bg-card border border-border">
                        <div>
                          <p className="text-[11px] font-medium text-text-muted">
                            {activeMethod === "BKASH_MANUAL" ? "bKash" : "Nagad"}{" "}
                            {activeChannelType} Number
                          </p>
                          <p className="font-mono tabular-nums font-bold text-base sm:text-lg text-text-primary tracking-wide mt-0.5">
                            {activeChannelNumber}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => copyText(activeChannelNumber, activeMethod)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-bg-input border border-border hover:border-border-hover text-text-primary text-xs font-semibold transition-colors duration-150"
                        >
                          {copiedField === activeMethod ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5 text-accent" />
                              Copy
                            </>
                          )}
                        </button>
                      </div>
                    ) : (
                      <p className="text-xs text-amber-700 dark:text-amber-300">
                        Payment number not configured yet. Please contact the {siteName} admin or
                        redeem an Access Code.
                      </p>
                    )}

                    <p className="text-xs text-text-muted leading-relaxed">
                      Reference (optional): your Student ID or email. Then enter your{" "}
                      <strong className="text-text-secondary">Transaction ID (TrxID)</strong> below.
                    </p>
                  </div>

                  {/* Step 2 TrxID Inputs */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label
                        htmlFor="senderPhone"
                        className="block text-xs font-semibold text-text-secondary mb-1.5"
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
                        className="studio-input w-full px-3.5 py-2.5 text-base sm:text-sm font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="trxId"
                        className="block text-xs font-semibold text-text-secondary mb-1.5"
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
                        className="studio-input w-full px-3.5 py-2.5 text-base sm:text-sm font-mono tabular-nums uppercase"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting || Boolean(pendingPayment) || !activeChannelNumber}
                    className="studio-cta w-full flex items-center justify-center gap-2 px-4 py-3 text-sm shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <span className="font-mono tabular-nums">
                      {isSubmitting
                        ? "Submitting..."
                        : `Submit ৳${activePlan.priceBdt} Payment for Verification`}
                    </span>
                    {!isSubmitting && <ArrowRight className="w-4 h-4" />}
                  </button>
                </form>
                )
              ) : (
                <form onSubmit={handleRedeemCode} className="space-y-4">
                  <div className="p-4 rounded-xl bg-bg-sidebar/60 border border-border/80 text-xs sm:text-sm text-text-secondary leading-relaxed">
                    Have a batch CR voucher, campus ambassador code, or instant pass code? Enter it
                    below to unlock your {siteName} Dashboard immediately with zero waiting.
                  </div>
                  <div>
                    <label
                      htmlFor="accessCode"
                      className="block text-xs font-semibold text-text-secondary mb-1.5"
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
                      className="studio-input w-full px-3.5 py-2.5 text-base sm:text-sm font-mono tabular-nums uppercase"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isSubmitting || !accessCode.trim()}
                    className="studio-cta w-full flex items-center justify-center gap-2 px-4 py-3 text-sm shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Sparkles className="w-4 h-4" />
                    {isSubmitting ? "Redeeming..." : "Redeem & Unlock Instantly"}
                  </button>
                </form>
              )}
            </StudioSection>

            {/* Right: Included Features Studio Section */}
            <StudioSection
              className="lg:col-span-5"
              title="Included with Student Pass"
              subtitle={`Full ${siteName} cloud workspace`}
              badge={
                <span className="studio-pill">
                  <ShieldCheck className="w-3 h-3 text-accent" />
                  All Studios
                </span>
              }
              bodyClassName="p-5 sm:p-6 space-y-4"
            >
              <ul className="space-y-2.5 text-xs sm:text-sm text-text-secondary">
                {DASHBOARD_BENEFITS.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0 mt-0.5" />
                    <span className="leading-snug">{item}</span>
                  </li>
                ))}
              </ul>

              <div className="pt-4 border-t border-border/80 space-y-3">
                {(whatsappHref || supportEmailHref) && (
                  <div className="flex flex-wrap items-center gap-2">
                    {whatsappHref && (
                      <a
                        href={whatsappHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/12 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-500/20 transition-colors duration-150"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        WhatsApp Support
                      </a>
                    )}
                    {supportEmailHref && (
                      <a
                        href={supportEmailHref}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-bg-input border border-border hover:border-border-hover text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors duration-150"
                      >
                        <Mail className="w-3.5 h-3.5 text-accent" />
                        {supportEmail}
                      </a>
                    )}
                  </div>
                )}
                <p className="text-xs text-text-muted leading-relaxed">
                  Just need quick calculators or cover pages? All 13 public tools stay 100% free:
                </p>
                <div className="flex flex-wrap gap-2">
                  <Link
                    href="/tools"
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-bg-input border border-border hover:border-border-hover text-xs font-semibold text-text-primary transition-colors duration-150"
                  >
                    <Wrench className="w-3.5 h-3.5 text-accent" />
                    Use 13 Free Tools
                  </Link>
                  {snapshot.hasActiveMembership ? (
                    <Link
                      href="/dashboard"
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-accent/15 border border-accent/25 text-accent text-xs font-semibold hover:bg-accent/20 transition-colors duration-150"
                    >
                      Back to Dashboard
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => signOut({ redirectTo: "/" })}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-bg-card border border-border hover:border-danger/40 hover:bg-danger/10 hover:text-danger text-xs font-medium text-text-muted transition-colors duration-150"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Sign Out
                    </button>
                  )}
                </div>
              </div>
            </StudioSection>
          </div>
        </>
      )}

      {/* Recent Submissions History */}
      {snapshot.payments.length > 0 && (
        <StudioSection
          title="Recent Payment Submissions"
          subtitle="Track your verification history and access code redemptions"
          badge={
            <span className="studio-pill font-mono tabular-nums">
              <Receipt className="w-3 h-3 text-accent" />
              {snapshot.payments.length}
            </span>
          }
          bodyClassName="px-5 py-2 sm:px-6"
        >
          <div className="divide-y divide-border/70 text-xs">
            {snapshot.payments.map((p) => (
              <div
                key={p.id}
                className="py-3 flex flex-wrap items-center justify-between gap-2.5"
              >
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className="font-mono tabular-nums font-semibold text-text-primary">
                    {p.trxId}
                  </span>
                  <span className="studio-pill">
                    {p.method === "BKASH_MANUAL"
                      ? "bKash"
                      : p.method === "NAGAD_MANUAL"
                        ? "Nagad"
                        : p.method === "ACCESS_CODE"
                          ? "Access Code"
                          : p.method}
                  </span>
                  <span className="text-text-secondary font-mono tabular-nums">
                    {p.planCode} · ৳{p.amountBdt}
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="text-text-muted font-mono tabular-nums">{p.createdAt}</span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                      p.status === "APPROVED"
                        ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                        : p.status === "REJECTED"
                          ? "bg-danger/15 border-danger/30 text-danger"
                          : "bg-amber-500/15 border-amber-500/30 text-amber-700 dark:text-amber-300"
                    }`}
                  >
                    {p.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </StudioSection>
      )}
    </div>
  );
}
