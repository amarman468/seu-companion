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
import {
  StudioEmptyState,
  StudioSection,
  StudioStatCard,
} from "@/components/studio/StudioUI";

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
      <div className="studio-card p-10 flex items-center justify-center gap-2.5 text-sm text-text-secondary">
        <Loader2 className="w-4 h-4 animate-spin text-accent" />
        <span>Checking system health & audit logs...</span>
      </div>
    );
  }

  const integrationEntries = health ? Object.entries(health.integrations) : [];
  const readyIntegrationsCount = integrationEntries.filter(([, ok]) => ok).length;

  return (
    <div className="space-y-5">
      {/* Top Studio Header Bar */}
      <div className="studio-surface p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-400 to-teal-500 text-slate-950 flex items-center justify-center flex-shrink-0 shadow-sm">
            <Activity className="w-4 h-4" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm sm:text-base font-bold text-text-primary tracking-tight">
                System Operations, Health & Audit Trail
              </h2>
              {health && (
                <span className="studio-pill font-mono tabular-nums">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  DB {health.dbLatencyMs} ms
                </span>
              )}
            </div>
            <p className="text-xs text-text-muted">
              Live database metrics, integration diagnostics (read-only booleans, zero secret exposure), cache & rate-limit ops.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
          <button
            type="button"
            disabled={busy}
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors disabled:opacity-50"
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
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold shadow-sm hover:opacity-95 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busy ? "animate-spin" : ""}`} /> Bust All Caches
          </button>
        </div>
      </div>

      {health && (
        <>
          {/* Storage, DB Latency & Rate Limits */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <StudioStatCard
              icon={<Database className="w-5 h-5" />}
              iconClassName="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
              label="Database Ping"
              value={`${health.dbLatencyMs} ms`}
              hint={
                <span className="font-mono tabular-nums">
                  {health.counts.users.toLocaleString()} users · {health.counts.faculty.toLocaleString()} faculty · {health.counts.courses.toLocaleString()} courses
                </span>
              }
            />

            <StudioStatCard
              icon={<HardDrive className="w-5 h-5" />}
              iconClassName="bg-blue-500/15 text-blue-600 dark:text-blue-400"
              label="Question Bank Storage"
              value={`${health.storage.blobFilesCount.toLocaleString()} Blob`}
              hint={
                <span className="font-mono tabular-nums">
                  Legacy BYTEA: {health.storage.legacyByteaCount} files ({health.storage.legacyByteaMb} MB)
                </span>
              }
            />

            <div className="studio-card p-3.5 sm:p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center flex-shrink-0">
                    <Eraser className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                      Rate-Limit Buckets
                    </p>
                    <p className="text-xs text-text-secondary font-mono tabular-nums">
                      Active <strong className="text-text-primary">{health.rateLimits.active}</strong> · Expired{" "}
                      <strong className="text-text-primary">{health.rateLimits.expired}</strong>
                    </p>
                  </div>
                </div>
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={rlPrefix}
                  onChange={(e) => setRlPrefix(e.target.value)}
                  placeholder="Prefix (blank = expired)"
                  className="studio-input flex-1 min-w-0 px-2.5 py-1.5 text-base sm:text-xs font-mono"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    const trimmed = rlPrefix.trim();
                    if (
                      trimmed &&
                      !window.confirm(
                        `Clear all active rate-limit buckets matching prefix "${trimmed}"?`
                      )
                    ) {
                      return;
                    }
                    setBusy(true);
                    const res = await clearRateLimitBuckets(trimmed || undefined);
                    if (res.success) {
                      toast.success(`Cleared ${res.count ?? 0} rate-limit bucket(s).`);
                      setRlPrefix("");
                      await load();
                    } else toast.error(res.error || "Clear failed");
                    setBusy(false);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-primary text-white text-xs font-semibold hover:opacity-95 transition-colors disabled:opacity-50"
                >
                  Clear
                </button>
              </div>
            </div>
          </div>

          {/* Table Counts + Integrations */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <StudioSection
              title="Live Record Counts"
              subtitle="Direct Prisma aggregate counts across core platform tables."
              badge={
                <span className="studio-pill font-mono tabular-nums">
                  {Object.keys(health.counts).length} tables
                </span>
              }
            >
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {Object.entries(health.counts).map(([key, val]) => (
                  <div
                    key={key}
                    className="rounded-xl bg-bg-sidebar/50 border border-border/80 px-3 py-2.5"
                  >
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-text-muted truncate">
                      {key.replace(/([A-Z])/g, " $1")}
                    </div>
                    <div className="font-mono tabular-nums font-bold text-base text-text-primary mt-0.5">
                      {val.toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            </StudioSection>

            <StudioSection
              title="Environment Integration Status"
              subtitle="Read-only configuration checks for connected services."
              badge={
                <span className="studio-pill font-mono tabular-nums">
                  <ShieldCheck className="w-3 h-3 text-accent" />
                  {readyIntegrationsCount} / {integrationEntries.length} ready
                </span>
              }
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {integrationEntries.map(([key, ok]) => (
                  <div
                    key={key}
                    className="flex items-center justify-between gap-2 rounded-xl bg-bg-sidebar/50 border border-border/80 px-3 py-2.5 text-xs"
                  >
                    <span className="text-text-secondary font-medium truncate">
                      {INTEGRATION_LABELS[key] || key}
                    </span>
                    {ok ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 font-bold text-[10px] flex-shrink-0">
                        <CheckCircle2 className="w-3 h-3" /> Ready
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-bg-input border border-border text-text-muted font-semibold text-[10px] flex-shrink-0">
                        <XCircle className="w-3 h-3" /> Unset
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </StudioSection>
          </div>
        </>
      )}

      {/* Immutable Audit Log */}
      <StudioSection
        title="Admin Audit Log"
        subtitle="Immutable trail of administrative actions, config saves, and moderation decisions."
        badge={
          <span className="studio-pill font-mono tabular-nums">
            <History className="w-3 h-3 text-accent" />
            Latest {logs.length}
          </span>
        }
      >
        {logs.length === 0 ? (
          <StudioEmptyState
            className="border-0 shadow-none"
            icon={<History className="w-6 h-6" />}
            title="No admin actions logged yet"
            description="Every configuration update, user action, and moderation event will appear here automatically."
          />
        ) : (
          <div className="space-y-1.5 max-h-[420px] overflow-y-auto pr-1">
            {logs.map((l) => (
              <div
                key={l.id}
                className="p-3 rounded-xl bg-bg-sidebar/40 border border-border/80 hover:border-border-hover transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/25 text-amber-700 dark:text-amber-300 font-bold">
                      {l.action}
                    </span>
                    <span className="text-text-primary font-medium">{l.summary}</span>
                  </div>
                </div>
                <div className="text-[11px] font-mono tabular-nums text-text-muted flex-shrink-0 whitespace-nowrap">
                  {l.adminName} · {l.createdAt}
                </div>
              </div>
            ))}
          </div>
        )}
      </StudioSection>
    </div>
  );
}
