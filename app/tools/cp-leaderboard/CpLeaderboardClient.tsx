"use client";

import { useState, useMemo } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { Trophy, Search, ExternalLink, Plus, RefreshCw, Award } from "lucide-react";
import { getCpLeaderboard, linkCodeforcesHandle, type CfLeaderboardEntry } from "./actions";

function cfColor(rating: number): string {
  if (rating >= 2400) return "text-red-500";
  if (rating >= 2100) return "text-orange-400";
  if (rating >= 1900) return "text-violet-400";
  if (rating >= 1600) return "text-blue-400";
  if (rating >= 1400) return "text-cyan-400";
  if (rating >= 1200) return "text-emerald-400";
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

export function CpLeaderboardClient({
  initialEntries,
}: {
  initialEntries: CfLeaderboardEntry[];
}) {
  const { status } = useSession();
  const [entries, setEntries] = useState<CfLeaderboardEntry[]>(initialEntries);
  const [search, setSearch] = useState("");
  const [handle, setHandle] = useState("");
  const [batch, setBatch] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (e) =>
        e.handle.toLowerCase().includes(q) ||
        (e.displayName || "").toLowerCase().includes(q) ||
        (e.batch || "").toLowerCase().includes(q)
    );
  }, [entries, search]);

  const handleLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!handle.trim()) return;
    setSubmitting(true);
    setFeedback(null);
    const res = await linkCodeforcesHandle({ handle: handle.trim(), batch: batch.trim() });
    if (res.error) {
      setFeedback({ type: "err", msg: res.error });
    } else {
      setFeedback({ type: "ok", msg: `Linked Codeforces handle "${res.handle}"!` });
      setHandle("");
      const refreshed = await getCpLeaderboard();
      setEntries(refreshed.data);
    }
    setSubmitting(false);
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    const refreshed = await getCpLeaderboard();
    setEntries(refreshed.data);
    setRefreshing(false);
  };

  const showPodium = !search.trim() && filtered.length >= 3;
  const podiumOrder = showPodium ? [filtered[1], filtered[0], filtered[2]] : [];
  const tableRows = showPodium ? filtered.slice(3) : filtered;

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-accent mb-2">
            <Trophy className="w-3.5 h-3.5" /> Powered by Live Codeforces API
          </span>
          <h1 className="text-2xl sm:text-4xl font-bold">SEU CP Leaderboard</h1>
          <p className="text-sm text-text-secondary mt-1">
            Track Southeast University competitive programmers ranked by live Codeforces max rating.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-border bg-bg-card text-xs font-semibold text-text-primary hover:border-accent self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
          Refresh Ratings
        </button>
      </div>

      {/* Link Handle Card */}
      <div className="glass-card p-4 sm:p-5">
        {status === "authenticated" ? (
          <form onSubmit={handleLink} className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
            <input
              type="text"
              required
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              placeholder="Your Codeforces handle (e.g. tourist)"
              className="flex-1 rounded-xl bg-bg-dark/60 border border-border px-3.5 py-2 text-xs text-text-primary focus:outline-none focus:border-accent"
            />
            <input
              type="text"
              value={batch}
              onChange={(e) => setBatch(e.target.value)}
              placeholder="SEU Batch (optional)"
              className="sm:w-36 rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-xs text-text-primary focus:outline-none focus:border-accent"
            />
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-slate-950 text-xs font-bold disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              {submitting ? "Verifying..." : "Join Leaderboard"}
            </button>
          </form>
        ) : (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
            <span className="text-text-secondary">
              Are you an SEU competitive programmer? Sign in to link your Codeforces handle.
            </span>
            <Link
              href="/login"
              className="px-4 py-2 rounded-xl bg-accent text-slate-950 font-semibold"
            >
              Sign In to Join
            </Link>
          </div>
        )}
        {feedback && (
          <p
            className={`text-xs mt-2 ${
              feedback.type === "ok" ? "text-success" : "text-danger"
            }`}
          >
            {feedback.msg}
          </p>
        )}
      </div>

      {/* Top-3 Podium */}
      {showPodium && (
        <div className="grid grid-cols-3 gap-3 items-end pt-2">
          {podiumOrder.map((entry, idx) => {
            const place = idx === 1 ? 1 : idx === 0 ? 2 : 3;
            const ring =
              place === 1
                ? "border-amber-400/60 bg-amber-500/10"
                : place === 2
                  ? "border-slate-300/50 bg-slate-400/10"
                  : "border-orange-500/40 bg-orange-500/10";
            return (
              <a
                key={entry.handle}
                href={entry.profileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`glass-card p-4 text-center space-y-1.5 border ${ring} ${
                  place === 1 ? "sm:py-7" : "sm:py-5"
                }`}
              >
                <Award
                  className={`w-6 h-6 mx-auto ${
                    place === 1
                      ? "text-amber-400"
                      : place === 2
                        ? "text-slate-300"
                        : "text-orange-400"
                  }`}
                />
                <p className="text-[11px] font-bold text-text-muted">#{place}</p>
                <p className={`text-sm font-bold truncate ${cfColor(entry.maxRating)}`}>
                  {entry.handle}
                </p>
                <p className="text-lg font-mono font-extrabold text-text-primary">
                  {entry.maxRating}
                </p>
                <p className="text-[10px] text-text-muted">{cfTitle(entry.maxRating)}</p>
              </a>
            );
          })}
        </div>
      )}

      {/* Search */}
      {entries.length > 0 && (
        <div className="relative max-w-sm">
          <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search handle, name, or batch..."
            className="w-full rounded-xl bg-bg-card border border-border pl-9 pr-3 py-2 text-xs text-text-primary focus:outline-none focus:border-accent"
          />
        </div>
      )}

      {/* Table */}
      {filtered.length === 0 ? (
        <div className="glass-card p-10 text-center space-y-2">
          <Trophy className="w-10 h-10 text-accent/60 mx-auto" />
          <h3 className="text-base font-semibold text-text-primary">
            {entries.length === 0 ? "Leaderboard is ready for SEU coders!" : "No matching handles"}
          </h3>
          <p className="text-xs text-text-secondary">
            Link your Codeforces handle above to appear with live rating updates.
          </p>
        </div>
      ) : (
        <div className="glass-card overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border text-text-muted uppercase tracking-wider text-[10px]">
              <tr>
                <th className="py-3 px-4">Rank</th>
                <th className="py-3 px-4">Handle</th>
                <th className="py-3 px-4">Max Rating</th>
                <th className="py-3 px-4">Current</th>
                <th className="py-3 px-4">Title</th>
                <th className="py-3 px-4">Batch</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {tableRows.map((e) => (
                <tr key={e.handle} className="hover:bg-bg-card-hover/60 transition-colors">
                  <td className="py-3 px-4 font-mono font-bold text-text-muted">#{e.rank}</td>
                  <td className="py-3 px-4">
                    <a
                      href={e.profileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`inline-flex items-center gap-1 font-bold hover:underline ${cfColor(
                        e.maxRating
                      )}`}
                    >
                      {e.handle}
                      <ExternalLink className="w-3 h-3 opacity-60" />
                    </a>
                    {e.displayName && (
                      <p className="text-[11px] text-text-muted">{e.displayName}</p>
                    )}
                  </td>
                  <td className="py-3 px-4 font-mono font-bold text-text-primary">{e.maxRating}</td>
                  <td className="py-3 px-4 font-mono text-text-secondary">{e.rating}</td>
                  <td className="py-3 px-4">
                    <span className={`font-semibold ${cfColor(e.maxRating)}`}>
                      {cfTitle(e.maxRating)}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-text-muted">{e.batch || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
