"use client";

import { useMemo, useState } from "react";
import { Wallet, AlertCircle, Info, Bus, CheckCircle2, ExternalLink, Award } from "lucide-react";
import { toast } from "sonner";
import { calculateSeuTuition } from "@/lib/academic-tools";
import type { OfficialProgramTuition, OfficialSeuTuitionPayload } from "@/lib/seu-live-sync";

const WAIVER_QUICK = [0, 10, 20, 25, 30, 40, 50, 75, 100];

function formatBdt(amount: number): string {
  return `৳${new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount)}`;
}

function formatBdtWhole(amount: number): string {
  return `৳${new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 0,
  }).format(amount)}`;
}

export function TuitionClient({ tuitionData }: { tuitionData: OfficialSeuTuitionPayload }) {
  const defaultProgram = tuitionData.programs[0];
  const [selectedProgramId, setSelectedProgramId] = useState<string>(defaultProgram?.id ?? "cse");
  const [presetLevel, setPresetLevel] = useState<"Undergraduate" | "Graduate">("Undergraduate");
  const [perCreditFee, setPerCreditFee] = useState(
    String(defaultProgram?.perCreditFee ?? 5500)
  );
  const [totalCredits, setTotalCredits] = useState("12");
  const [labFee, setLabFee] = useState(String(defaultProgram?.suggestedSemesterLab ?? 5600));
  const [waiverPercent, setWaiverPercent] = useState("25");
  const [busEnabled, setBusEnabled] = useState(false);
  const [busFee, setBusFee] = useState("3600");

  const visiblePresets = useMemo(
    () => tuitionData.programs.filter((p) => p.level === presetLevel),
    [tuitionData.programs, presetLevel]
  );

  const selectedProgram: OfficialProgramTuition | undefined = useMemo(
    () => tuitionData.programs.find((p) => p.id === selectedProgramId),
    [tuitionData.programs, selectedProgramId]
  );

  const isBiSemesterProgram = selectedProgramId === "phr" || selectedProgramId === "law";
  const isGraduateProgram = selectedProgram?.level === "Graduate";
  const minCreditsForWaiver = isBiSemesterProgram ? 18 : isGraduateProgram ? 6 : 12;

  const breakdown = calculateSeuTuition({
    perCreditFee: parseFloat(perCreditFee) || 0,
    totalCredits: parseFloat(totalCredits) || 0,
    labFee: parseFloat(labFee) || 0,
    waiverPercent: parseFloat(waiverPercent) || 0,
    busFee: busEnabled ? parseFloat(busFee) || 0 : 0,
    minCreditsForWaiver,
  });

  const clampedWaiver = Math.max(0, Math.min(100, parseFloat(waiverPercent) || 0));
  const extraFees = Math.max(0, breakdown.grossTotal - breakdown.baseTuition);
  const creditsNum = parseFloat(totalCredits) || 0;
  const waiverCreditWarning = !breakdown.waiverEligible && creditsNum > 0;

  const showSecond = breakdown.installments.second > 0 || breakdown.installments.third > 0;
  const showThird = breakdown.installments.third > 0;

  const applyProgram = (prog: OfficialProgramTuition) => {
    setSelectedProgramId(prog.id);
    setPerCreditFee(String(prog.perCreditFee));
    setLabFee(String(prog.suggestedSemesterLab));
    if (prog.id === "phr" || prog.id === "law") {
      if (creditsNum < 18) setTotalCredits("18");
    } else if (prog.level === "Graduate") {
      if (creditsNum === 18 || creditsNum === 12) setTotalCredits("9");
    } else if (creditsNum === 18 || creditsNum === 9) {
      setTotalCredits("12");
    }
  };

  const handleLevelSwitch = (lvl: "Undergraduate" | "Graduate") => {
    setPresetLevel(lvl);
    const matching = tuitionData.programs.filter((p) => p.level === lvl);
    if (matching.length > 0 && !matching.some((p) => p.id === selectedProgramId)) {
      applyProgram(matching[0]);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-accent mb-2">
            <Wallet className="w-3.5 h-3.5" /> SEU Official Tuition &amp; 40% / 30% / 30% Installments
          </span>
          <h1 className="text-2xl sm:text-4xl font-bold">Tuition &amp; Waiver Calculator</h1>
          <p className="text-sm text-text-secondary mt-1">
            Official per-credit rates across all Southeast University programs, merit waiver
            savings (applied to base tuition only), and 3-installment schedule.
          </p>
        </div>

        <a
          href={tuitionData.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-xs font-semibold self-start sm:self-auto whitespace-nowrap"
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          {tuitionData.isLive
            ? "Live from seu.edu.bd"
            : tuitionData.dataSource === "database" || tuitionData.dataSource === "snapshot"
              ? "Synced from seu.edu.bd"
              : "Verified Official Rates"}
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>

      {/* Program Quick Presets (Synced from seu.edu.bd/tuitions-fees) */}
      <div className="glass-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-text-muted">
            Select Official SEU Program ({tuitionData.programs.length} Programs)
          </p>
          <div className="inline-flex rounded-lg border border-border bg-bg-dark/60 p-0.5 gap-0.5">
            {(["Undergraduate", "Graduate"] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => handleLevelSwitch(lvl)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                  presetLevel === lvl
                    ? "bg-amber-400 text-slate-950"
                    : "text-text-muted hover:text-text-primary"
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {visiblePresets.map((p) => {
            const active = selectedProgramId === p.id;
            return (
              <button
                key={`${p.id}-${p.programName}`}
                type="button"
                onClick={() => applyProgram(p)}
                className={`px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors ${
                  active
                    ? "bg-amber-400 text-slate-950 border-amber-400 font-bold"
                    : "border-border bg-bg-card text-text-secondary hover:text-text-primary hover:border-accent/40"
                }`}
              >
                {p.shortLabel}{" "}
                <span className={active ? "opacity-80" : "text-text-muted"}>
                  ({formatBdtWhole(p.perCreditFee)}/cr)
                </span>
              </button>
            );
          })}
        </div>

        {selectedProgram && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-2 border-t border-border/60 text-[11px] text-text-muted">
            <span className="font-semibold text-text-primary">{selectedProgram.programName}</span>
            <span>Total Credits: {selectedProgram.totalCredits}</span>
            <span>Degree Approx. Total: {formatBdtWhole(selectedProgram.approxTotalCost)}</span>
            {selectedProgram.labFee > 0 && (
              <span>Total Lab Fee: {formatBdtWhole(selectedProgram.labFee)}</span>
            )}
          </div>
        )}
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
              <span className="text-xs text-text-muted">
                Lab / Activity Fee (BDT ৳, not waived)
              </span>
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
          {waiverPercent.trim() !== "" &&
            (Number(waiverPercent) < 0 || Number(waiverPercent) > 100) && (
              <p className="text-[11px] text-warning">
                Waiver percentage is clamped between 0% and 100% (using {clampedWaiver}%).
              </p>
            )}

          {/* Bus Fee Toggle */}
          <div className="p-3.5 rounded-xl bg-bg-dark/50 border border-border space-y-2.5">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="flex items-center gap-2 text-xs font-medium text-text-primary min-w-0">
                <Bus className="w-4 h-4 text-accent flex-shrink-0" /> Include Semester Bus Transport
                Fee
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

          {waiverCreditWarning && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-warning/10 border border-warning/30 text-xs text-warning">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>
                <strong>SEU Waiver Policy Reminder:</strong>{" "}
                {isBiSemesterProgram
                  ? "B.Pharm & LL.B. merit waivers require at least 18 credits per bi-semester."
                  : isGraduateProgram
                    ? "Graduate merit waivers generally require at least 6 credits per semester."
                    : "Trimester merit waivers require at least 12 credits per semester."}{" "}
                The estimate in the summary assumes the waiver applies.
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
                <span className="font-mono flex-shrink-0 whitespace-nowrap">
                  {formatBdt(breakdown.baseTuition)}
                </span>
              </div>
              <div className="flex justify-between gap-2 text-success">
                <span>Waiver Savings ({clampedWaiver}%)</span>
                <span className="font-mono flex-shrink-0 whitespace-nowrap">
                  -{formatBdt(breakdown.waiverDiscount)}
                </span>
              </div>
              <div className="flex justify-between gap-2 text-text-secondary">
                <span>Lab &amp; Extra Fees</span>
                <span className="font-mono flex-shrink-0 whitespace-nowrap">
                  {formatBdt(extraFees)}
                </span>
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

      {/* Official SEU Scholarship & Admission Fee Reference (Auto-Synced) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 glass-card p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-text-primary flex items-center gap-1.5">
              <Award className="w-4 h-4 text-accent" />
              Official SEU Merit &amp; Admission Waiver Slabs
            </h2>
            <a
              href={tuitionData.waiverSourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent hover:underline"
            >
              View on seu.edu.bd <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          <p className="text-xs text-text-muted">
            Click any waiver slab below to test it immediately in the calculator above.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {tuitionData.waiverSlabs.slice(0, 10).map((slab, idx) => {
              const allPcts = [...slab.waiver.matchAll(/\d+/g)].map((m) => Number(m[0]));
              const maxPct = allPcts.length > 0 ? Math.max(...allPcts) : null;
              const pctVal = maxPct !== null && Number.isFinite(maxPct) ? String(Math.min(100, maxPct)) : null;
              return (
                <button
                  key={`${slab.group}-${slab.criteria}-${idx}`}
                  type="button"
                  onClick={() => {
                    if (pctVal) {
                      setWaiverPercent(pctVal);
                      toast.success(`Applied ${pctVal}% waiver (${slab.group})`);
                    }
                  }}
                  className="text-left p-3 rounded-xl bg-bg-dark/50 border border-border hover:border-accent/50 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
                      {slab.group}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 text-xs font-mono font-bold">
                      {slab.waiver}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-text-primary mt-1">{slab.criteria}</p>
                  <p className="text-[11px] text-text-muted mt-0.5 line-clamp-2">
                    {slab.requirement}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="glass-card p-5 space-y-3">
          <h2 className="text-sm font-bold text-text-primary">One-Time Admission Fees</h2>
          <div className="space-y-2">
            {tuitionData.admissionFees.map((fee) => (
              <div
                key={fee.label}
                className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-bg-dark/50 border border-border text-xs"
              >
                <span className="text-text-secondary">{fee.label}</span>
                <span className="font-mono font-bold text-text-primary whitespace-nowrap">
                  {formatBdtWhole(fee.amount)}
                </span>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-text-muted leading-relaxed">
            Tuition rates, lab fees, and scholarship rules are automatically synced from{" "}
            <a
              href={tuitionData.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent underline"
            >
              seu.edu.bd/tuitions-fees
            </a>
            . Batch-specific legacy rates may differ slightly — edit any input manually to match
            your UMS billing ledger.
          </p>
        </div>
      </div>
    </div>
  );
}
