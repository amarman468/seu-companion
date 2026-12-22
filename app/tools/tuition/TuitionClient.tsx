"use client";

import { useMemo, useState } from "react";
import {
  Wallet,
  AlertCircle,
  Info,
  Bus,
  CheckCircle2,
  ExternalLink,
  Award,
  Calculator,
  Receipt,
} from "lucide-react";
import { toast } from "sonner";
import { calculateSeuTuition } from "@/lib/academic-tools";
import type { OfficialProgramTuition, OfficialSeuTuitionPayload } from "@/lib/seu-live-sync";
import { usePageOverride } from "@/components/studio/StudioContext";
import {
  StudioPageHeader,
  StudioStatCard,
  StudioSection,
} from "@/components/studio/StudioUI";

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
  const page = usePageOverride("/tools/tuition");
  const isReadOnly = page.isReadOnlyForUser;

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
    if (isReadOnly) return;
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
    if (isReadOnly) return;
    const matching = tuitionData.programs.filter((p) => p.level === lvl);
    if (matching.length > 0 && !matching.some((p) => p.id === selectedProgramId)) {
      applyProgram(matching[0]);
    }
  };

  return (
    <div className="space-y-5 max-w-5xl mx-auto">
      <StudioPageHeader
        routePath="/tools/tuition"
        icon={<Wallet className="w-5 h-5" />}
        iconAccent="from-sky-400 to-blue-500"
        title="Tuition & Waiver Calculator"
        subtitle="Official per-credit rates across all Southeast University programs, merit waiver savings (applied to base tuition only), and 40% / 30% / 30% installment schedule."
        badge={
          <span className="studio-pill font-mono tabular-nums">
            {tuitionData.programs.length} Programs
          </span>
        }
        actions={
          <a
            href={tuitionData.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500/12 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-xs font-semibold hover:bg-emerald-500/20 transition-colors duration-150 whitespace-nowrap"
          >
            <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
            {tuitionData.isLive
              ? "Live from seu.edu.bd"
              : tuitionData.dataSource === "database" || tuitionData.dataSource === "snapshot"
                ? "Synced from seu.edu.bd"
                : "Verified Official Rates"}
            <ExternalLink className="w-3 h-3 flex-shrink-0" />
          </a>
        }
      />

      {/* Executive Summary Stat Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StudioStatCard
          icon={<Wallet className="w-5 h-5" />}
          iconClassName="bg-amber-500/15 text-amber-600 dark:text-amber-400"
          label="Net Payable"
          value={<span className="gradient-text">{formatBdtWhole(breakdown.netTotal)}</span>}
          hint="After waiver + extra fees"
        />
        <StudioStatCard
          icon={<Calculator className="w-5 h-5" />}
          iconClassName="bg-sky-500/15 text-sky-700 dark:text-sky-400"
          label="Base Tuition"
          value={formatBdtWhole(breakdown.baseTuition)}
          hint={`${creditsNum} cr × ${formatBdtWhole(parseFloat(perCreditFee) || 0)}`}
        />
        <StudioStatCard
          icon={<Award className="w-5 h-5" />}
          iconClassName="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
          label="Waiver Savings"
          value={
            <span className="text-emerald-700 dark:text-emerald-400">
              -{formatBdtWhole(breakdown.waiverDiscount)}
            </span>
          }
          hint={`${clampedWaiver}% off base tuition`}
        />
        <StudioStatCard
          icon={<Receipt className="w-5 h-5" />}
          iconClassName="bg-violet-500/15 text-violet-700 dark:text-violet-400"
          label="1st Installment"
          value={formatBdtWhole(breakdown.installments.first)}
          hint="Up to 40% of gross bill"
        />
      </div>

      {/* Program Quick Presets (Synced from seu.edu.bd/tuitions-fees) */}
      <StudioSection
        title="Official SEU Program Presets"
        subtitle="Select your department to autofill verified per-credit tuition & semester lab fees"
        actions={
          <div className="inline-flex rounded-xl border border-border/80 bg-bg-input p-1 gap-0.5">
            {(["Undergraduate", "Graduate"] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => handleLevelSwitch(lvl)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors duration-150 ${
                  presetLevel === lvl
                    ? "bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950"
                    : "text-text-muted hover:text-text-primary"
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>
        }
        bodyClassName="p-4 sm:p-5 space-y-3.5"
      >
        <div className="flex flex-wrap gap-2">
          {visiblePresets.map((p) => {
            const active = selectedProgramId === p.id;
            return (
              <button
                key={`${p.id}-${p.programName}`}
                type="button"
                disabled={isReadOnly}
                onClick={() => applyProgram(p)}
                className={`px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors duration-150 disabled:opacity-55 ${
                  active
                    ? "bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 border-amber-400 font-bold shadow-sm"
                    : "border-border bg-bg-card text-text-secondary hover:text-text-primary hover:border-border-hover"
                }`}
              >
                {p.shortLabel}{" "}
                <span className={`font-mono tabular-nums ${active ? "opacity-80" : "text-text-muted"}`}>
                  ({formatBdtWhole(p.perCreditFee)}/cr)
                </span>
              </button>
            );
          })}
        </div>

        {selectedProgram && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-3.5 py-2.5 rounded-xl bg-bg-sidebar/50 border border-border/80 text-xs text-text-muted">
            <span className="font-semibold text-text-primary">{selectedProgram.programName}</span>
            <span className="font-mono tabular-nums">
              Total Credits: <strong className="text-text-secondary">{selectedProgram.totalCredits}</strong>
            </span>
            <span className="font-mono tabular-nums">
              Approx. Degree Total:{" "}
              <strong className="text-text-secondary">
                {formatBdtWhole(selectedProgram.approxTotalCost)}
              </strong>
            </span>
            {selectedProgram.labFee > 0 && (
              <span className="font-mono tabular-nums">
                Total Lab Fee:{" "}
                <strong className="text-text-secondary">
                  {formatBdtWhole(selectedProgram.labFee)}
                </strong>
              </span>
            )}
          </div>
        )}
      </StudioSection>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 sm:gap-5">
        {/* Inputs */}
        <StudioSection
          title="Semester Fee Inputs"
          subtitle="Edit any rate manually to match batch-specific UMS billing ledgers"
          className="lg:col-span-3 min-w-0"
          bodyClassName="p-4 sm:p-5 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="block">
              <span className="text-xs font-medium text-text-secondary">
                Per-Credit Tuition Fee (BDT ৳)
              </span>
              <input
                type="number"
                min="0"
                step="50"
                disabled={isReadOnly}
                value={perCreditFee}
                onChange={(e) => setPerCreditFee(e.target.value)}
                className="studio-input mt-1.5 w-full px-3.5 py-2.5 text-base sm:text-sm font-mono font-semibold tabular-nums disabled:opacity-55"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-text-secondary">Registered Credits</span>
              <input
                type="number"
                min="0"
                step="0.5"
                disabled={isReadOnly}
                value={totalCredits}
                onChange={(e) => setTotalCredits(e.target.value)}
                className="studio-input mt-1.5 w-full px-3.5 py-2.5 text-base sm:text-sm font-mono font-semibold tabular-nums disabled:opacity-55"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-text-secondary">
                Lab / Activity Fee (BDT ৳, not waived)
              </span>
              <input
                type="number"
                min="0"
                step="100"
                disabled={isReadOnly}
                value={labFee}
                onChange={(e) => setLabFee(e.target.value)}
                className="studio-input mt-1.5 w-full px-3.5 py-2.5 text-base sm:text-sm font-mono font-semibold tabular-nums disabled:opacity-55"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-text-secondary">Tuition Waiver (%)</span>
              <input
                type="number"
                min="0"
                max="100"
                step="1"
                disabled={isReadOnly}
                value={waiverPercent}
                onChange={(e) => setWaiverPercent(e.target.value)}
                className="studio-input mt-1.5 w-full px-3.5 py-2.5 text-base sm:text-sm font-mono font-semibold tabular-nums disabled:opacity-55"
              />
            </label>
          </div>

          <div className="space-y-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
              Quick Waiver Presets
            </span>
            <div className="flex flex-wrap gap-1.5">
              {WAIVER_QUICK.map((w) => {
                const active = waiverPercent.trim() !== "" && Number(waiverPercent) === w;
                return (
                  <button
                    key={w}
                    type="button"
                    disabled={isReadOnly}
                    onClick={() => setWaiverPercent(String(w))}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-mono font-semibold tabular-nums border transition-colors duration-150 disabled:opacity-45 ${
                      active
                        ? "bg-accent/15 border-accent/50 text-accent"
                        : "bg-bg-card border-border text-text-muted hover:text-text-primary hover:border-border-hover"
                    }`}
                  >
                    {w}%
                  </button>
                );
              })}
            </div>
          </div>

          {waiverPercent.trim() !== "" &&
            (Number(waiverPercent) < 0 || Number(waiverPercent) > 100) && (
              <p className="text-xs text-amber-700 dark:text-amber-300">
                Waiver percentage is clamped between 0% and 100% (using {clampedWaiver}%).
              </p>
            )}

          {/* Bus Fee Toggle */}
          <div className="p-3.5 rounded-xl bg-bg-sidebar/50 border border-border/80 space-y-2.5">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="flex items-center gap-2 text-xs font-semibold text-text-primary min-w-0">
                <Bus className="w-4 h-4 text-accent flex-shrink-0" /> Include Semester Bus Transport
                Fee
              </span>
              <input
                type="checkbox"
                disabled={isReadOnly}
                checked={busEnabled}
                onChange={(e) => setBusEnabled(e.target.checked)}
                className="w-4 h-4 accent-amber-500 flex-shrink-0"
              />
            </label>
            {busEnabled && (
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <span className="text-xs text-text-muted flex-shrink-0">Bus Fee (৳):</span>
                <input
                  type="number"
                  min="0"
                  step="100"
                  disabled={isReadOnly}
                  value={busFee}
                  onChange={(e) => setBusFee(e.target.value)}
                  className="studio-input w-28 sm:w-32 px-2.5 py-1.5 text-base sm:text-xs font-mono tabular-nums disabled:opacity-55"
                />
                <span className="text-[11px] text-text-muted">(Not covered by waiver)</span>
              </div>
            )}
          </div>

          {waiverCreditWarning && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-700 dark:text-amber-300">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span className="leading-relaxed">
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
        </StudioSection>

        {/* Summary & Installments */}
        <div className="lg:col-span-2 min-w-0 space-y-4">
          <StudioSection
            title="Total Payable This Semester"
            bodyClassName="p-4 sm:p-5 space-y-3.5"
          >
            <p className="text-2xl min-[360px]:text-3xl sm:text-4xl font-bold font-mono tabular-nums gradient-text break-all">
              {formatBdt(breakdown.netTotal)}
            </p>
            <div className="space-y-2 pt-3 border-t border-border/80 text-xs tabular-nums">
              <div className="flex justify-between gap-2 text-text-secondary">
                <span>Base Tuition</span>
                <span className="font-mono font-semibold text-text-primary flex-shrink-0 whitespace-nowrap">
                  {formatBdt(breakdown.baseTuition)}
                </span>
              </div>
              <div className="flex justify-between gap-2 text-emerald-700 dark:text-emerald-400">
                <span>Waiver Savings ({clampedWaiver}%)</span>
                <span className="font-mono font-semibold flex-shrink-0 whitespace-nowrap">
                  -{formatBdt(breakdown.waiverDiscount)}
                </span>
              </div>
              <div className="flex justify-between gap-2 text-text-secondary">
                <span>Lab &amp; Extra Fees</span>
                <span className="font-mono font-semibold text-text-primary flex-shrink-0 whitespace-nowrap">
                  {formatBdt(extraFees)}
                </span>
              </div>
            </div>
          </StudioSection>

          <StudioSection
            title="Installment Breakdown"
            subtitle="40% / 30% / 30% official schedule"
            bodyClassName="p-4 sm:p-5 space-y-2.5"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-bg-sidebar/50 border border-border/80">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-6 h-6 rounded-lg bg-accent/15 text-accent font-mono text-xs font-bold flex items-center justify-center flex-shrink-0">
                    1
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-text-primary">1st Installment</p>
                    <p className="text-[11px] text-text-muted">Up to 40% of gross bill</p>
                  </div>
                </div>
                <span className="font-mono font-bold tabular-nums text-accent text-sm flex-shrink-0 whitespace-nowrap">
                  {formatBdt(breakdown.installments.first)}
                </span>
              </div>
              {showSecond && (
                <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-bg-sidebar/50 border border-border/80">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded-lg bg-bg-card border border-border text-text-secondary font-mono text-xs font-bold flex items-center justify-center flex-shrink-0">
                      2
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-text-primary">2nd Installment</p>
                      <p className="text-[11px] text-text-muted">Up to 30% of gross bill</p>
                    </div>
                  </div>
                  <span className="font-mono font-bold tabular-nums text-text-primary text-sm flex-shrink-0 whitespace-nowrap">
                    {formatBdt(breakdown.installments.second)}
                  </span>
                </div>
              )}
              {showThird && (
                <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-bg-sidebar/50 border border-border/80">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded-lg bg-bg-card border border-border text-text-secondary font-mono text-xs font-bold flex items-center justify-center flex-shrink-0">
                      3
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-text-primary">3rd Installment</p>
                      <p className="text-[11px] text-text-muted">Remaining balance</p>
                    </div>
                  </div>
                  <span className="font-mono font-bold tabular-nums text-text-primary text-sm flex-shrink-0 whitespace-nowrap">
                    {formatBdt(breakdown.installments.third)}
                  </span>
                </div>
              )}
            </div>
            <p className="text-[11px] text-text-muted flex items-start gap-1.5 pt-1 leading-relaxed">
              <Info className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
              At SEU, installment ceilings (40% / 30%) are calculated against the gross bill before
              waivers—so waivers reduce your later installments first.
            </p>
          </StudioSection>
        </div>
      </div>

      {/* Official SEU Scholarship & Admission Fee Reference (Auto-Synced) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5">
        <StudioSection
          title="Official SEU Merit & Admission Waiver Slabs"
          subtitle="Tap any waiver slab below to test it immediately in the calculator"
          className="lg:col-span-2"
          actions={
            <a
              href={tuitionData.waiverSourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline whitespace-nowrap"
            >
              View on seu.edu.bd <ExternalLink className="w-3 h-3" />
            </a>
          }
          bodyClassName="p-4 sm:p-5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {tuitionData.waiverSlabs.slice(0, 10).map((slab, idx) => {
              const allPcts = [...slab.waiver.matchAll(/\d+/g)].map((m) => Number(m[0]));
              const maxPct = allPcts.length > 0 ? Math.max(...allPcts) : null;
              const pctVal =
                maxPct !== null && Number.isFinite(maxPct)
                  ? String(Math.min(100, maxPct))
                  : null;
              return (
                <button
                  key={`${slab.group}-${slab.criteria}-${idx}`}
                  type="button"
                  disabled={isReadOnly}
                  onClick={() => {
                    if (pctVal) {
                      setWaiverPercent(pctVal);
                      toast.success(`Applied ${pctVal}% waiver (${slab.group})`);
                    }
                  }}
                  className="text-left p-3.5 rounded-xl bg-bg-sidebar/50 border border-border/80 hover:border-accent/50 transition-colors duration-150 disabled:opacity-55"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
                      {slab.group}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/12 border border-emerald-500/25 text-emerald-700 dark:text-emerald-400 text-xs font-mono font-bold tabular-nums">
                      {slab.waiver}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-text-primary mt-1.5">{slab.criteria}</p>
                  <p className="text-[11px] text-text-muted mt-0.5 line-clamp-2 leading-relaxed">
                    {slab.requirement}
                  </p>
                </button>
              );
            })}
          </div>
        </StudioSection>

        <StudioSection
          title="One-Time Admission Fees"
          subtitle="Verified official intake charges"
          bodyClassName="p-4 sm:p-5 space-y-3"
        >
          <div className="space-y-2">
            {tuitionData.admissionFees.map((fee) => (
              <div
                key={fee.label}
                className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-bg-sidebar/50 border border-border/80 text-xs"
              >
                <span className="text-text-secondary">{fee.label}</span>
                <span className="font-mono font-bold tabular-nums text-text-primary whitespace-nowrap">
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
        </StudioSection>
      </div>
    </div>
  );
}
