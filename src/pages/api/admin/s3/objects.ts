import type { APIRoute } from "astro";
import { getS3ObjectsPage, getS3Summary } from "@lib/s3-archive";

export const prerender = false;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

export const GET: APIRoute = async ({ url }) => {
  let bucket = url.searchParams.get("bucket") || "";
  if (!bucket) {
    const summary = await getS3Summary();
    bucket = summary.buckets[0] || "";
  }
  if (!bucket) return json(400, { error: "Missing bucket parameter." });

  const prefix = url.searchParams.get("prefix") ?? "";
  const search = url.searchParams.get("search") ?? "";
  const rawSort = url.searchParams.get("sort");
  const sort =
    rawSort === "name_asc" || rawSort === "date_desc" ? rawSort : "size_desc";
  const limit = Number(url.searchParams.get("limit") ?? "100") || 100;
  const offset = Number(url.searchParams.get("offset") ?? "0") || 0;

  try {
    const page = await getS3ObjectsPage({
      bucket,
      prefix,
      search,
      sort,
      limit,
      offset,
    });
    return json(200, { bucket, prefix, ...page });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load S3 objects";
    console.error("[GET /api/admin/s3/objects]", err);
    return json(500, { error: message });
  }
};
