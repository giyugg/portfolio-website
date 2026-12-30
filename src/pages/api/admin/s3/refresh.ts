import type { APIRoute } from "astro";
import {
  isS3ArchiveConfigured,
  syncS3Billing,
  syncS3BucketBatch,
} from "@lib/s3-archive";

export const prerender = false;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

// Daily Vercel Cron handler (refreshes Cost Explorer billing cache)
export const GET: APIRoute = async () => {
  if (!isS3ArchiveConfigured()) {
    return json(200, { ok: true, skipped: true, reason: "AWS S3 not configured" });
  }

  try {
    const billing = await syncS3Billing();
    return json(200, { ok: true, billing });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Cron refresh failed";
    console.error("[GET /api/admin/s3/refresh]", err);
    return json(502, { error: message });
  }
};

// Manual cursor-resumable batch sync from /admin UI
export const POST: APIRoute = async ({ request }) => {
  if (!isS3ArchiveConfigured()) {
    return json(400, { error: "AWS S3 credentials are not configured." });
  }

  try {
    const body = (await request.json().catch(() => ({}))) as {
      bucketIndex?: number;
      continuationToken?: string | null;
      syncRunId?: string;
    };

    const bucketIndex = Number(body.bucketIndex ?? 0) || 0;
    const continuationToken = body.continuationToken ?? null;

    if (bucketIndex === 0 && !continuationToken) {
      await syncS3Billing();
    }

    const result = await syncS3BucketBatch({
      bucketIndex,
      continuationToken,
      syncRunId: body.syncRunId,
      maxPages: 5,
    });

    return json(200, result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "S3 sync failed";
    console.error("[POST /api/admin/s3/refresh]", err);
    return json(502, { error: message });
  }
};
