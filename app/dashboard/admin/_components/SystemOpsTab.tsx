"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Activity,
  RefreshCw,
  ShieldCheck,
  Database,
  HardDrive,
  Eraser,
  History,
  Loader2,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import {
  clearRateLimitBuckets,
  getAdminAuditLogs,
  getAdminSystemHealth,
  revalidateAllAppCaches,
} from "../actions/users-and-ops";

interface HealthData {
  dbLatencyMs: number;
  counts: Record<string, number>;
  storage: {
    blobFilesCount: number;
    legacyByteaCount: number;
    legacyByteaMb: number;
  };
  rateLimits: { active: number; expired: number };
  integrations: Record<string, boolean>;
}

interface AuditRow {
  id: string;
  action: string;
  targetType: string;
  targetId: string | null;
  summary: string;
  adminName: string;
  createdAt: string;
}

const INTEGRATION_LABELS: Record<string, string> = {
  database: "PostgreSQL Database",
  geminiAi: "Gemini AI Key",
  openAiFallback: "OpenAI Fallback Key",
  nvidiaNim: "NVIDIA NIM Key",
  openRouter: "OpenRouter Key",
  vercelBlob: "Vercel Blob Storage",
  googleOAuth: "Google OAuth",
  cronSecret: "Cron Push Secret",
  driverSecret: "Driver Signing Secret",
};

export function SystemOpsTab() {
  const [health, setHealth] = useState<HealthData | null>(null);
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [rlPrefix, setRlPrefix] = useState("");

  const load = async () => {
    setLoading(true);
    const [hRes, lRes] = await Promise.all([getAdminSystemHealth(), getAdminAuditLogs(80)]);
    if (hRes.success && hRes.data) setHealth(hRes.data);
    if (lRes.success && lRes.data) setLogs(lRes.data);
    setLoading(false);
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, []);

  if (loading) {
    return (
      <div className="glass-card p-8 flex items-center justify-center gap-2 text-xs text-text-secondary">
        <Loader2 className="w-4 h-4 animate-spin" /> Checking system health & audit logs...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold flex items-center gap-2">
            <Activity className="w-5 h-5 text-accent" /> System Operations, Health & Audit Trail
          </h2>
          <p className="text-xs text-text-secondary mt-0.5">
            Live database metrics, integration diagnostics (read-only booleans, zero secret exposure), cache & rate-limit ops.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-bg-card text-xs font-semibold"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const res = await revalidateAllAppCaches();
              if (res.success) {
                toast.success("All app cache tags & layouts revalidated.");
                await load();
              } else toast.error(res.error || "Revalidation failed");
              setBusy(false);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Bust All Caches
          </button>
        </div>
      </div>

      {health && (
        <>
          {/* Storage, DB Latency & Rate Limits */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="glass-card p-4 space-y-1">
              <div className="text-xs font-bold flex items-center gap-1.5">
                <Database className="w-4 h-4 text-emerald-500" /> Database Ping
              </div>
              <div className="text-2xl font-extrabold">{health.dbLatencyMs} ms</div>
              <div className="text-[11px] text-text-muted">
                {health.counts.users} users · {health.counts.faculty} faculty · {health.counts.courses} courses
              </div>
            </div>

            <div className="glass-card p-4 space-y-1">
              <div className="text-xs font-bold flex items-center gap-1.5">
                <HardDrive className="w-4 h-4 text-blue-500" /> Question Bank Storage
              </div>
              <div className="text-2xl font-extrabold">{health.storage.blobFilesCount} Blob</div>
              <div className="text-[11px] text-text-muted">
                Legacy Postgres BYTEA: {health.storage.legacyByteaCount} files ({health.storage.legacyByteaMb} MB)
              </div>
            </div>

            <div className="glass-card p-4 space-y-2">
              <div className="text-xs font-bold flex items-center gap-1.5">
                <Eraser className="w-4 h-4 text-amber-500" /> Rate-Limit Buckets
              </div>
              <div className="text-xs text-text-secondary">
                Active: <strong>{health.rateLimits.active}</strong> · Expired: <strong>{health.rateLimits.expired}</strong>
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={rlPrefix}
                  onChange={(e) => setRlPrefix(e.target.value)}
                  placeholder="Prefix (blank = expired)"
                  className="flex-1 min-w-0 rounded-lg bg-bg-input border border-border px-2 py-1 text-[11px]"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    const res = await clearRateLimitBuckets(rlPrefix || undefined);
                    if (res.success) {
                      toast.success(`Cleared ${res.count ?? 0} rate-limit bucket(s).`);
                      setRlPrefix("");
                      await load();
                    } else toast.error(res.error || "Clear failed");
                    setBusy(false);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-primary text-white text-[11px] font-semibold"
                >
                  Clear
                </button>
              </div>
            </div>
          </div>

          {/* Table Counts + Integrations */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="glass-card p-4 space-y-3">
              <h3 className="text-sm font-bold">Live Record Counts</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                {Object.entries(health.counts).map(([key, val]) => (
                  <div key={key} className="rounded-xl bg-bg-input/50 border border-border px-3 py-2">
                    <div className="text-[11px] text-text-muted capitalize">
                      {key.replace(/([A-Z])/g, " $1")}
                    </div>
                    <div className="font-bold text-sm">{val.toLocaleString()}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="glass-card p-4 space-y-3">
              <h3 className="text-sm font-bold flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-accent" /> Environment Integration Status
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {Object.entries(health.integrations).map(([key, ok]) => (
                  <div
                    key={key}
                    className="flex items-center justify-between rounded-xl bg-bg-input/50 border border-border px-3 py-2"
                  >
                    <span className="text-text-secondary">{INTEGRATION_LABELS[key] || key}</span>
                    {ok ? (
                      <span className="inline-flex items-center gap-1 text-emerald-500 font-bold text-[11px]">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Ready
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-text-muted text-[11px]">
                        <XCircle className="w-3.5 h-3.5" /> Unset
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      {/* Immutable Audit Log */}
      <div className="glass-card p-4 space-y-3">
        <h3 className="text-sm font-bold flex items-center gap-2">
          <History className="w-4 h-4 text-accent" /> Admin Audit Log (Latest {logs.length})
        </h3>
        {logs.length === 0 ? (
          <p className="text-xs text-text-muted">No admin actions logged yet.</p>
        ) : (
          <div className="space-y-1.5 max-h-[420px] overflow-y-auto pr-1">
            {logs.map((l) => (
              <div
                key={l.id}
                className="p-2.5 rounded-xl bg-bg-input/40 border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 font-bold">
                      {l.action}
                    </span>
                    <span className="text-text-primary font-medium">{l.summary}</span>
                  </div>
                </div>
                <div className="text-[11px] text-text-muted flex-shrink-0 whitespace-nowrap">
                  {l.adminName} · {l.createdAt}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
