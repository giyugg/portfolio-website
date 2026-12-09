import type { APIRoute } from "astro";
import { getR2QuotaReport } from "@lib/r2-quota";

export const prerender = false;

export const GET: APIRoute = async ({ url }) => {
  const forceRefresh = url.searchParams.get("refresh") === "1";

  try {
    const report = await getR2QuotaReport(forceRefresh);
    return new Response(JSON.stringify(report), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load R2 quota metrics";
    console.error("[/api/admin/r2-quota]", err);
    return new Response(JSON.stringify({ error: message }), {
      status: 502,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      },
    });
  }
};
