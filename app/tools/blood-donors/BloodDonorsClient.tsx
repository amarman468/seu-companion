"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import {
  Droplets,
  Search,
  Phone,
  ShieldCheck,
  HeartHandshake,
  AlertTriangle,
  X,
  Trash2,
  Loader2,
  Copy,
} from "lucide-react";
import { toast } from "sonner";
import { SEU_DEPARTMENTS } from "@/lib/constants";
import { acquireBodyScrollLock } from "@/lib/scroll-lock";
import { getDhakaIsoDate } from "@/lib/timezone";
import {
  getBloodDonors,
  getMyDonorProfile,
  upsertBloodDonor,
  removeMyDonorProfile,
  createPhoneChallenge,
  revealDonorPhone,
  type PublicBloodDonor,
} from "./actions";

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;

function groupBadgeClass(bg: string): string {
  if (bg.startsWith("AB"))
    return "bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/35";
  if (bg.startsWith("A"))
    return "bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/35";
  if (bg.startsWith("B"))
    return "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/35";
  return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35";
}

export function BloodDonorsClient({
  initialDonors,
  initialError = null,
}: {
  initialDonors: PublicBloodDonor[];
  initialError?: string | null;
}) {
  const { status } = useSession();
  const [donors, setDonors] = useState<PublicBloodDonor[]>(initialDonors);
  const [loadError, setLoadError] = useState<string | null>(initialError);
  const [selectedGroups, setSelectedGroups] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [onlyAvailable, setOnlyAvailable] = useState(true);
  const [visibleCount, setVisibleCount] = useState(9);
  const [maxDateIso, setMaxDateIso] = useState<string | undefined>(undefined);

  // Server-signed Privacy Math CAPTCHA state (raw phone NEVER sent before verification!)
  const [revealedPhones, setRevealedPhones] = useState<Record<string, string>>({});
  const [captchaDonor, setCaptchaDonor] = useState<PublicBloodDonor | null>(null);
  const [challengeQuestion, setChallengeQuestion] = useState("");
  const [challengeToken, setChallengeToken] = useState("");
  const [challengeLoading, setChallengeLoading] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [captchaInput, setCaptchaInput] = useState("");
  const [captchaErr, setCaptchaErr] = useState("");
  const challengeReqRef = useRef(0);

  // Donor registration modal
  const [formOpen, setFormOpen] = useState(false);
  const [confirmOptOut, setConfirmOptOut] = useState(false);
  const [hasProfile, setHasProfile] = useState(false);
  const [name, setName] = useState("");
  const [bloodGroup, setBloodGroup] = useState<(typeof BLOOD_GROUPS)[number]>("O+");
  const [phone, setPhone] = useState("");
  const [department, setDepartment] = useState("CSE");
  const [batch, setBatch] = useState("");
  const [lastDonateDate, setLastDonateDate] = useState("");
  const [isAvailable, setIsAvailable] = useState(true);
  const [formStatus, setFormStatus] = useState("");
  const [saving, setSaving] = useState(false);
  const [retrying, setRetrying] = useState(false);

  const closeCaptcha = () => {
    challengeReqRef.current++;
    setCaptchaDonor(null);
    setVerifying(false);
  };

  const closeFormModal = () => {
    setFormOpen(false);
    setConfirmOptOut(false);
    setFormStatus("");
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMaxDateIso(getDhakaIsoDate());
  }, []);

  useEffect(() => {
    if (!captchaDonor && !formOpen) return;
    const releaseLock = acquireBodyScrollLock();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (saving || verifying) return;
        challengeReqRef.current++;
        setCaptchaDonor(null);
        setVerifying(false);
        setFormOpen(false);
        setConfirmOptOut(false);
        setFormStatus("");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      releaseLock();
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [captchaDonor, formOpen, saving, verifying]);

  useEffect(() => {
    if (status !== "authenticated") return;
    getMyDonorProfile()
      .then((res) => {
        if (res.data) {
          setHasProfile(true);
          setName(res.data.name);
          setBloodGroup(res.data.bloodGroup as (typeof BLOOD_GROUPS)[number]);
          setPhone(res.data.phone);
          setDepartment(res.data.department || "CSE");
          setBatch(res.data.batch);
          setLastDonateDate(res.data.lastDonateDate);
          setIsAvailable(res.data.isAvailable);
        }
      })
      .catch(() => {});
  }, [status]);

  const toggleGroup = (g: string) => {
    setSelectedGroups((prev) => (prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g]));
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return donors.filter((d) => {
      if (onlyAvailable && (!d.isAvailable || !d.isEligibleByDate)) return false;
      if (selectedGroups.length > 0 && !selectedGroups.includes(d.bloodGroup)) return false;
      if (
        q &&
        !d.name.toLowerCase().includes(q) &&
        !(d.department || "").toLowerCase().includes(q) &&
        !(d.batch || "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [donors, selectedGroups, search, onlyAvailable]);

  const groupCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const g of BLOOD_GROUPS) map[g] = 0;
    for (const d of donors) {
      if (!onlyAvailable || (d.isAvailable && d.isEligibleByDate)) {
        map[d.bloodGroup] = (map[d.bloodGroup] || 0) + 1;
      }
    }
    return map;
  }, [donors, onlyAvailable]);

  const loadFreshChallenge = async (donorId: string, preserveError = false) => {
    const reqId = ++challengeReqRef.current;
    setChallengeLoading(true);
    if (!preserveError) setCaptchaErr("");
    setChallengeQuestion("");
    setChallengeToken("");
    try {
      const res = await createPhoneChallenge(donorId);
      if (reqId !== challengeReqRef.current) return;
      if (res.error || !res.question || !res.token) {
        setCaptchaErr(res.error || "Could not load verification check.");
      } else {
        setChallengeQuestion(res.question);
        setChallengeToken(res.token);
      }
    } catch {
      if (reqId !== challengeReqRef.current) return;
      setCaptchaErr("Network error loading check.");
    } finally {
      if (reqId === challengeReqRef.current) {
        setChallengeLoading(false);
      }
    }
  };

  const openCaptcha = (donor: PublicBloodDonor) => {
    setCaptchaDonor(donor);
    setCaptchaInput("");
    setCaptchaErr("");
    void loadFreshChallenge(donor.id);
  };

  const submitCaptcha = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!captchaDonor || !challengeToken) return;
    const numericAnswer = parseInt(captchaInput.trim(), 10);
    if (Number.isNaN(numericAnswer)) {
      setCaptchaErr("Please enter a valid number.");
      return;
    }
    const targetDonor = captchaDonor;
    const reqId = challengeReqRef.current;
    setVerifying(true);
    setCaptchaErr("");
    try {
      const res = await revealDonorPhone({
        donorId: targetDonor.id,
        token: challengeToken,
        answer: numericAnswer,
      });
      if (reqId !== challengeReqRef.current) return;
      if (res.phone) {
        setRevealedPhones((prev) => ({ ...prev, [targetDonor.id]: res.phone! }));
        closeCaptcha();
        toast.success(`Contact unlocked for ${targetDonor.name}`);
      } else {
        setVerifying(false);
        setCaptchaErr(res.error || "Incorrect answer. Try again.");
        setCaptchaInput("");
        if (res.retryable !== false) {
          await loadFreshChallenge(targetDonor.id, true);
        }
      }
    } catch {
      if (reqId !== challengeReqRef.current) return;
      setCaptchaErr("Network error verifying answer.");
    } finally {
      if (reqId === challengeReqRef.current) {
        setVerifying(false);
      }
    }
  };

  const handleSaveDonor = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormStatus("");
    try {
      const res = await upsertBloodDonor({
        name,
        bloodGroup,
        phone,
        department,
        batch,
        lastDonateDate,
        isAvailable,
      });
      if (res.error) {
        setFormStatus(res.error);
        toast.error(res.error);
      } else {
        setHasProfile(true);
        closeFormModal();
        toast.success("Donor profile saved. Thank you for volunteering.");
        const refreshed = await getBloodDonors();
        if (!refreshed.error || refreshed.data.length > 0) setDonors(refreshed.data);
        setLoadError(refreshed.error ?? null);
      }
    } catch {
      setFormStatus("Network error saving donor profile.");
      toast.error("Network error saving donor profile.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProfile = async () => {
    setSaving(true);
    try {
      const res = await removeMyDonorProfile();
      if (res.error) {
        setFormStatus(res.error);
        toast.error(res.error);
      } else {
        setHasProfile(false);
        closeFormModal();
        toast.info("Removed your donor profile from the directory.");
        const refreshed = await getBloodDonors();
        if (!refreshed.error || refreshed.data.length > 0) setDonors(refreshed.data);
        setLoadError(refreshed.error ?? null);
      }
    } catch {
      toast.error("Network error removing donor profile.");
    } finally {
      setSaving(false);
    }
  };

  const copyPhone = async (num: string) => {
    try {
      await navigator.clipboard.writeText(num);
      toast.success("Phone number copied!");
    } catch {
      toast.error("Could not copy number.");
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-danger mb-2">
            <Droplets className="w-3.5 h-3.5" /> SEU Community Emergency Network
          </span>
          <h1 className="text-2xl sm:text-4xl font-bold">SEU Blood Donor Directory</h1>
          <p className="text-sm text-text-secondary mt-1 max-w-2xl">
            Find eligible Southeast University donors by blood group. Phone numbers stay masked
            server-side until verified to block scraper harvesting.
          </p>
        </div>

        {status === "authenticated" ? (
          <button
            type="button"
            onClick={() => setFormOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-danger text-white text-xs font-semibold hover:opacity-90 self-start sm:self-auto flex-shrink-0 whitespace-nowrap"
          >
            <HeartHandshake className="w-4 h-4 flex-shrink-0" />
            {hasProfile ? "Update My Donor Profile" : "Register as a Donor"}
          </button>
        ) : (
          <Link
            href="/login?callbackUrl=%2Ftools%2Fblood-donors"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-danger/15 border border-danger/30 text-danger text-xs font-semibold hover:bg-danger/20 self-start sm:self-auto flex-shrink-0 whitespace-nowrap"
          >
            <HeartHandshake className="w-4 h-4 flex-shrink-0" /> Sign in to Volunteer as Donor
          </Link>
        )}
      </div>

      {/* Filters + Group Chips */}
      <div className="glass-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by donor name, department, or batch..."
              className="w-full rounded-xl bg-bg-dark/60 border border-border pl-9 pr-3 py-2 text-xs text-text-primary focus:outline-none focus:border-accent"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-text-secondary cursor-pointer sm:flex-shrink-0">
            <input
              type="checkbox"
              checked={onlyAvailable}
              onChange={(e) => setOnlyAvailable(e.target.checked)}
              className="accent-amber-500"
            />
            Ready to donate only (90+ days clear)
          </label>
        </div>

        <div className="flex flex-wrap gap-2">
          {BLOOD_GROUPS.map((g) => {
            const active = selectedGroups.includes(g);
            return (
              <button
                key={g}
                type="button"
                onClick={() => toggleGroup(g)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all ${
                  active
                    ? `${groupBadgeClass(g)} ring-2 ring-accent/40`
                    : "border-border bg-bg-dark/40 text-text-secondary hover:text-text-primary"
                }`}
              >
                {g}
                <span className="text-[10px] font-mono tabular-nums opacity-75">
                  ({groupCounts[g] || 0})
                </span>
              </button>
            );
          })}
          {selectedGroups.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedGroups([])}
              className="text-xs text-text-muted hover:text-text-primary px-2"
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {/* DB Load Error Banner */}
      {loadError && (
        <div
          role="alert"
          className="glass-card p-4 border-danger/30 bg-danger/10 flex flex-wrap items-center justify-between gap-3 text-xs text-danger"
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            {loadError}
          </span>
          <button
            type="button"
            disabled={retrying}
            onClick={async () => {
              setRetrying(true);
              try {
                const refreshed = await getBloodDonors();
                if (!refreshed.error || refreshed.data.length > 0) {
                  setDonors(refreshed.data);
                }
                setLoadError(refreshed.error ?? null);
                if (refreshed.error) {
                  toast.error(refreshed.error);
                }
              } catch {
                toast.error("Could not reload blood donors. Please try again.");
              } finally {
                setRetrying(false);
              }
            }}
            className="px-3 py-1.5 rounded-lg bg-bg-card border border-border text-text-primary font-semibold hover:border-accent disabled:opacity-50"
          >
            {retrying ? "Retrying..." : "Retry"}
          </button>
        </div>
      )}

      {/* Donor Cards */}
      {filtered.length === 0 ? (
        <div className="glass-card p-10 text-center space-y-2">
          <Droplets className="w-10 h-10 text-danger/60 mx-auto" />
          <h2 className="text-base font-semibold text-text-primary">No matching donors found</h2>
          <p className="text-xs text-text-secondary max-w-md mx-auto">
            {donors.length === 0
              ? "Be the first SEU student to volunteer in the SEU Companion Blood Bank!"
              : "Try clearing a blood group filter or unchecking available-only."}
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.slice(0, visibleCount).map((d) => {
              const revealedPhone = revealedPhones[d.id];
              const ready = d.isAvailable && d.isEligibleByDate;
              return (
                <div key={d.id} className="glass-card p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-text-primary truncate">{d.name}</h3>
                      <p className="text-xs text-text-muted">
                        {[d.department, d.batch ? `Batch ${d.batch}` : null]
                          .filter(Boolean)
                          .join(" · ") || "SEU Student"}
                      </p>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-lg border text-xs font-extrabold font-mono ${groupBadgeClass(
                        d.bloodGroup
                      )}`}
                    >
                      {d.bloodGroup}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[11px]">
                    <span
                      className={`px-2 py-0.5 rounded-full font-medium ${
                        ready ? "bg-success/15 text-success" : "bg-warning/15 text-warning"
                      }`}
                    >
                      {ready ? "Ready to donate" : "Resting / Unavailable"}
                    </span>
                    <span className="text-text-muted">
                      Last: {d.lastDonateDate || "Never recorded"}
                    </span>
                  </div>

                  {!d.isAvailable || !d.isEligibleByDate ? (
                    <div className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-xl border border-border bg-bg-dark/40 text-xs font-medium text-text-muted cursor-not-allowed">
                      <ShieldCheck className="w-3.5 h-3.5 opacity-60 flex-shrink-0" />
                      {!d.isAvailable
                        ? "Contact hidden (Unavailable)"
                        : "Resting (90-day cooldown)"}
                    </div>
                  ) : revealedPhone ? (
                    <div className="flex items-center gap-1.5 min-w-0">
                      <a
                        href={`tel:${revealedPhone.replace(/\s+/g, "")}`}
                        className="flex-1 min-w-0 inline-flex items-center justify-center gap-2 px-2.5 py-2 rounded-xl bg-success/15 border border-success/30 text-success text-xs font-mono font-bold hover:bg-success/20 truncate"
                      >
                        <Phone className="w-3.5 h-3.5 flex-shrink-0" />
                        <span className="truncate">{revealedPhone}</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => copyPhone(revealedPhone)}
                        aria-label={`Copy ${d.name}'s phone number`}
                        className="p-2 min-w-9 min-h-9 inline-flex items-center justify-center rounded-xl border border-border bg-bg-dark/60 text-text-muted hover:text-accent flex-shrink-0"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openCaptcha(d)}
                      className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-xl border border-border bg-bg-dark/60 text-xs font-medium text-text-primary hover:border-accent hover:text-accent transition-colors"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" /> Reveal {d.maskedPhone}
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {visibleCount < filtered.length && (
            <div className="text-center">
              <button
                type="button"
                onClick={() => setVisibleCount((n) => n + 9)}
                className="px-5 py-2.5 rounded-xl border border-border bg-bg-card text-xs font-semibold text-text-primary hover:border-accent"
              >
                Load More Donors ({filtered.length - visibleCount} more)
              </button>
            </div>
          )}
        </>
      )}

      {/* Emergency Notice */}
      <div className="p-4 rounded-2xl bg-danger/10 border border-danger/25 flex items-start gap-3 text-xs text-text-secondary">
        <AlertTriangle className="w-4.5 h-4.5 text-danger flex-shrink-0 mt-0.5" />
        <p>
          <strong className="text-text-primary">Emergency Notice:</strong> Always verify blood
          cross-matching at a licensed hospital or blood bank. Never pay brokers for voluntary
          student blood donations. National Emergency Hotline: <strong>999</strong>.
        </p>
      </div>

      {/* Server-Signed Math CAPTCHA Modal */}
      {captchaDonor && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Quick Human Verification"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
          onClick={() => {
            if (!verifying) closeCaptcha();
          }}
        >
          <form
            onSubmit={submitCaptcha}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm max-h-[90dvh] overflow-y-auto rounded-2xl bg-bg-card border border-border p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-text-primary">Quick Human Verification</h3>
              <button
                type="button"
                aria-label="Close verification modal"
                onClick={() => {
            if (!verifying) closeCaptcha();
          }}
                className="p-1 text-text-muted hover:text-text-primary"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-text-secondary">
              Solve this server-signed math check to unlock <strong>{captchaDonor.name}</strong>
              &apos;s phone number:
            </p>
            <div className="p-3 rounded-xl bg-bg-dark/60 border border-border text-center font-mono text-lg font-bold text-accent">
              {challengeLoading ? (
                <Loader2 className="w-5 h-5 animate-spin mx-auto" />
              ) : (
                `${challengeQuestion || "..."} = ?`
              )}
            </div>
            <input
              type="number"
              required
              autoFocus
              value={captchaInput}
              onChange={(e) => setCaptchaInput(e.target.value)}
              placeholder="Enter result"
              className="w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-sm text-text-primary text-center font-mono"
            />
            {captchaErr && <p className="text-xs text-danger text-center">{captchaErr}</p>}
            <button
              type="submit"
              disabled={verifying || challengeLoading || !challengeToken}
              className="w-full py-2.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold hover:bg-amber-300 disabled:opacity-50"
            >
              {verifying ? "Verifying..." : "Verify & Show Number"}
            </button>
          </form>
        </div>
      )}

      {/* Register/Update Donor Modal */}
      {formOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={hasProfile ? "Update Donor Profile" : "Volunteer as SEU Blood Donor"}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
          onClick={() => {
            if (!saving) closeFormModal();
          }}
        >
          <form
            onSubmit={handleSaveDonor}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl bg-bg-card border border-border p-5 space-y-3.5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-text-primary">
                {hasProfile ? "Update Donor Profile" : "Volunteer as SEU Blood Donor"}
              </h3>
              <button
                type="button"
                aria-label="Close donor form"
                onClick={() => {
            if (!saving) closeFormModal();
          }}
                className="p-1 text-text-muted hover:text-text-primary"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 min-[400px]:grid-cols-3 gap-2.5 items-end">
              <label className="min-[400px]:col-span-2 block min-w-0">
                <span className="text-xs text-text-muted">Full Name</span>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1 w-full min-w-0 rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-xs text-text-primary"
                />
              </label>
              <label className="block min-w-0">
                <span className="text-xs text-text-muted">Blood Group</span>
                <select
                  value={bloodGroup}
                  onChange={(e) => setBloodGroup(e.target.value as (typeof BLOOD_GROUPS)[number])}
                  className="mt-1 w-full min-w-0 rounded-xl bg-bg-dark/60 border border-border px-2.5 py-2 text-xs text-text-primary"
                >
                  {BLOOD_GROUPS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block">
              <span className="text-xs text-text-muted">Phone Number</span>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+8801XXXXXXXXX"
                className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-xs text-text-primary"
              />
            </label>

            <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2.5">
              <label className="block min-w-0">
                <span className="text-xs text-text-muted">Department</span>
                <select
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="mt-1 w-full min-w-0 rounded-xl bg-bg-dark/60 border border-border px-2.5 py-2 text-xs text-text-primary"
                >
                  {SEU_DEPARTMENTS.map((d) => (
                    <option key={d.code} value={d.code}>
                      {d.code}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block min-w-0">
                <span className="text-xs text-text-muted">Batch (Optional)</span>
                <input
                  type="text"
                  value={batch}
                  onChange={(e) => setBatch(e.target.value)}
                  placeholder="e.g. 64"
                  className="mt-1 w-full min-w-0 rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-xs text-text-primary"
                />
              </label>
            </div>

            <label className="block">
              <span className="text-xs text-text-muted">Last Donated Date (Optional)</span>
              <input
                type="date"
                max={maxDateIso}
                value={lastDonateDate}
                onChange={(e) => setLastDonateDate(e.target.value)}
                className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-xs text-text-primary"
              />
            </label>

            <label className="flex items-center gap-2 text-xs text-text-primary cursor-pointer">
              <input
                type="checkbox"
                checked={isAvailable}
                onChange={(e) => setIsAvailable(e.target.checked)}
                className="accent-amber-500"
              />
              Currently available to donate
            </label>

            {formStatus && <p className="text-xs text-danger">{formStatus}</p>}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              {hasProfile ? (
                confirmOptOut ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleDeleteProfile}
                      className="px-2.5 py-1.5 rounded-lg bg-danger text-white text-xs font-bold"
                    >
                      Confirm Opt Out
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setConfirmOptOut(false)}
                      className="px-2 py-1.5 text-xs text-text-muted hover:text-text-primary"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setConfirmOptOut(true)}
                    className="inline-flex items-center gap-1 text-xs text-danger hover:underline"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Opt out
                  </button>
                )
              ) : (
                <span />
              )}
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-danger text-white text-xs font-semibold disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save Profile"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
