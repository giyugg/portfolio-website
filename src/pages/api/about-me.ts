import type { APIRoute } from "astro";
import { SITE_CONTENT } from "@config";
import { listR2Images } from "@lib/r2";

export const prerender = false;

export const GET: APIRoute = async () => {
  try {
    const images = await listR2Images(
      SITE_CONTENT.about.carouselPrefix ?? "about-me/",
      SITE_CONTENT.about.carouselBaseUrl,
    );
    return new Response(JSON.stringify({ images }), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
      },
    });
  } catch (err) {
    console.error("[/api/about-me] Failed to list R2 images:", err);
    return new Response(JSON.stringify({ images: [] }), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
      },
    });
  }
};
