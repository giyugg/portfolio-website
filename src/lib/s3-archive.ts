import crypto from "node:crypto";
import {
  GetBucketLocationCommand,
  ListBucketsCommand,
  ListObjectsV2Command,
  S3Client,
} from "@aws-sdk/client-s3";
import {
  CostExplorerClient,
  GetCostAndUsageCommand,
  GetCostForecastCommand,
} from "@aws-sdk/client-cost-explorer";
import { ensureSchema, getDb } from "@lib/db";

export interface S3BucketSnapshot {
  bucket_name: string;
  object_count: number;
  total_bytes: number;
  storage_class_breakdown: Record<string, { count: number; bytes: number }>;
  synced_at: string;
}

export interface S3BillingCache {
  period_month: string;
  mtd_gross_usd: number;
  mtd_net_usd: number;
  credits_used_usd: number;
  forecast_usd: number | null;
  synced_at: string;
}

export interface S3SummaryResponse {
  configured: boolean;
  buckets: string[];
  snapshots: S3BucketSnapshot[];
  billing: S3BillingCache | null;
  totalObjects: number;
  totalBytes: number;
}

export interface S3FolderItem {
  prefix: string;
  name: string;
  object_count: number;
  total_bytes: number;
}

export interface S3ObjectItem {
  bucket_name: string;
  object_key: string;
  name: string;
  parent_prefix: string;
  size_bytes: number;
  storage_class: string;
  last_modified: string | null;
  restore_status: "NONE" | "IN_PROGRESS" | "RESTORED";
  restore_expiry: string | null;
}

export interface S3BatchSyncResult {
  done: boolean;
  bucketName: string;
  nextBucketIndex: number;
  nextContinuationToken: string | null;
  syncRunId: string;
  processedInBatch: number;
  totalBuckets: number;
}

function getEnv(name: string): string | undefined {
  return (
    (import.meta.env as Record<string, string | undefined>)[name] ??
    process.env[name]
  );
}

export function getConfiguredS3Buckets(): string[] {
  const raw = getEnv("AWS_S3_BUCKETS");
  if (!raw) return [];
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export function isS3ArchiveConfigured(): boolean {
  return Boolean(
    getEnv("AWS_ACCESS_KEY_ID") && getEnv("AWS_SECRET_ACCESS_KEY"),
  );
}

function getS3Client(regionOverride?: string): S3Client {
  const accessKeyId = getEnv("AWS_ACCESS_KEY_ID");
  const secretAccessKey = getEnv("AWS_SECRET_ACCESS_KEY");
  const region = regionOverride || getEnv("AWS_REGION") || "us-east-1";

  if (!accessKeyId || !secretAccessKey) {
    throw new Error("Missing AWS_ACCESS_KEY_ID or AWS_SECRET_ACCESS_KEY.");
  }

  return new S3Client({
    region,
    credentials: { accessKeyId, secretAccessKey },
  });
}

export async function discoverS3Buckets(): Promise<string[]> {
  const explicit = getConfiguredS3Buckets();
  if (explicit.length > 0) return explicit;
  if (!isS3ArchiveConfigured()) return [];

  const s3 = getS3Client();
  const res = await s3.send(new ListBucketsCommand({}));
  return (res.Buckets ?? [])
    .map((b) => b.Name)
    .filter((name): name is string => Boolean(name))
    .sort((a, b) => a.localeCompare(b));
}

async function getS3ClientForBucket(bucketName: string): Promise<S3Client> {
  const baseClient = getS3Client();
  try {
    const loc = await baseClient.send(
      new GetBucketLocationCommand({ Bucket: bucketName }),
    );
    const region = loc.LocationConstraint || "us-east-1";
    return getS3Client(region);
  } catch {
    return baseClient;
  }
}

function getCostExplorerClient(): CostExplorerClient {
  const accessKeyId = getEnv("AWS_ACCESS_KEY_ID");
  const secretAccessKey = getEnv("AWS_SECRET_ACCESS_KEY");

  if (!accessKeyId || !secretAccessKey) {
    throw new Error("Missing AWS_ACCESS_KEY_ID or AWS_SECRET_ACCESS_KEY.");
  }

  // AWS Cost Explorer endpoint is always us-east-1
  return new CostExplorerClient({
    region: "us-east-1",
    credentials: { accessKeyId, secretAccessKey },
  });
}

function getParentPrefix(key: string): string {
  const idx = key.lastIndexOf("/");
  return idx === -1 ? "" : key.slice(0, idx + 1);
}

function formatDateYMD(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export async function syncS3Billing(): Promise<S3BillingCache | null> {
  if (!isS3ArchiveConfigured()) return null;
  await ensureSchema();

  const ce = getCostExplorerClient();
  const now = new Date();
  const periodMonth = now.toISOString().slice(0, 7);
  const start = `${periodMonth}-01`;
  const tomorrow = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1),
  );
  const end = formatDateYMD(tomorrow);

  let mtdGross = 0;
  let creditsUsed = 0;

  try {
    const costRes = await ce.send(
      new GetCostAndUsageCommand({
        TimePeriod: { Start: start, End: end },
        Granularity: "MONTHLY",
        Metrics: ["UnblendedCost"],
        GroupBy: [{ Type: "DIMENSION", Key: "RECORD_TYPE" }],
      }),
    );

    const groups = costRes.ResultsByTime?.[0]?.Groups ?? [];
    for (const group of groups) {
      const recordType = group.Keys?.[0] ?? "";
      const amount = Number(group.Metrics?.UnblendedCost?.Amount ?? 0);
      if (recordType === "Credit" || amount < 0) {
        creditsUsed += Math.abs(amount);
      } else {
        mtdGross += amount;
      }
    }
  } catch (err) {
    console.warn("[s3-archive] GetCostAndUsage failed:", err);
  }

  const mtdNet = Math.max(0, mtdGross - creditsUsed);

  let forecastUsd: number | null = null;
  try {
    const monthEnd = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1),
    );
    if (tomorrow < monthEnd) {
      const forecastRes = await ce.send(
        new GetCostForecastCommand({
          TimePeriod: { Start: end, End: formatDateYMD(monthEnd) },
          Metric: "UNBLENDED_COST",
          Granularity: "MONTHLY",
        }),
      );
      const val = Number(forecastRes.Total?.Amount);
      if (Number.isFinite(val)) forecastUsd = val;
    }
  } catch {
    // Cost Forecast commonly fails on day 1-2 of the month or on $0 accounts
    forecastUsd = null;
  }

  const syncedAt = now.toISOString();
  const db = getDb();
  await db.execute({
    sql: `
      INSERT INTO s3_billing_cache (period_month, mtd_gross_usd, mtd_net_usd, credits_used_usd, forecast_usd, synced_at)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(period_month) DO UPDATE SET
        mtd_gross_usd = excluded.mtd_gross_usd,
        mtd_net_usd = excluded.mtd_net_usd,
        credits_used_usd = excluded.credits_used_usd,
        forecast_usd = excluded.forecast_usd,
        synced_at = excluded.synced_at
    `,
    args: [periodMonth, mtdGross, mtdNet, creditsUsed, forecastUsd, syncedAt],
  });

  return {
    period_month: periodMonth,
    mtd_gross_usd: mtdGross,
    mtd_net_usd: mtdNet,
    credits_used_usd: creditsUsed,
    forecast_usd: forecastUsd,
    synced_at: syncedAt,
  };
}

export async function syncS3BucketBatch(opts: {
  bucketIndex?: number;
  continuationToken?: string | null;
  syncRunId?: string;
  maxPages?: number;
}): Promise<S3BatchSyncResult> {
  if (!isS3ArchiveConfigured()) {
    throw new Error("AWS S3 credentials are not configured.");
  }

  await ensureSchema();
  const buckets = await discoverS3Buckets();
  const bucketIndex = Math.max(0, opts.bucketIndex ?? 0);
  const syncRunId = opts.syncRunId || crypto.randomUUID();
  const maxPages = Math.max(1, Math.min(opts.maxPages ?? 5, 10));

  if (buckets.length === 0 || bucketIndex >= buckets.length) {
    return {
      done: true,
      bucketName: buckets[buckets.length - 1] ?? "",
      nextBucketIndex: buckets.length,
      nextContinuationToken: null,
      syncRunId,
      processedInBatch: 0,
      totalBuckets: buckets.length,
    };
  }

  const bucketName = buckets[bucketIndex];
  const s3 = await getS3ClientForBucket(bucketName);
  const db = getDb();

  let token: string | undefined = opts.continuationToken || undefined;
  let pages = 0;
  let processedInBatch = 0;
  let bucketFinished = false;

  while (pages < maxPages) {
    const res = await s3.send(
      new ListObjectsV2Command({
        Bucket: bucketName,
        MaxKeys: 1000,
        ContinuationToken: token,
        OptionalObjectAttributes: ["RestoreStatus"],
      }),
    );

    const contents = res.Contents ?? [];
    const statements = [];

    for (const item of contents) {
      const key = item.Key;
      if (!key) continue;

      const parentPrefix = getParentPrefix(key);
      const sizeBytes = Number(item.Size ?? 0);
      const storageClass = String(item.StorageClass ?? "STANDARD");
      const lastModified = item.LastModified
        ? item.LastModified.toISOString()
        : null;
      const etag = item.ETag ? item.ETag.replace(/"/g, "") : null;

      let restoreStatus: "NONE" | "IN_PROGRESS" | "RESTORED" = "NONE";
      let restoreExpiry: string | null = null;
      if (item.RestoreStatus?.IsRestoreInProgress) {
        restoreStatus = "IN_PROGRESS";
      } else if (item.RestoreStatus?.RestoreExpiryDate) {
        restoreStatus = "RESTORED";
        restoreExpiry = item.RestoreStatus.RestoreExpiryDate.toISOString();
      }

      statements.push({
        sql: `
          INSERT INTO s3_objects (
            bucket_name, object_key, parent_prefix, size_bytes,
            storage_class, last_modified, etag, restore_status, restore_expiry, sync_run_id
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(bucket_name, object_key) DO UPDATE SET
            parent_prefix = excluded.parent_prefix,
            size_bytes = excluded.size_bytes,
            storage_class = excluded.storage_class,
            last_modified = excluded.last_modified,
            etag = excluded.etag,
            restore_status = excluded.restore_status,
            restore_expiry = excluded.restore_expiry,
            sync_run_id = excluded.sync_run_id
        `,
        args: [
          bucketName,
          key,
          parentPrefix,
          sizeBytes,
          storageClass,
          lastModified,
          etag,
          restoreStatus,
          restoreExpiry,
          syncRunId,
        ],
      });
    }

    // Write in chunks of 200 to keep Turso batch payloads small
    for (let i = 0; i < statements.length; i += 200) {
      await db.batch(statements.slice(i, i + 200), "write");
    }

    processedInBatch += statements.length;
    pages += 1;

    if (!res.IsTruncated || !res.NextContinuationToken) {
      bucketFinished = true;
      token = undefined;
      break;
    }

    token = res.NextContinuationToken;
  }

  if (bucketFinished) {
    // Remove deleted objects from previous syncs
    await db.execute({
      sql: "DELETE FROM s3_objects WHERE bucket_name = ? AND sync_run_id != ?",
      args: [bucketName, syncRunId],
    });

    // Recompute snapshot totals for this bucket
    const aggRes = await db.execute({
      sql: `
        SELECT storage_class, COUNT(*) AS cnt, COALESCE(SUM(size_bytes), 0) AS bytes
        FROM s3_objects
        WHERE bucket_name = ?
        GROUP BY storage_class
      `,
      args: [bucketName],
    });

    let totalCount = 0;
    let totalBytes = 0;
    const breakdown: Record<string, { count: number; bytes: number }> = {};

    for (const row of aggRes.rows) {
      const sc = String(row.storage_class ?? "STANDARD");
      const cnt = Number(row.cnt ?? 0);
      const bytes = Number(row.bytes ?? 0);
      totalCount += cnt;
      totalBytes += bytes;
      breakdown[sc] = { count: cnt, bytes };
    }

    await db.execute({
      sql: `
        INSERT INTO s3_snapshots (bucket_name, object_count, total_bytes, storage_class_breakdown, synced_at)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(bucket_name) DO UPDATE SET
          object_count = excluded.object_count,
          total_bytes = excluded.total_bytes,
          storage_class_breakdown = excluded.storage_class_breakdown,
          synced_at = excluded.synced_at
      `,
      args: [
        bucketName,
        totalCount,
        totalBytes,
        JSON.stringify(breakdown),
        new Date().toISOString(),
      ],
    });

    const nextBucketIndex = bucketIndex + 1;
    const done = nextBucketIndex >= buckets.length;

    return {
      done,
      bucketName,
      nextBucketIndex,
      nextContinuationToken: null,
      syncRunId,
      processedInBatch,
      totalBuckets: buckets.length,
    };
  }

  return {
    done: false,
    bucketName,
    nextBucketIndex: bucketIndex,
    nextContinuationToken: token ?? null,
    syncRunId,
    processedInBatch,
    totalBuckets: buckets.length,
  };
}

export async function getS3Summary(): Promise<S3SummaryResponse> {
  const configured = isS3ArchiveConfigured();
  await ensureSchema();
  const db = getDb();

  const [snapRes, billRes] = await Promise.all([
    db.execute("SELECT * FROM s3_snapshots ORDER BY bucket_name ASC"),
    db.execute(
      "SELECT * FROM s3_billing_cache ORDER BY period_month DESC LIMIT 1",
    ),
  ]);

  const snapshots: S3BucketSnapshot[] = snapRes.rows.map((r) => {
    let breakdown: Record<string, { count: number; bytes: number }> = {};
    try {
      breakdown = JSON.parse(String(r.storage_class_breakdown ?? "{}"));
    } catch {
      breakdown = {};
    }
    return {
      bucket_name: String(r.bucket_name),
      object_count: Number(r.object_count ?? 0),
      total_bytes: Number(r.total_bytes ?? 0),
      storage_class_breakdown: breakdown,
      synced_at: String(r.synced_at),
    };
  });

  const explicitBuckets = getConfiguredS3Buckets();
  const discovered =
    explicitBuckets.length > 0
      ? explicitBuckets
      : configured
        ? await discoverS3Buckets().catch(() => [])
        : [];
  const buckets = [
    ...new Set([...discovered, ...snapshots.map((s) => s.bucket_name)]),
  ].sort((a, b) => a.localeCompare(b));

  const totalObjects = snapshots.reduce((acc, s) => acc + s.object_count, 0);
  const totalBytes = snapshots.reduce((acc, s) => acc + s.total_bytes, 0);

  let billing: S3BillingCache | null = null;
  if (billRes.rows.length > 0) {
    const b = billRes.rows[0];
    billing = {
      period_month: String(b.period_month),
      mtd_gross_usd: Number(b.mtd_gross_usd ?? 0),
      mtd_net_usd: Number(b.mtd_net_usd ?? 0),
      credits_used_usd: Number(b.credits_used_usd ?? 0),
      forecast_usd: b.forecast_usd !== null ? Number(b.forecast_usd) : null,
      synced_at: String(b.synced_at),
    };
  }

  return {
    configured,
    buckets,
    snapshots,
    billing,
    totalObjects,
    totalBytes,
  };
}

export async function getS3ObjectsPage(opts: {
  bucket: string;
  prefix?: string;
  search?: string;
  sort?: "size_desc" | "name_asc" | "date_desc";
  limit?: number;
  offset?: number;
}): Promise<{
  folders: S3FolderItem[];
  objects: S3ObjectItem[];
  hasMore: boolean;
}> {
  await ensureSchema();
  const db = getDb();
  const bucket = opts.bucket;
  const prefix = opts.prefix ?? "";
  const search = opts.search?.trim() ?? "";
  const sort = opts.sort ?? "size_desc";
  const limit = Math.max(1, Math.min(opts.limit ?? 100, 200));
  const offset = Math.max(0, opts.offset ?? 0);

  const orderBy =
    sort === "name_asc"
      ? "object_key ASC"
      : sort === "date_desc"
        ? "last_modified DESC, object_key ASC"
        : "size_bytes DESC, object_key ASC";

  if (search) {
    const likePattern = `%${search.toLowerCase()}%`;
    const res = await db.execute({
      sql: `
        SELECT * FROM s3_objects
        WHERE bucket_name = ? AND LOWER(object_key) LIKE ?
        ORDER BY ${orderBy}
        LIMIT ? OFFSET ?
      `,
      args: [bucket, likePattern, limit + 1, offset],
    });

    const hasMore = res.rows.length > limit;
    const rows = hasMore ? res.rows.slice(0, limit) : res.rows;

    return {
      folders: [],
      objects: rows.map((r) => ({
        bucket_name: String(r.bucket_name),
        object_key: String(r.object_key),
        name: String(r.object_key),
        parent_prefix: String(r.parent_prefix ?? ""),
        size_bytes: Number(r.size_bytes ?? 0),
        storage_class: String(r.storage_class ?? "STANDARD"),
        last_modified: r.last_modified ? String(r.last_modified) : null,
        restore_status:
          r.restore_status === "RESTORED" || r.restore_status === "IN_PROGRESS"
            ? r.restore_status
            : "NONE",
        restore_expiry: r.restore_expiry ? String(r.restore_expiry) : null,
      })),
      hasMore,
    };
  }

  const prefixLen = prefix.length;
  const prefixLike = `${prefix}%`;

  const folderOrder =
    sort === "name_asc" ? "folder_prefix ASC" : "total_bytes DESC";

  const [folderRes, objRes] = await Promise.all([
    offset === 0
      ? db.execute({
          sql: `
            SELECT
              ? || substr(parent_prefix, ? + 1, instr(substr(parent_prefix, ? + 1), '/')) AS folder_prefix,
              COUNT(*) AS object_count,
              COALESCE(SUM(size_bytes), 0) AS total_bytes
            FROM s3_objects
            WHERE bucket_name = ?
              AND parent_prefix LIKE ?
              AND length(parent_prefix) > ?
            GROUP BY folder_prefix
            ORDER BY ${folderOrder}
          `,
          args: [prefix, prefixLen, prefixLen, bucket, prefixLike, prefixLen],
        })
      : Promise.resolve({ rows: [] }),
    db.execute({
      sql: `
        SELECT * FROM s3_objects
        WHERE bucket_name = ? AND parent_prefix = ?
        ORDER BY ${orderBy}
        LIMIT ? OFFSET ?
      `,
      args: [bucket, prefix, limit + 1, offset],
    }),
  ]);

  const folders: S3FolderItem[] = folderRes.rows
    .map((r) => {
      const folderPrefix = String(r.folder_prefix ?? "");
      const name = folderPrefix.slice(prefixLen).replace(/\/$/, "");
      return {
        prefix: folderPrefix,
        name,
        object_count: Number(r.object_count ?? 0),
        total_bytes: Number(r.total_bytes ?? 0),
      };
    })
    .filter((f) => f.name.length > 0);

  const hasMore = objRes.rows.length > limit;
  const rows = hasMore ? objRes.rows.slice(0, limit) : objRes.rows;

  const objects: S3ObjectItem[] = rows.map((r) => {
    const key = String(r.object_key);
    return {
      bucket_name: String(r.bucket_name),
      object_key: key,
      name: key.slice(prefixLen),
      parent_prefix: String(r.parent_prefix ?? ""),
      size_bytes: Number(r.size_bytes ?? 0),
      storage_class: String(r.storage_class ?? "STANDARD"),
      last_modified: r.last_modified ? String(r.last_modified) : null,
      restore_status:
        r.restore_status === "RESTORED" || r.restore_status === "IN_PROGRESS"
          ? r.restore_status
          : "NONE",
      restore_expiry: r.restore_expiry ? String(r.restore_expiry) : null,
    };
  });

  return { folders, objects, hasMore };
}
