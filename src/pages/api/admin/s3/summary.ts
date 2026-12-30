import type { APIRoute } from "astro";
import { getS3Summary } from "@lib/s3-archive";

export const prerender = false;

export const GET: APIRoute = async () => {
  try {
    const summary = await getS3Summary();
    return new Response(JSON.stringify(summary), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load S3 archive summary";
    console.error("[GET /api/admin/s3/summary]", err);
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  }
};
