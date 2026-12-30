import { ensureSchema, getDb } from "@lib/db";

const CLOUDFLARE_GRAPHQL_ENDPOINT = "https://api.cloudflare.com/client/v4/graphql";
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

// Cloudflare R2 Free Tier (account-wide monthly allowances)
export const R2_FREE_TIER = {
  storageBytes: 10 * 1_000_000_000, // 10 GB-month / month (decimal GB)
  classAOps: 1_000_000, // 1 million requests / month
  classBOps: 10_000_000, // 10 million requests / month
} as const;

// Standard R2 pay-as-you-go overage rates (USD)
export const R2_OVERAGE_RATES = {
  storagePerGbUsd: 0.015,
  classAPerMillionUsd: 4.5,
  classBPerMillionUsd: 0.36,
} as const;

// Cloudflare R2 operation class mappings
// https://developers.cloudflare.com/r2/pricing/#class-a-operations
const CLASS_A_ACTIONS = new Set([
  "ListBuckets",
  "PutBucket",
  "ListObjects",
  "ListObjectsV2",
  "PutObject",
  "CopyObject",
  "CompleteMultipartUpload",
  "CreateMultipartUpload",
  "LifecycleStorageTierTransition",
  "ListMultipartUploads",
  "UploadPart",
  "UploadPartCopy",
  "ListParts",
  "PutBucketEncryption",
  "PutBucketCors",
  "PutBucketLifecycleConfiguration",
  "PutBucketDomainCustom",
  "PutBucketDomainManaged",
  "PutBucketSippy",
  "PutBucketLock",
  "PutBucketNotification",
]);

const CLASS_B_ACTIONS = new Set([
  "HeadBucket",
  "HeadObject",
  "GetObject",
  "UsageSummary",
  "GetBucketEncryption",
  "GetBucketLocation",
  "GetBucketCors",
  "GetBucketLifecycleConfiguration",
  "GetBucketDomainCustom",
  "GetBucketDomainManaged",
  "GetBucketSippy",
  "GetBucketLock",
  "GetBucketNotification",
]);

const FREE_ACTIONS = new Set([
  "DeleteObject",
  "DeleteObjects",
  "DeleteBucket",
  "AbortMultipartUpload",
]);

export type R2OperationClass = "A" | "B" | "free" | "other";

export function classifyR2Action(actionType: string): R2OperationClass {
  if (CLASS_A_ACTIONS.has(actionType)) return "A";
  if (CLASS_B_ACTIONS.has(actionType)) return "B";
  if (FREE_ACTIONS.has(actionType)) return "free";
  return "other";
}

export interface R2BucketQuota {
  name: string;
  storageBytes: number;
  payloadBytes: number;
  metadataBytes: number;
  objectCount: number;
  classAOps: number;
  classBOps: number;
  freeOps: number;
}

export interface R2ActionBreakdown {
  actionType: string;
  opClass: R2OperationClass;
  requests: number;
}

export interface R2QuotaReport {
  configured: boolean;
  error?: string;
  fetchedAt: string;
  cached: boolean;
  billingPeriod: {
    label: string;
    start: string;
    end: string;
    daysElapsed: number;
    daysInMonth: number;
    daysRemaining: number;
  };
  configuredBucket: string | null;
  account: {
    storageBytes: number;
    payloadBytes: number;
    metadataBytes: number;
    objectCount: number;
    classAOps: number;
    classBOps: number;
    freeOps: number;
  };
  bucket: {
    name: string | null;
    storageBytes: number;
    objectCount: number;
    classAOps: number;
    classBOps: number;
  };
  limits: {
    storageBytes: number;
    classAOps: number;
    classBOps: number;
  };
  estimatedOverageUsd: {
    storage: number;
    classA: number;
    classB: number;
    total: number;
  };
  buckets: R2BucketQuota[];
  topActions: R2ActionBreakdown[];
  fallbackDbStorage?: {
    totalBytes: number;
    mediaCount: number;
  };
}

function getEnv(name: string): string | undefined {
  return (import.meta.env as Record<string, string | undefined>)[name] ?? process.env[name];
}

function getBillingPeriod(now: Date) {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const start = new Date(Date.UTC(year, month, 1, 0, 0, 0));
  const nextMonthStart = new Date(Date.UTC(year, month + 1, 1, 0, 0, 0));
  const daysInMonth = Math.round(
    (nextMonthStart.getTime() - start.getTime()) / (24 * 60 * 60 * 1000),
  );
  const daysElapsed = Math.max(1, now.getUTCDate());
  const daysRemaining = Math.max(0, daysInMonth - daysElapsed);
  const label = start.toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

  return {
    label,
    startDate: start,
    start: start.toISOString(),
    end: now.toISOString(),
    daysElapsed,
    daysInMonth,
    daysRemaining,
  };
}

async function getFallbackDbStorage(): Promise<{ totalBytes: number; mediaCount: number }> {
  try {
    await ensureSchema();
    const db = getDb();
    const res = await db.execute(
      `SELECT COALESCE(SUM(size_bytes), 0) AS total_bytes, COUNT(*) AS media_count FROM media`,
    );
    const row = res.rows[0] as Record<string, unknown> | undefined;
    return {
      totalBytes: Number(row?.total_bytes ?? 0),
      mediaCount: Number(row?.media_count ?? 0),
    };
  } catch {
    return { totalBytes: 0, mediaCount: 0 };
  }
}

interface CloudflareGraphQLResponse {
  data?: {
    viewer?: {
      accounts?: Array<{
        r2StorageAdaptiveGroups?: Array<{
          dimensions?: {
            bucketName?: string;
            datetime?: string;
          };
          max?: {
            payloadSize?: number;
            metadataSize?: number;
            objectCount?: number;
          };
        }>;
        r2OperationsAdaptiveGroups?: Array<{
          dimensions?: {
            bucketName?: string;
            actionType?: string;
          };
          sum?: {
            requests?: number;
          };
        }>;
      }>;
    };
  };
  errors?: Array<{ message?: string }>;
}

const R2_QUOTA_GRAPHQL_QUERY = `
  query GetR2Quota(
    $accountTag: String!
    $opsStart: DateTime!
    $storageStart: DateTime!
    $end: DateTime!
  ) {
    viewer {
      accounts(filter: { accountTag: $accountTag }) {
        r2StorageAdaptiveGroups(
          limit: 1000
          filter: { datetime_geq: $storageStart, datetime_leq: $end }
          orderBy: [datetime_DESC]
        ) {
          dimensions {
            bucketName
            datetime
          }
          max {
            payloadSize
            metadataSize
            objectCount
          }
        }
        r2OperationsAdaptiveGroups(
          limit: 10000
          filter: { datetime_geq: $opsStart, datetime_leq: $end }
        ) {
          dimensions {
            bucketName
            actionType
          }
          sum {
            requests
          }
        }
      }
    }
  }
`;

let cachedReport: { report: R2QuotaReport; expiresAt: number } | null = null;

function computeOverages(storageBytes: number, classAOps: number, classBOps: number) {
  const excessStorageGb = Math.max(0, storageBytes - R2_FREE_TIER.storageBytes) / 1_000_000_000;
  const excessClassAMillions = Math.max(0, classAOps - R2_FREE_TIER.classAOps) / 1_000_000;
  const excessClassBMillions = Math.max(0, classBOps - R2_FREE_TIER.classBOps) / 1_000_000;

  const storage = excessStorageGb * R2_OVERAGE_RATES.storagePerGbUsd;
  const classA = excessClassAMillions * R2_OVERAGE_RATES.classAPerMillionUsd;
  const classB = excessClassBMillions * R2_OVERAGE_RATES.classBPerMillionUsd;

  return {
    storage: Number(storage.toFixed(4)),
    classA: Number(classA.toFixed(4)),
    classB: Number(classB.toFixed(4)),
    total: Number((storage + classA + classB).toFixed(4)),
  };
}

export async function getR2QuotaReport(forceRefresh = false): Promise<R2QuotaReport> {
  const now = new Date();
  const billing = getBillingPeriod(now);
  const accountId = getEnv("R2_ACCOUNT_ID")?.trim();
  const apiToken = getEnv("CLOUDFLARE_API_TOKEN")?.trim();
  const configuredBucket = getEnv("R2_BUCKET_NAME")?.trim() || null;

  if (!accountId || !apiToken) {
    const fallbackDbStorage = await getFallbackDbStorage();
    return {
      configured: false,
      fetchedAt: now.toISOString(),
      cached: false,
      billingPeriod: {
        label: billing.label,
        start: billing.start,
        end: billing.end,
        daysElapsed: billing.daysElapsed,
        daysInMonth: billing.daysInMonth,
        daysRemaining: billing.daysRemaining,
      },
      configuredBucket,
      account: {
        storageBytes: 0,
        payloadBytes: 0,
        metadataBytes: 0,
        objectCount: 0,
        classAOps: 0,
        classBOps: 0,
        freeOps: 0,
      },
      bucket: {
        name: configuredBucket,
        storageBytes: 0,
        objectCount: 0,
        classAOps: 0,
        classBOps: 0,
      },
      limits: { ...R2_FREE_TIER },
      estimatedOverageUsd: { storage: 0, classA: 0, classB: 0, total: 0 },
      buckets: [],
      topActions: [],
      fallbackDbStorage,
    };
  }

  if (!forceRefresh && cachedReport && Date.now() < cachedReport.expiresAt) {
    return { ...cachedReport.report, cached: true };
  }

  // Ensure storage lookback covers at least 48 hours (helpful on the 1st of the month)
  // while staying within Cloudflare's 31-day max query range.
  const fortyEightHoursAgo = new Date(now.getTime() - 48 * 60 * 60 * 1000);
  const storageStart =
    fortyEightHoursAgo.getTime() < billing.startDate.getTime()
      ? fortyEightHoursAgo.toISOString()
      : billing.start;

  const response = await fetch(CLOUDFLARE_GRAPHQL_ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      query: R2_QUOTA_GRAPHQL_QUERY,
      variables: {
        accountTag: accountId,
        opsStart: billing.start,
        storageStart,
        end: billing.end,
      },
    }),
  });

  if (!response.ok) {
    throw new Error(
      `Cloudflare GraphQL API returned HTTP ${response.status} ${response.statusText}`,
    );
  }

  const payload = (await response.json()) as CloudflareGraphQLResponse;

  if (payload.errors && payload.errors.length > 0) {
    const messages = payload.errors.map((e) => e.message || "Unknown GraphQL error").join("; ");
    throw new Error(`Cloudflare Analytics error: ${messages}`);
  }

  const accountNode = payload.data?.viewer?.accounts?.[0];
  const storageRows = accountNode?.r2StorageAdaptiveGroups ?? [];
  const opsRows = accountNode?.r2OperationsAdaptiveGroups ?? [];

  const bucketMap = new Map<string, R2BucketQuota>();
  const ensureBucket = (name: string): R2BucketQuota => {
    let entry = bucketMap.get(name);
    if (!entry) {
      entry = {
        name,
        storageBytes: 0,
        payloadBytes: 0,
        metadataBytes: 0,
        objectCount: 0,
        classAOps: 0,
        classBOps: 0,
        freeOps: 0,
      };
      bucketMap.set(name, entry);
    }
    return entry;
  };

  // Pick the most recent storage snapshot per bucket (rows are ordered datetime_DESC)
  const seenStorageBuckets = new Set<string>();
  for (const row of storageRows) {
    const bucketName = row.dimensions?.bucketName || "unknown";
    if (seenStorageBuckets.has(bucketName)) continue;
    seenStorageBuckets.add(bucketName);

    const payloadBytes = Number(row.max?.payloadSize ?? 0);
    const metadataBytes = Number(row.max?.metadataSize ?? 0);
    const objectCount = Number(row.max?.objectCount ?? 0);

    const entry = ensureBucket(bucketName);
    entry.payloadBytes = payloadBytes;
    entry.metadataBytes = metadataBytes;
    entry.storageBytes = payloadBytes + metadataBytes;
    entry.objectCount = objectCount;
  }

  // Aggregate monthly operations by bucket and by actionType
  const actionTotals = new Map<string, number>();
  for (const row of opsRows) {
    const bucketName = row.dimensions?.bucketName || "unknown";
    const actionType = row.dimensions?.actionType || "Unknown";
    const requests = Number(row.sum?.requests ?? 0);
    if (requests <= 0) continue;

    const opClass = classifyR2Action(actionType);
    const entry = ensureBucket(bucketName);
    if (opClass === "A") entry.classAOps += requests;
    else if (opClass === "B") entry.classBOps += requests;
    else if (opClass === "free") entry.freeOps += requests;

    actionTotals.set(actionType, (actionTotals.get(actionType) ?? 0) + requests);
  }

  const buckets = [...bucketMap.values()].sort((a, b) => {
    if (configuredBucket && a.name === configuredBucket) return -1;
    if (configuredBucket && b.name === configuredBucket) return 1;
    return b.storageBytes - a.storageBytes || b.classAOps + b.classBOps - (a.classAOps + a.classBOps);
  });

  const account = buckets.reduce(
    (acc, b) => {
      acc.storageBytes += b.storageBytes;
      acc.payloadBytes += b.payloadBytes;
      acc.metadataBytes += b.metadataBytes;
      acc.objectCount += b.objectCount;
      acc.classAOps += b.classAOps;
      acc.classBOps += b.classBOps;
      acc.freeOps += b.freeOps;
      return acc;
    },
    {
      storageBytes: 0,
      payloadBytes: 0,
      metadataBytes: 0,
      objectCount: 0,
      classAOps: 0,
      classBOps: 0,
      freeOps: 0,
    },
  );

  const matchedBucket = configuredBucket ? bucketMap.get(configuredBucket) : undefined;
  const bucket = {
    name: configuredBucket,
    storageBytes: matchedBucket?.storageBytes ?? 0,
    objectCount: matchedBucket?.objectCount ?? 0,
    classAOps: matchedBucket?.classAOps ?? 0,
    classBOps: matchedBucket?.classBOps ?? 0,
  };

  const topActions: R2ActionBreakdown[] = [...actionTotals.entries()]
    .map(([actionType, requests]) => ({
      actionType,
      opClass: classifyR2Action(actionType),
      requests,
    }))
    .sort((a, b) => b.requests - a.requests)
    .slice(0, 12);

  const report: R2QuotaReport = {
    configured: true,
    fetchedAt: now.toISOString(),
    cached: false,
    billingPeriod: {
      label: billing.label,
      start: billing.start,
      end: billing.end,
      daysElapsed: billing.daysElapsed,
      daysInMonth: billing.daysInMonth,
      daysRemaining: billing.daysRemaining,
    },
    configuredBucket,
    account,
    bucket,
    limits: { ...R2_FREE_TIER },
    estimatedOverageUsd: computeOverages(account.storageBytes, account.classAOps, account.classBOps),
    buckets,
    topActions,
  };

  cachedReport = {
    report,
    expiresAt: Date.now() + CACHE_TTL_MS,
  };

  return report;
}
