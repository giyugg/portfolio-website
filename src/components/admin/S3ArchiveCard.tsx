import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Archive,
  Database,
  DollarSign,
  FolderOpen,
  HardDrive,
  RefreshCw,
} from "lucide-react";
import type { S3BatchSyncResult, S3SummaryResponse } from "@lib/s3-archive";

function formatBytes(bytes: number): string {
  if (bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let idx = 0;
  while (value >= 1000 && idx < units.length - 1) {
    value /= 1000;
    idx += 1;
  }
  const decimals = idx >= 3 ? 2 : idx >= 2 ? 1 : 0;
  return `${value.toFixed(decimals)} ${units[idx]}`;
}

function formatUsd(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) return "—";
  if (amount <= 0) return "$0.00";
  if (amount < 0.01) return "<$0.01";
  return `$${amount.toFixed(2)}`;
}

export default function S3ArchiveCard() {
  const [summary, setSummary] = useState<S3SummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncProgress, setSyncProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadSummary = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch("/api/admin/s3/summary");
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || `Request failed (${res.status})`);
      }
      setSummary(data as S3SummaryResponse);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load S3 archive summary",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const handleRefresh = async () => {
    setSyncing(true);
    setError(null);
    setSyncProgress("Starting sync…");

    try {
      let bucketIndex = 0;
      let continuationToken: string | null = null;
      let syncRunId: string | undefined;
      let totalSynced = 0;

      while (true) {
        const res = await fetch("/api/admin/s3/refresh", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            bucketIndex,
            continuationToken,
            syncRunId,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as Partial<S3BatchSyncResult> & {
          error?: string;
        };

        if (!res.ok) {
          throw new Error(data.error || `Sync failed (${res.status})`);
        }

        totalSynced += data.processedInBatch ?? 0;
        setSyncProgress(
          `Syncing ${data.bucketName ?? "bucket"}… (${totalSynced.toLocaleString("en-US")} objects)`,
        );

        if (data.done) break;

        bucketIndex = data.nextBucketIndex ?? bucketIndex;
        continuationToken = data.nextContinuationToken ?? null;
        syncRunId = data.syncRunId;
      }

      await loadSummary();
    } catch (err) {
      setError(err instanceof Error ? err.message : "S3 sync failed");
    } finally {
      setSyncing(false);
      setSyncProgress(null);
    }
  };

  if (loading && !summary) {
    return (
      <div className="rounded-2xl border border-neutral/20 bg-slate-900/50 p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Archive className="h-4 w-4 text-amber-400" />
            <span className="font-serif text-base font-bold text-white">
              AWS S3 Glacier Archive
            </span>
          </div>
          <span className="text-xs text-neutral">Loading archive cache…</span>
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

  if (error && !summary) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-500/30 bg-slate-900/50 p-4">
        <div className="flex items-center gap-2.5 text-xs text-red-300">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>AWS S3 Archive unavailable: {error}</span>
        </div>
        <button
          type="button"
          onClick={() => void loadSummary()}
          className="inline-flex items-center gap-1.5 rounded-full border border-neutral/25 bg-black/60 px-3 py-1.5 text-xs font-medium text-neutral transition hover:border-white/40 hover:text-white"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  if (!summary) return null;

  if (!summary.configured) {
    return (
      <div className="rounded-2xl border border-neutral/20 bg-slate-900/50 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Archive className="h-4 w-4 text-amber-400" />
            <h2 className="font-serif text-base font-bold text-white">
              AWS S3 Glacier Archive
            </h2>
            <span className="rounded-full border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
              AWS Credentials Not Set
            </span>
          </div>
        </div>
        <p className="mt-2 text-xs text-neutral">
          Add <code className="text-white">AWS_ACCESS_KEY_ID</code>,{" "}
          <code className="text-white">AWS_SECRET_ACCESS_KEY</code>, and{" "}
          <code className="text-white">AWS_REGION</code> for your read-only{" "}
          <code className="text-white">giyugg-admin-readonly</code> IAM user to enable
          S3 monitoring and browsing.
        </p>
      </div>
    );
  }

  const lastSynced =
    summary.snapshots[0]?.synced_at ?? summary.billing?.synced_at ?? null;

  return (
    <div className="rounded-2xl border border-neutral/20 bg-slate-900/50 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Archive className="h-4 w-4 text-amber-400" />
          <h2 className="font-serif text-base font-bold text-white">
            AWS S3 Glacier Archive
          </h2>
          <span className="rounded-full border border-blue-500/25 bg-blue-500/15 px-2 py-0.5 text-[11px] font-semibold text-blue-300">
            DEEP_ARCHIVE · Read-Only
          </span>
          {lastSynced && (
            <span className="text-[11px] text-neutral">
              Synced{" "}
              {new Date(lastSynced).toLocaleString("en-US", {
                month: "short",
                day: "numeric",
                hour: "numeric",
                minute: "2-digit",
              })}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <a
            href="/admin/s3"
            className="inline-flex items-center gap-1.5 rounded-full border border-neutral/25 bg-black/60 px-3 py-1.5 text-xs font-medium text-white transition hover:border-primary/60 hover:bg-primary/10"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            <span>Browse Archive</span>
          </a>
          <button
            type="button"
            onClick={() => void handleRefresh()}
            disabled={syncing}
            className="inline-flex items-center gap-1.5 rounded-full border border-neutral/25 bg-black/60 px-3 py-1.5 text-xs font-medium text-neutral transition hover:border-white/40 hover:text-white disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
            <span>{syncing ? "Syncing…" : "Refresh"}</span>
          </button>
        </div>
      </div>

      {syncProgress && (
        <div className="mt-3 rounded-xl border border-blue-500/25 bg-blue-950/30 px-3 py-2 text-xs text-blue-200">
          {syncProgress}
        </div>
      )}

      {error && (
        <div className="mt-3 rounded-xl border border-red-500/30 bg-red-950/30 px-3 py-2 text-xs text-red-200">
          {error}
        </div>
      )}

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-neutral/15 bg-black/40 p-3.5">
          <div className="flex items-center gap-1.5 text-xs font-medium text-neutral">
            <HardDrive className="h-3.5 w-3.5 text-amber-400" />
            <span>Total Archived Storage</span>
          </div>
          <p className="mt-2 font-serif text-xl font-bold text-white">
            {formatBytes(summary.totalBytes)}
          </p>
          <p className="mt-1 text-[11px] text-neutral">
            {summary.totalObjects.toLocaleString("en-US")} objects across{" "}
            {summary.buckets.length} buckets
          </p>
        </div>

        <div className="rounded-xl border border-neutral/15 bg-black/40 p-3.5">
          <div className="flex items-center gap-1.5 text-xs font-medium text-neutral">
            <Database className="h-3.5 w-3.5 text-blue-400" />
            <span>Buckets Breakdown</span>
          </div>
          {summary.snapshots.length === 0 ? (
            <p className="mt-2 text-xs text-neutral">
              No snapshot cached yet. Click Refresh to index buckets.
            </p>
          ) : (
            <div className="mt-2 space-y-1.5">
              {summary.snapshots.map((snap) => (
                <div
                  key={snap.bucket_name}
                  className="flex items-center justify-between gap-2 text-xs"
                >
                  <span
                    className="truncate font-mono text-[11px] text-neutral"
                    title={snap.bucket_name}
                  >
                    {snap.bucket_name}
                  </span>
                  <span className="shrink-0 font-semibold text-white">
                    {formatBytes(snap.total_bytes)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-neutral/15 bg-black/40 p-3.5">
          <div className="flex items-center gap-1.5 text-xs font-medium text-neutral">
            <DollarSign className="h-3.5 w-3.5 text-emerald-400" />
            <span>
              MTD Billing{" "}
              {summary.billing ? `(${summary.billing.period_month})` : ""}
            </span>
          </div>
          <p className="mt-2 font-serif text-xl font-bold text-white">
            {formatUsd(summary.billing?.mtd_net_usd)}{" "}
            <span className="text-xs font-normal text-neutral">net</span>
          </p>
          <p className="mt-1 text-[11px] text-neutral">
            Gross {formatUsd(summary.billing?.mtd_gross_usd)} · Credits{" "}
            {formatUsd(summary.billing?.credits_used_usd)}
            {summary.billing?.forecast_usd !== null &&
            summary.billing?.forecast_usd !== undefined
              ? ` · Forecast ${formatUsd(summary.billing.forecast_usd)}`
              : ""}
          </p>
        </div>
      </div>
    </div>
  );
}
