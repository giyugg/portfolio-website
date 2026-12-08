import type { APIRoute } from "astro";
import { getPostBySlug, getPostMediaPage, type MediaFilter } from "@lib/blog-queries";

export const prerender = false;

const VALID_FILTERS = new Set<MediaFilter>(["all", "highlights", "images", "videos"]);

export const GET: APIRoute = async ({ params, url }) => {
  const slug = params.slug?.trim();
  if (!slug) {
    return new Response(JSON.stringify({ error: "Missing post slug" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    const post = await getPostBySlug(slug, false);
    if (!post) {
      return new Response(JSON.stringify({ error: "Post not found" }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }

    const offset = Number(url.searchParams.get("offset") ?? "0") || 0;
    const limit = Number(url.searchParams.get("limit") ?? "48") || 48;
    const rawFilter = (url.searchParams.get("filter") ?? "all") as MediaFilter;
    const filter: MediaFilter = VALID_FILTERS.has(rawFilter) ? rawFilter : "all";

    const page = await getPostMediaPage(post.id, { offset, limit, filter });

    return new Response(JSON.stringify(page), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "public, max-age=30, stale-while-revalidate=60",
      },
    });
  } catch (err) {
    console.error("[api/posts/media] Error:", err);
    return new Response(JSON.stringify({ error: "Failed to load media" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
