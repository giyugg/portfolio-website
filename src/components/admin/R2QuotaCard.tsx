import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  HardDrive,
  RefreshCw,
} from "lucide-react";
import type { R2OperationClass, R2QuotaReport } from "@lib/r2-quota";

function formatBytes(bytes: number): string {
  if (bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let idx = 0;
  // Cloudflare R2 bills in decimal GB (1 GB = 1,000,000,000 bytes)
  while (value >= 1000 && idx < units.length - 1) {
    value /= 1000;
    idx += 1;
  }
  const decimals = idx >= 3 ? 2 : idx >= 2 ? 1 : 0;
  return `${value.toFixed(decimals)} ${units[idx]}`;
}

function formatCompactNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString("en-US");
}

function formatUsd(amount: number): string {
  if (amount <= 0) return "$0.00";
  if (amount < 0.01) return "<$0.01";
  return `$${amount.toFixed(2)}`;
}

function getThresholdStyles(percent: number) {
  if (percent >= 90) {
    return {
      bar: "bg-red-500",
      text: "text-red-300",
      badge: "bg-red-500/20 text-red-300 border-red-500/30",
    };
  }
  if (percent >= 70) {
    return {
      bar: "bg-amber-400",
      text: "text-amber-300",
      badge: "bg-amber-500/20 text-amber-300 border-amber-500/30",
    };
  }
  return {
    bar: "bg-emerald-400",
    text: "text-emerald-300",
    badge: "bg-emerald-500/15 text-emerald-300 border-emerald-500/25",
  };
}

function getOpClassBadge(opClass: R2OperationClass) {
  switch (opClass) {
    case "A":
      return { label: "Class A", cls: "bg-blue-500/20 text-blue-300" };
    case "B":
      return { label: "Class B", cls: "bg-emerald-500/20 text-emerald-300" };
    case "free":
      return { label: "Free", cls: "bg-neutral/20 text-neutral" };
    default:
      return { label: "Other", cls: "bg-amber-500/20 text-amber-300" };
  }
}

interface MetricTileProps {
  label: string;
  usedText: string;
  limitText: string;
  percent: number;
  sublabel: string;
  hint?: string;
}

function MetricTile({ label, usedText, limitText, percent, sublabel, hint }: MetricTileProps) {
  const styles = getThresholdStyles(percent);
  const clampedWidth = Math.min(100, Math.max(percent > 0 ? 2 : 0, percent));

  return (
    <div className="rounded-xl border border-neutral/15 bg-black/40 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-neutral" title={hint}>
          {label}
        </span>
        <span className={`text-xs font-semibold tabular-nums ${styles.text}`}>
          {percent.toFixed(1)}%
        </span>
      </div>

      <div className="mt-1.5 flex items-baseline gap-1.5">
        <span className="text-lg font-bold text-white tabular-nums">{usedText}</span>
        <span className="text-xs text-neutral">/ {limitText}</span>
      </div>

      <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-neutral/20">
        <div
          className={`h-full rounded-full transition-all duration-300 ${styles.bar}`}
          style={{ width: `${clampedWidth}%` }}
        />
      </div>

      <p className="mt-2 truncate text-[11px] text-neutral/85" title={sublabel}>
        {sublabel}
      </p>
    </div>
  );
}

export default function R2QuotaCard() {
  const [report, setReport] = useState<R2QuotaReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  const loadQuota = useCallback(async (forceRefresh = false) => {
    if (forceRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const res = await fetch(forceRefresh ? "/api/admin/r2-quota?refresh=1" : "/api/admin/r2-quota");
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || `Request failed (${res.status})`);
      }
      setReport(data as R2QuotaReport);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load Cloudflare R2 quota");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadQuota(false);
  }, [loadQuota]);

  if (loading && !report) {
    return (
      <div className="rounded-2xl border border-neutral/20 bg-slate-900/50 p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <HardDrive className="h-4 w-4 text-blue-400" />
            <span className="font-serif text-base font-bold text-white">Cloudflare R2 Quota</span>
          </div>
          <span className="text-xs text-neutral">Loading metrics…</span>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-xl border border-neutral/15 bg-black/30"
            />
          ))}
        </div>
      </div>
    );
  }

  if (error && !report) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-500/30 bg-slate-900/50 p-4">
        <div className="flex items-center gap-2.5 text-xs text-red-300">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>R2 Quota unavailable: {error}</span>
        </div>
        <button
          type="button"
          onClick={() => void loadQuota(true)}
          className="inline-flex items-center gap-1.5 rounded-full border border-neutral/25 bg-black/60 px-3 py-1.5 text-xs font-medium text-neutral transition hover:border-white/40 hover:text-white"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  if (!report) return null;

  // Unconfigured fallback state (CLOUDFLARE_API_TOKEN not set yet)
  if (!report.configured) {
    const dbBytes = report.fallbackDbStorage?.totalBytes ?? 0;
    const dbCount = report.fallbackDbStorage?.mediaCount ?? 0;
    const dbPct = (dbBytes / report.limits.storageBytes) * 100;
    const dbStyles = getThresholdStyles(dbPct);

    return (
      <div className="rounded-2xl border border-neutral/20 bg-slate-900/50 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <HardDrive className="h-4 w-4 text-blue-400" />
            <h2 className="font-serif text-base font-bold text-white">Cloudflare R2 Quota</h2>
            <span className="rounded-full border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
              Analytics Token Not Set
            </span>
            <span className="rounded-full border border-emerald-500/25 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
              Egress: Free
            </span>
          </div>

          <button
            type="button"
            onClick={() => void loadQuota(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-full border border-neutral/25 bg-black/60 px-3 py-1.5 text-xs font-medium text-neutral transition hover:border-white/40 hover:text-white disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            <span>Check</span>
          </button>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-neutral/15 bg-black/40 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-neutral">DB-Tracked Storage (Est.)</span>
              <span className={`text-xs font-semibold tabular-nums ${dbStyles.text}`}>
                {dbPct.toFixed(1)}%
              </span>
            </div>
            <div className="mt-1.5 flex items-baseline gap-1.5">
              <span className="text-lg font-bold text-white tabular-nums">
                {formatBytes(dbBytes)}
              </span>
              <span className="text-xs text-neutral">/ 10 GB</span>
            </div>
            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-neutral/20">
              <div
                className={`h-full rounded-full ${dbStyles.bar}`}
                style={{ width: `${Math.min(100, Math.max(dbPct > 0 ? 2 : 0, dbPct))}%` }}
              />
            </div>
            <p className="mt-2 text-[11px] text-neutral/85">
              {dbCount.toLocaleString("en-US")} media records in Turso (excludes thumbs &amp; other
              buckets)
            </p>
          </div>

          <div className="flex flex-col justify-center rounded-xl border border-dashed border-neutral/25 bg-black/30 p-3.5 sm:col-span-2">
            <p className="text-xs font-semibold text-white">
              Connect Cloudflare Analytics for live Storage, Class A &amp; Class B counts
            </p>
            <p className="mt-1 text-xs leading-relaxed text-neutral">
              Add a read-only <code className="rounded bg-black/60 px-1.5 py-0.5 text-blue-300">CLOUDFLARE_API_TOKEN</code>{" "}
              with <span className="font-medium text-white">Account → Account Analytics → Read</span>{" "}
              permission to <code className="rounded bg-black/60 px-1 py-0.5 text-neutral">.env.local</code>{" "}
              and Vercel environment variables.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const storagePct = (report.account.storageBytes / report.limits.storageBytes) * 100;
  const classAPct = (report.account.classAOps / report.limits.classAOps) * 100;
  const classBPct = (report.account.classBOps / report.limits.classBOps) * 100;
  const hasMultipleBuckets = report.buckets.length > 1;
  const hasOverage = report.estimatedOverageUsd.total > 0;

  const storageSublabel = hasMultipleBuckets && report.bucket.name
    ? `${report.bucket.name}: ${formatBytes(report.bucket.storageBytes)} · ${report.account.objectCount.toLocaleString("en-US")} total objects`
    : `${report.account.objectCount.toLocaleString("en-US")} objects${report.bucket.name ? ` in ${report.bucket.name}` : ""}`;

  const classASublabel = hasMultipleBuckets && report.bucket.name
    ? `${report.bucket.name}: ${formatCompactNumber(report.bucket.classAOps)} · Writes & listings`
    : `Writes, uploads & listings (${report.account.classAOps.toLocaleString("en-US")})`;

  const classBSublabel = hasMultipleBuckets && report.bucket.name
    ? `${report.bucket.name}: ${formatCompactNumber(report.bucket.classBOps)} · Reads & views`
    : `Reads & public views (${report.account.classBOps.toLocaleString("en-US")})`;

  const updatedTime = new Date(report.fetchedAt).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <div className="rounded-2xl border border-neutral/20 bg-slate-900/50 p-5">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <HardDrive className="h-4 w-4 text-blue-400" />
          <h2 className="font-serif text-base font-bold text-white">Cloudflare R2 Quota</h2>
          <span className="rounded-full border border-neutral/25 bg-black/50 px-2.5 py-0.5 text-[11px] font-medium text-neutral">
            {report.billingPeriod.label} · {report.billingPeriod.daysRemaining}d left
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
            <CheckCircle2 className="h-3 w-3" />
            <span>Egress: Free</span>
          </span>
          {hasOverage && (
            <span className="inline-flex items-center gap-1 rounded-full border border-red-500/35 bg-red-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-red-300">
              <AlertTriangle className="h-3 w-3" />
              <span>Est. Overage: {formatUsd(report.estimatedOverageUsd.total)}</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadQuota(true)}
            disabled={refreshing}
            title="Refresh from Cloudflare Analytics (bypasses 5-min cache)"
            className="inline-flex items-center gap-1.5 rounded-full border border-neutral/25 bg-black/60 px-3 py-1.5 text-xs font-medium text-neutral transition hover:border-white/40 hover:text-white disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded-full border border-neutral/25 bg-black/60 px-3 py-1.5 text-xs font-medium text-neutral transition hover:border-white/40 hover:text-white"
          >
            <span>Details</span>
            {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {error && (
        <p className="mt-2 text-xs text-red-400">
          Refresh failed: {error} (showing last loaded snapshot)
        </p>
      )}

      {/* 3-Column Free Tier Summary */}
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <MetricTile
          label="Storage (Account)"
          usedText={formatBytes(report.account.storageBytes)}
          limitText="10 GB"
          percent={storagePct}
          sublabel={storageSublabel}
          hint="Cloudflare R2 Free Tier: 10 GB-month / month account-wide"
        />
        <MetricTile
          label="Class A Ops (MTD)"
          usedText={formatCompactNumber(report.account.classAOps)}
          limitText="1M"
          percent={classAPct}
          sublabel={classASublabel}
          hint="State-mutating & list operations (PutObject, ListObjectsV2, etc.)"
        />
        <MetricTile
          label="Class B Ops (MTD)"
          usedText={formatCompactNumber(report.account.classBOps)}
          limitText="10M"
          percent={classBPct}
          sublabel={classBSublabel}
          hint="Read operations (GetObject, HeadObject, etc.)"
        />
      </div>

      {/* Expandable Details Drawer */}
      {expanded && (
        <div className="mt-4 space-y-4 border-t border-neutral/15 pt-4">
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Per-Bucket Breakdown */}
            <div className="rounded-xl border border-neutral/15 bg-black/40 p-3.5">
              <div className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-white">
                <Database className="h-3.5 w-3.5 text-blue-400" />
                <span>Buckets ({report.buckets.length})</span>
              </div>

              {report.buckets.length === 0 ? (
                <p className="text-xs text-neutral">No bucket usage reported yet this month.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-neutral/15 text-[11px] text-neutral">
                        <th className="pb-2 pr-3 font-medium">Bucket</th>
                        <th className="pb-2 pr-3 text-right font-medium">Storage</th>
                        <th className="pb-2 pr-3 text-right font-medium">Objects</th>
                        <th className="pb-2 pr-3 text-right font-medium">Class A</th>
                        <th className="pb-2 text-right font-medium">Class B</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral/10 tabular-nums">
                      {report.buckets.map((b) => (
                        <tr key={b.name}>
                          <td className="py-2 pr-3 font-medium text-white">
                            <span>{b.name}</span>
                            {report.configuredBucket === b.name && (
                              <span className="ml-1.5 rounded-full bg-primary/20 px-1.5 py-0.5 text-[10px] font-semibold text-blue-300">
                                this site
                              </span>
                            )}
                          </td>
                          <td className="py-2 pr-3 text-right text-neutral">
                            {formatBytes(b.storageBytes)}
                          </td>
                          <td className="py-2 pr-3 text-right text-neutral">
                            {b.objectCount.toLocaleString("en-US")}
                          </td>
                          <td className="py-2 pr-3 text-right text-neutral">
                            {formatCompactNumber(b.classAOps)}
                          </td>
                          <td className="py-2 text-right text-neutral">
                            {formatCompactNumber(b.classBOps)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Top Operations Breakdown */}
            <div className="rounded-xl border border-neutral/15 bg-black/40 p-3.5">
              <div className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-white">
                <Activity className="h-3.5 w-3.5 text-emerald-400" />
                <span>Top Operations (MTD)</span>
              </div>

              {report.topActions.length === 0 ? (
                <p className="text-xs text-neutral">No operations recorded yet this month.</p>
              ) : (
                <div className="space-y-1.5">
                  {report.topActions.map((action) => {
                    const badge = getOpClassBadge(action.opClass);
                    return (
                      <div
                        key={action.actionType}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2 truncate">
                          <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${badge.cls}`}>
                            {badge.label}
                          </span>
                          <span className="truncate font-mono text-[11px] text-white">
                            {action.actionType}
                          </span>
                        </div>
                        <span className="shrink-0 text-neutral tabular-nums">
                          {action.requests.toLocaleString("en-US")}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Billing Rates & Timestamp Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral/85">
            <span>
              Free tier resets monthly (UTC). Overage rates: $0.015/GB storage · $4.50/1M Class A ·
              $0.36/1M Class B · Egress always free.
            </span>
            <span>
              Updated {updatedTime}
              {report.cached ? " (cached)" : ""}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
