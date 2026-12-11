import type { APIRoute } from "astro";
import { buildGoogleAuthRedirect } from "@lib/auth";

export const prerender = false;

export const GET: APIRoute = async ({ url }) => {
  const rawNext = url.searchParams.get("next") || "/admin";
  const next = rawNext.startsWith("/admin") && !rawNext.startsWith("//") ? rawNext : "/admin";

  try {
    const { url: target, setCookie } = await buildGoogleAuthRedirect(
      url.origin,
      next,
      import.meta.env.PROD,
    );
    return new Response(null, {
      status: 302,
      headers: { Location: target, "Set-Cookie": setCookie },
    });
  } catch (err) {
    console.error("[api/auth/google] Error:", err);
    return new Response(null, {
      status: 302,
      headers: { Location: "/admin/login?error=config" },
    });
  }
};
