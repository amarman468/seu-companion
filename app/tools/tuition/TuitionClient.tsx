"use client";

import { useState } from "react";
import { Wallet, AlertCircle, Info, Bus } from "lucide-react";
import { calculateSeuTuition } from "@/lib/academic-tools";

const PRESETS = [
  { label: "CSE / EEE / ICT (৳4,500/cr)", perCredit: 4500, lab: 2000 },
  { label: "BBA / Economics (৳4,000/cr)", perCredit: 4000, lab: 0 },
  { label: "Pharmacy / Arch (৳4,800/cr)", perCredit: 4800, lab: 3000 },
  { label: "English / Law / Bangla (৳3,500/cr)", perCredit: 3500, lab: 0 },
];

const WAIVER_QUICK = [0, 10, 20, 25, 30, 50, 75, 100];

function formatBdt(amount: number): string {
  return `৳${new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount)}`;
}

export function TuitionClient() {
  const [perCreditFee, setPerCreditFee] = useState("4500");
  const [totalCredits, setTotalCredits] = useState("12");
  const [labFee, setLabFee] = useState("2000");
  const [waiverPercent, setWaiverPercent] = useState("25");
  const [busEnabled, setBusEnabled] = useState(false);
  const [busFee, setBusFee] = useState("3600");

  const breakdown = calculateSeuTuition({
    perCreditFee: parseFloat(perCreditFee) || 0,
    totalCredits: parseFloat(totalCredits) || 0,
    labFee: parseFloat(labFee) || 0,
    waiverPercent: parseFloat(waiverPercent) || 0,
    busFee: busEnabled ? parseFloat(busFee) || 0 : 0,
  });

  const clampedWaiver = Math.max(0, Math.min(100, parseFloat(waiverPercent) || 0));
  const extraFees = Math.max(0, breakdown.grossTotal - breakdown.baseTuition);

  const showSecond = breakdown.installments.second > 0 || breakdown.installments.third > 0;
  const showThird = breakdown.installments.third > 0;

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div>
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-accent mb-2">
          <Wallet className="w-3.5 h-3.5" /> SEU Billing &amp; 40% / 30% / 30% Installments
        </span>
        <h1 className="text-2xl sm:text-4xl font-bold">Tuition &amp; Waiver Calculator</h1>
        <p className="text-sm text-text-secondary mt-1">
          Calculate semester tuition, waiver savings (applied to base tuition only), and your
          3-installment payment schedule.
        </p>
      </div>

      {/* Program Quick Presets */}
      <div className="flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => {
              setPerCreditFee(String(p.perCredit));
              setLabFee(String(p.lab));
            }}
            className="px-3 py-1.5 rounded-xl border border-border bg-bg-card text-xs text-text-secondary hover:text-text-primary hover:border-accent/40 transition-colors"
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
        {/* Inputs */}
        <div className="lg:col-span-3 min-w-0 glass-card p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="block">
              <span className="text-xs text-text-muted">Per-Credit Tuition Fee (BDT ৳)</span>
              <input
                type="number"
                min="0"
                step="50"
                value={perCreditFee}
                onChange={(e) => setPerCreditFee(e.target.value)}
                className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2.5 text-sm font-semibold text-text-primary focus:outline-none focus:border-accent"
              />
            </label>
            <label className="block">
              <span className="text-xs text-text-muted">Registered Credits</span>
              <input
                type="number"
                min="0"
                step="0.5"
                value={totalCredits}
                onChange={(e) => setTotalCredits(e.target.value)}
                className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2.5 text-sm font-semibold text-text-primary focus:outline-none focus:border-accent"
              />
            </label>
            <label className="block">
              <span className="text-xs text-text-muted">Lab / Semester Fee (BDT ৳, not waived)</span>
              <input
                type="number"
                min="0"
                step="100"
                value={labFee}
                onChange={(e) => setLabFee(e.target.value)}
                className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2.5 text-sm font-semibold text-text-primary focus:outline-none focus:border-accent"
              />
            </label>
            <label className="block">
              <span className="text-xs text-text-muted">Tuition Waiver (%)</span>
              <input
                type="number"
                min="0"
                max="100"
                step="1"
                value={waiverPercent}
                onChange={(e) => setWaiverPercent(e.target.value)}
                className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2.5 text-sm font-semibold text-text-primary focus:outline-none focus:border-accent"
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {WAIVER_QUICK.map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setWaiverPercent(String(w))}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                  waiverPercent.trim() !== "" && Number(waiverPercent) === w
                    ? "bg-accent/15 border-accent text-accent"
                    : "border-border text-text-muted hover:text-text-primary"
                }`}
              >
                {w}%
              </button>
            ))}
          </div>
          {waiverPercent.trim() !== "" && (Number(waiverPercent) < 0 || Number(waiverPercent) > 100) && (
            <p className="text-[11px] text-warning">
              Waiver percentage is clamped between 0% and 100% (using {clampedWaiver}%).
            </p>
          )}

          {/* Bus Fee Toggle */}
          <div className="p-3.5 rounded-xl bg-bg-dark/50 border border-border space-y-2.5">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="flex items-center gap-2 text-xs font-medium text-text-primary min-w-0">
                <Bus className="w-4 h-4 text-accent flex-shrink-0" /> Include Semester Bus Transport Fee
              </span>
              <input
                type="checkbox"
                checked={busEnabled}
                onChange={(e) => setBusEnabled(e.target.checked)}
                className="w-4 h-4 accent-amber-500 flex-shrink-0"
              />
            </label>
            {busEnabled && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-text-muted flex-shrink-0">Bus Fee (৳):</span>
                <input
                  type="number"
                  min="0"
                  step="100"
                  value={busFee}
                  onChange={(e) => setBusFee(e.target.value)}
                  className="w-28 sm:w-32 rounded-lg bg-bg-card border border-border px-2.5 py-1.5 text-xs font-mono text-text-primary focus:outline-none focus:border-accent"
                />
                <span className="text-[11px] text-text-muted">(Not covered by waiver)</span>
              </div>
            )}
          </div>

          {!breakdown.waiverEligible && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-warning/10 border border-warning/30 text-xs text-warning">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>
                <strong>SEU Waiver Policy Reminder:</strong> Most SEU merit waivers require taking
                at least <strong>12 credits</strong> per semester to stay active. The estimate on
                the right shows the hypothetical total if the waiver applies.
              </span>
            </div>
          )}
        </div>

        {/* Summary & Installments */}
        <div className="lg:col-span-2 min-w-0 space-y-4">
          <div className="glass-card p-5 space-y-3">
            <p className="text-xs uppercase tracking-wider text-text-muted font-semibold">
              Total Payable This Semester
            </p>
            <p className="text-2xl min-[360px]:text-3xl sm:text-4xl font-bold font-mono tabular-nums gradient-text break-all">
              {formatBdt(breakdown.netTotal)}
            </p>
            <div className="space-y-1.5 pt-2 border-t border-border text-xs tabular-nums">
              <div className="flex justify-between gap-2 text-text-secondary">
                <span>Base Tuition</span>
                <span className="font-mono flex-shrink-0 whitespace-nowrap">{formatBdt(breakdown.baseTuition)}</span>
              </div>
              <div className="flex justify-between gap-2 text-success">
                <span>Waiver Savings ({clampedWaiver}%)</span>
                <span className="font-mono flex-shrink-0 whitespace-nowrap">-{formatBdt(breakdown.waiverDiscount)}</span>
              </div>
              <div className="flex justify-between gap-2 text-text-secondary">
                <span>Lab &amp; Extra Fees</span>
                <span className="font-mono flex-shrink-0 whitespace-nowrap">{formatBdt(extraFees)}</span>
              </div>
            </div>
          </div>

          <div className="glass-card p-5 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-text-muted">
              Installment Breakdown
            </h3>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-bg-dark/60 border border-border">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-text-primary">1st Installment</p>
                  <p className="text-[11px] text-text-muted">Up to 40% of gross bill</p>
                </div>
                <span className="font-mono font-bold text-accent text-sm flex-shrink-0 whitespace-nowrap">
                  {formatBdt(breakdown.installments.first)}
                </span>
              </div>
              {showSecond && (
                <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-bg-dark/60 border border-border">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-text-primary">2nd Installment</p>
                    <p className="text-[11px] text-text-muted">Up to 30% of gross bill</p>
                  </div>
                  <span className="font-mono font-bold text-text-primary text-sm flex-shrink-0 whitespace-nowrap">
                    {formatBdt(breakdown.installments.second)}
                  </span>
                </div>
              )}
              {showThird && (
                <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-bg-dark/60 border border-border">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-text-primary">3rd Installment</p>
                    <p className="text-[11px] text-text-muted">Remaining balance</p>
                  </div>
                  <span className="font-mono font-bold text-text-primary text-sm flex-shrink-0 whitespace-nowrap">
                    {formatBdt(breakdown.installments.third)}
                  </span>
                </div>
              )}
            </div>
            <p className="text-[11px] text-text-muted flex items-start gap-1.5 pt-1">
              <Info className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
              At SEU, installment ceilings (40% / 30%) are calculated against the gross bill before
              waivers—so waivers reduce your later installments first.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
