"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import {
  Trophy,
  Search,
  ExternalLink,
  Plus,
  RefreshCw,
  Award,
  Flame,
  TrendingUp,
  TrendingDown,
  Minus,
  Unlink,
  Copy,
  ShieldCheck,
  AlertTriangle,
  Lock,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  StudioEmptyState,
  StudioPageHeader,
  StudioToolbar,
} from "@/components/studio/StudioUI";
import { usePageOverride } from "@/components/studio/StudioContext";
import {
  getCpLeaderboard,
  getMyCpProfile,
  linkCodeforcesHandle,
  removeMyCpProfile,
  type CfLeaderboardEntry,
} from "./actions";

function cfColor(rating: number): string {
  if (rating >= 2400) return "text-red-600 dark:text-red-500";
  if (rating >= 2100) return "text-orange-600 dark:text-orange-400";
  if (rating >= 1900) return "text-violet-600 dark:text-violet-400";
  if (rating >= 1600) return "text-blue-600 dark:text-blue-400";
  if (rating >= 1400) return "text-cyan-700 dark:text-cyan-400";
  if (rating >= 1200) return "text-emerald-700 dark:text-emerald-400";
  return "text-text-muted";
}

function cfTitle(rating: number): string {
  if (rating >= 3000) return "Legendary GM";
  if (rating >= 2600) return "Intl. GM";
  if (rating >= 2400) return "Grandmaster";
  if (rating >= 2300) return "Intl. Master";
  if (rating >= 2100) return "Master";
  if (rating >= 1900) return "Candidate Master";
  if (rating >= 1600) return "Expert";
  if (rating >= 1400) return "Specialist";
  if (rating >= 1200) return "Pupil";
  return rating > 0 ? "Newbie" : "Unrated";
}

function CoderAvatar({
  src,
  handle,
  size = "sm",
}: {
  src: string | null;
  handle: string;
  size?: "sm" | "lg";
}) {
  const [failed, setFailed] = useState(false);
  const dim = size === "lg" ? "w-9 h-9 sm:w-12 sm:h-12 text-xs sm:text-sm" : "w-8 h-8 text-xs";
  if (src && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={handle}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${dim} rounded-full object-cover border border-border/80 flex-shrink-0`}
      />
    );
  }
  return (
    <div
      className={`${dim} rounded-full bg-primary/15 text-accent font-mono font-bold flex items-center justify-center border border-border/80 flex-shrink-0`}
    >
      {handle.slice(0, 2).toUpperCase()}
    </div>
  );
}

export function CpLeaderboardClient({
  initialEntries,
  initialLastSyncedAt,
  initialStale,
  initialError = null,
}: {
  initialEntries: CfLeaderboardEntry[];
  initialLastSyncedAt: string | null;
  initialStale: boolean;
  initialError?: string | null;
}) {
  const { data: session, status } = useSession();
  const page = usePageOverride("/tools/cp-leaderboard");
  const isLocked = page.isReadOnlyForUser;

  const sessionUser = session?.user as { role?: string; hasActiveMembership?: boolean } | undefined;
  const userRole = sessionUser?.role;
  const hasActiveMembership = sessionUser?.hasActiveMembership === true;
  const isDriver = status === "authenticated" && userRole === "DRIVER";
  const canLinkHandle =
    status === "authenticated" &&
    (userRole === "ADMIN" || (userRole === "STUDENT" && hasActiveMembership));
  const isUnpaidStudent =
    status === "authenticated" && userRole === "STUDENT" && !hasActiveMembership;
  const canCheckMyProfile = canLinkHandle || isUnpaidStudent;
  const [entries, setEntries] = useState<CfLeaderboardEntry[]>(initialEntries);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(initialLastSyncedAt);
  const [stale, setStale] = useState(initialStale);
  const [loadError, setLoadError] = useState<string | null>(initialError);
  const [filterTab, setFilterTab] = useState<"all" | "active">("all");
  const [search, setSearch] = useState("");
  const [handle, setHandle] = useState("");
  const [batch, setBatch] = useState("");
  const [linkedHandle, setLinkedHandle] = useState<string | null>(null);
  const [verificationCode, setVerificationCode] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const fetchSeqRef = useRef(0);

  useEffect(() => {
    if (!canCheckMyProfile) return;
    getMyCpProfile()
      .then((res) => {
        if (res.verificationCode) setVerificationCode(res.verificationCode);
        if (res.data) {
          setLinkedHandle(res.data.handle);
          setHandle(res.data.handle);
          setBatch(res.data.batch || "");
        }
      })
      .catch(() => {});
  }, [canCheckMyProfile]);

  const activeCount = useMemo(() => entries.filter((e) => e.isActive).length, [entries]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((e) => {
      if (filterTab === "active" && !e.isActive) return false;
      if (!q) return true;
      return (
        e.handle.toLowerCase().includes(q) ||
        (e.displayName || "").toLowerCase().includes(q) ||
        (e.batch || "").toLowerCase().includes(q)
      );
    });
  }, [entries, search, filterTab]);

  const applyLeaderboardSnapshot = (
    reqId: number,
    refreshed: Awaited<ReturnType<typeof getCpLeaderboard>>
  ) => {
    if (reqId !== fetchSeqRef.current) return;
    if (!refreshed.error || refreshed.data.length > 0) {
      setEntries(refreshed.data);
      setLastSyncedAt(refreshed.lastSyncedAt);
    }
    setStale(refreshed.stale);
    setLoadError(refreshed.error ?? null);
  };

  const handleLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLocked) {
      toast.error("Leaderboard submissions are currently locked by Campus Admin.");
      return;
    }
    if (!handle.trim()) return;
    const reqId = ++fetchSeqRef.current;
    setSubmitting(true);
    try {
      const res = await linkCodeforcesHandle({ handle: handle.trim(), batch: batch.trim() });
      if (res.error) {
        toast.error(res.error);
      } else {
        setLinkedHandle(res.handle || handle.trim());
        toast.success(`Verified and linked Codeforces handle "${res.handle}".`);
        const refreshed = await getCpLeaderboard();
        applyLeaderboardSnapshot(reqId, refreshed);
      }
    } catch {
      toast.error("Network error while verifying Codeforces handle.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnlink = async () => {
    const reqId = ++fetchSeqRef.current;
    setSubmitting(true);
    try {
      const res = await removeMyCpProfile();
      if (res.error) {
        toast.error(res.error);
      } else {
        setLinkedHandle(null);
        setHandle("");
        setBatch("");
        toast.info("Unlinked your Codeforces profile.");
        const refreshed = await getCpLeaderboard();
        applyLeaderboardSnapshot(reqId, refreshed);
      }
    } catch {
      toast.error("Network error while unlinking Codeforces profile.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRefresh = async () => {
    const reqId = ++fetchSeqRef.current;
    setRefreshing(true);
    try {
      const refreshed = await getCpLeaderboard({ forceRefresh: true });
      if (reqId !== fetchSeqRef.current) return;
      applyLeaderboardSnapshot(reqId, refreshed);
      if (refreshed.error) {
        toast.info(refreshed.error);
      } else if (refreshed.stale) {
        toast.info("Showing cached Codeforces ratings while API recovers.");
      } else {
        toast.success("Synced live ratings from Codeforces.");
      }
    } catch {
      toast.error("Could not refresh ratings right now.");
    } finally {
      setRefreshing(false);
    }
  };

  const showPodium = !search.trim() && filterTab === "all" && filtered.length >= 3;
  const podiumOrder = showPodium ? [filtered[1], filtered[0], filtered[2]] : [];
  const tableRows = showPodium ? filtered.slice(3) : filtered;

  return (
    <div className="space-y-5 max-w-5xl mx-auto">
      <StudioPageHeader
        routePath="/tools/cp-leaderboard"
        icon={<Trophy className="w-5 h-5" />}
        iconAccent="from-amber-400 to-orange-500"
        title="SEU CP Leaderboard"
        subtitle="Track Southeast University competitive programmers ranked by Codeforces peak rating, current trend, and 90-day problem solving."
        badge={
          <span className="studio-pill font-mono tabular-nums">
            {entries.length} Coders
          </span>
        }
        statusPill={
          lastSyncedAt ? (
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold whitespace-nowrap ${
                stale
                  ? "border-warning/40 bg-warning/10 text-warning"
                  : "border-success/30 bg-success/10 text-success"
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${stale ? "bg-warning" : "bg-success"}`}
              />
              {stale ? "Cached" : "Live Synced"}
            </span>
          ) : undefined
        }
        actions={
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing || submitting}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-border bg-bg-card text-xs font-semibold text-text-primary hover:border-border-hover disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            Refresh Ratings
          </button>
        }
      />

      {/* Load Error Banner */}
      {loadError && entries.length === 0 && (
        <div
          role="alert"
          className="studio-card p-4 border-danger/30 bg-danger/10 flex flex-wrap items-center justify-between gap-3 text-xs text-danger"
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            {loadError}
          </span>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="px-3 py-1.5 rounded-lg bg-bg-card border border-border text-text-primary font-semibold hover:border-accent transition-colors"
          >
            Retry
          </button>
        </div>
      )}

      {/* Link Handle Card (hidden for DRIVER accounts) */}
      {!isDriver && (
        <div className="studio-card p-4 sm:p-5 space-y-3">
          {canLinkHandle ? (
            <>
              <form
                onSubmit={handleLink}
                className="flex flex-col md:flex-row gap-2.5 items-stretch md:items-center"
              >
                <input
                  type="text"
                  required
                  disabled={isLocked}
                  value={handle}
                  onChange={(e) => setHandle(e.target.value)}
                  placeholder="Your Codeforces handle (e.g. seu_coder)"
                  className="studio-input flex-1 min-w-0 px-3.5 py-2 text-base sm:text-xs font-mono disabled:opacity-60"
                />
                <input
                  type="text"
                  disabled={isLocked}
                  value={batch}
                  onChange={(e) => setBatch(e.target.value)}
                  placeholder="SEU Batch (optional)"
                  className="studio-input min-w-0 md:w-36 px-3 py-2 text-base sm:text-xs disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={submitting || isLocked}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold hover:opacity-95 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed flex-shrink-0 whitespace-nowrap"
                >
                  {isLocked ? (
                    <>
                      <Lock className="w-3.5 h-3.5" /> Read-Only
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5" />
                      {submitting ? "Verifying..." : linkedHandle ? "Update Handle" : "Verify & Join"}
                    </>
                  )}
                </button>
                {linkedHandle && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleUnlink}
                    title="Remove my handle from leaderboard"
                    className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl border border-danger/30 text-danger text-xs font-semibold hover:bg-danger/10 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex-shrink-0 whitespace-nowrap"
                  >
                    <Unlink className="w-3.5 h-3.5" /> Unlink
                  </button>
                )}
              </form>
              {verificationCode &&
                (!linkedHandle || linkedHandle.toLowerCase() !== handle.trim().toLowerCase()) && (
                  <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl bg-bg-sidebar/60 border border-border/80 px-3 py-2.5 text-[11px] text-text-secondary">
                    <div className="flex items-start gap-2 min-w-0 flex-1">
                      <ShieldCheck className="w-3.5 h-3.5 text-accent flex-shrink-0 mt-0.5" />
                      <p className="leading-relaxed">
                        To verify ownership, temporarily paste{" "}
                        <code className="px-1.5 py-0.5 rounded bg-bg-card border border-border/80 font-mono font-bold text-accent">
                          {verificationCode}
                        </code>{" "}
                        into your Codeforces First Name or Organization, click Verify &amp; Join, then
                        you can remove it.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (!navigator.clipboard) {
                          toast.error("Could not copy verification code.");
                          return;
                        }
                        navigator.clipboard
                          .writeText(verificationCode)
                          .then(() => toast.success("Verification code copied."))
                          .catch(() => toast.error("Could not copy verification code."));
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border bg-bg-card text-text-primary hover:border-border-hover font-semibold transition-colors flex-shrink-0 whitespace-nowrap"
                    >
                      <Copy className="w-3 h-3" /> Copy Code
                    </button>
                  </div>
                )}
            </>
          ) : isUnpaidStudent ? (
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
              <div className="space-y-1">
                <p className="text-text-secondary">
                  {linkedHandle ? (
                    <>
                      Your linked Codeforces handle is{" "}
                      <code className="px-1.5 py-0.5 rounded bg-bg-sidebar border border-border/80 font-mono font-bold text-text-primary">
                        {linkedHandle}
                      </code>
                      . You can unlink and remove it anytime, or renew your SEU Student Pass to update
                      it.
                    </>
                  ) : (
                    "Activate your SEU Student Pass to verify and link your Codeforces handle on the leaderboard."
                  )}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                {linkedHandle && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleUnlink}
                    className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl border border-danger/35 bg-danger/10 text-danger text-xs font-semibold hover:bg-danger/15 transition-colors disabled:opacity-50 whitespace-nowrap"
                  >
                    <Unlink className="w-3.5 h-3.5" />
                    {submitting ? "Removing..." : "Unlink Handle"}
                  </button>
                )}
                {isLocked ? (
                  <span className="studio-pill text-text-muted">
                    <Lock className="w-3 h-3" /> Read-Only
                  </span>
                ) : (
                  <Link
                    href="/activate?callbackUrl=%2Ftools%2Fcp-leaderboard"
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 font-bold hover:opacity-95 transition-opacity whitespace-nowrap"
                  >
                    Activate Student Pass
                  </Link>
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
              <span className="text-text-secondary">
                Are you an SEU competitive programmer? Sign in with your Student Pass to verify and
                link your Codeforces handle.
              </span>
              {isLocked ? (
                <span className="studio-pill text-text-muted">
                  <Lock className="w-3 h-3" /> Read-Only
                </span>
              ) : (
                <Link
                  href="/login?callbackUrl=%2Ftools%2Fcp-leaderboard"
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 font-bold hover:opacity-95 transition-opacity whitespace-nowrap"
                >
                  Sign In to Join
                </Link>
              )}
            </div>
          )}
        </div>
      )}

      {/* Top-3 Podium */}
      {showPodium && (
        <div className="grid grid-cols-3 gap-2 sm:gap-3.5 items-end pt-1">
          {podiumOrder.map((entry, idx) => {
            const place = idx === 1 ? 1 : idx === 0 ? 2 : 3;
            const ring =
              place === 1
                ? "border-amber-500/60 bg-amber-500/10"
                : place === 2
                  ? "border-slate-400/50 bg-slate-500/10"
                  : "border-orange-500/45 bg-orange-500/10";
            return (
              <a
                key={entry.handle}
                href={entry.profileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`studio-card p-2.5 sm:p-4 min-w-0 text-center space-y-1.5 border flex flex-col items-center ${ring} ${
                  place === 1 ? "sm:py-7" : "sm:py-5"
                }`}
              >
                <div className="relative">
                  <CoderAvatar src={entry.avatar} handle={entry.handle} size="lg" />
                  <Award
                    className={`w-4 h-4 absolute -bottom-1 -right-1 rounded-full bg-bg-card p-0.5 ${
                      place === 1
                        ? "text-amber-500"
                        : place === 2
                          ? "text-slate-500 dark:text-slate-300"
                          : "text-orange-500"
                    }`}
                  />
                </div>
                <p className="text-[11px] font-mono font-bold tabular-nums text-text-muted">
                  #{place}
                </p>
                <p
                  className={`text-xs sm:text-sm font-bold truncate max-w-full ${cfColor(
                    entry.maxRating
                  )}`}
                >
                  {entry.handle}
                </p>
                <p className="text-base sm:text-xl font-mono font-extrabold tabular-nums text-text-primary">
                  {entry.maxRating}
                </p>
                <p className="text-[10px] text-text-muted truncate max-w-full">
                  {cfTitle(entry.maxRating)}
                </p>
                {entry.recentSolved > 0 && (
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-mono tabular-nums text-success whitespace-nowrap">
                    <Flame className="w-3 h-3 flex-shrink-0" /> {entry.recentSolved}
                    <span className="hidden sm:inline"> (90d)</span>
                  </span>
                )}
              </a>
            );
          })}
        </div>
      )}

      {/* Search + Active/All Tabs */}
      {entries.length > 0 && (
        <StudioToolbar className="justify-between">
          <div className="inline-flex rounded-xl border border-border/80 bg-bg-sidebar/60 p-1 self-start gap-1">
            <button
              type="button"
              onClick={() => setFilterTab("all")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors font-mono tabular-nums ${
                filterTab === "all"
                  ? "bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 shadow-sm"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              All ({entries.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterTab("active")}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors font-mono tabular-nums ${
                filterTab === "active"
                  ? "bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 shadow-sm"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              <Flame className="w-3.5 h-3.5" /> Active 90d ({activeCount})
            </button>
          </div>

          <div className="relative sm:w-72">
            <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search handle, name, or batch..."
              className="studio-input w-full pl-9 pr-8 py-2 text-base sm:text-xs"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear coder search"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-text-muted hover:text-text-primary transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </StudioToolbar>
      )}

      {/* Empty State */}
      {filtered.length === 0 ? (
        <StudioEmptyState
          icon={<Trophy className="w-6 h-6" />}
          iconAccent="from-amber-400 to-orange-500"
          title={
            entries.length === 0 ? "Leaderboard is ready for SEU coders!" : "No matching handles"
          }
          description={
            entries.length === 0
              ? "Link your Codeforces handle above to appear with live ratings & 90-day problem count."
              : "Try switching to All coders or clearing your search query."
          }
          action={
            entries.length > 0 && (search.trim() || filterTab === "active") ? (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setFilterTab("all");
                }}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold hover:opacity-95 transition-opacity"
              >
                Show All Coders
              </button>
            ) : undefined
          }
        />
      ) : (
        tableRows.length > 0 && (
          <>
            {/* Mobile & Small Tablet Card Layout (< md) */}
            <div className="md:hidden space-y-2.5">
              {tableRows.map((e) => {
                const delta = e.rating - e.maxRating;
                return (
                  <a
                    key={e.handle}
                    href={e.profileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="studio-card p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono tabular-nums text-xs font-bold text-text-muted min-w-[2rem] flex-shrink-0">
                        #{e.rank}
                      </span>
                      <CoderAvatar src={e.avatar} handle={e.handle} />
                      <div className="min-w-0">
                        <p className={`text-sm font-bold truncate ${cfColor(e.maxRating)}`}>
                          {e.handle}
                        </p>
                        <p className="text-[11px] text-text-muted truncate">
                          {cfTitle(e.maxRating)}
                          {e.batch ? ` · B${e.batch}` : ""}
                        </p>
                      </div>
                    </div>
                    <div className="text-right flex-shrink-0 font-mono tabular-nums">
                      <p className="text-sm font-extrabold text-text-primary">{e.maxRating}</p>
                      <p className="text-[10px] text-text-muted">
                        Cur {e.rating} {delta < 0 ? `(${delta})` : ""}
                      </p>
                      {e.recentSolved > 0 && (
                        <p className="text-[10px] text-success">{e.recentSolved} solved</p>
                      )}
                    </div>
                  </a>
                );
              })}
            </div>

            {/* Desktop Table (md+) */}
            <div className="hidden md:block studio-card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-bg-sidebar/50 border-b border-border/80 text-text-muted uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="py-3 px-3 lg:px-4 whitespace-nowrap">Rank</th>
                      <th className="py-3 px-3 lg:px-4 whitespace-nowrap">Coder</th>
                      <th className="py-3 px-3 lg:px-4 whitespace-nowrap">Max Rating</th>
                      <th className="py-3 px-3 lg:px-4 whitespace-nowrap">Current</th>
                      <th className="py-3 px-3 lg:px-4 whitespace-nowrap">90d Solved</th>
                      <th className="py-3 px-3 lg:px-4 whitespace-nowrap">Title</th>
                      <th className="hidden lg:table-cell py-3 px-4 whitespace-nowrap">Batch</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/80 tabular-nums">
                    {tableRows.map((e) => {
                      const atPeak = e.rating > 0 && e.rating >= e.maxRating;
                      const belowPeak = e.rating > 0 && e.rating < e.maxRating;
                      return (
                        <tr key={e.handle} className="hover:bg-bg-card-hover/60 transition-colors">
                          <td className="py-3 px-3 lg:px-4 font-mono font-bold text-text-muted whitespace-nowrap">
                            #{e.rank}
                          </td>
                          <td className="py-3 px-3 lg:px-4">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <CoderAvatar src={e.avatar} handle={e.handle} />
                              <div className="min-w-0">
                                <a
                                  href={e.profileUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className={`inline-flex items-center gap-1 font-bold hover:underline ${cfColor(
                                    e.maxRating
                                  )}`}
                                >
                                  {e.handle}
                                  <ExternalLink className="w-3 h-3 opacity-60 flex-shrink-0" />
                                </a>
                                {e.displayName && (
                                  <p className="text-[11px] text-text-muted truncate">
                                    {e.displayName}
                                  </p>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 lg:px-4 font-mono font-bold text-text-primary whitespace-nowrap">
                            {e.maxRating}
                          </td>
                          <td className="py-3 px-3 lg:px-4 font-mono text-text-secondary whitespace-nowrap">
                            <span className="inline-flex items-center gap-1">
                              {e.rating}
                              {atPeak ? (
                                <TrendingUp className="w-3 h-3 text-success" />
                              ) : belowPeak ? (
                                <TrendingDown className="w-3 h-3 text-warning" />
                              ) : (
                                <Minus className="w-3 h-3 text-text-muted" />
                              )}
                            </span>
                          </td>
                          <td className="py-3 px-3 lg:px-4 font-mono whitespace-nowrap">
                            {e.recentSolved > 0 ? (
                              <span className="inline-flex items-center gap-1 text-success font-semibold">
                                <Flame className="w-3 h-3" /> {e.recentSolved}
                              </span>
                            ) : (
                              <span className="text-text-muted">—</span>
                            )}
                          </td>
                          <td className="py-3 px-3 lg:px-4 whitespace-nowrap">
                            <span className={`font-semibold ${cfColor(e.maxRating)}`}>
                              {cfTitle(e.maxRating)}
                            </span>
                          </td>
                          <td className="hidden lg:table-cell py-3 px-4 font-mono text-text-muted whitespace-nowrap">
                            {e.batch || "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )
      )}
    </div>
  );
}
