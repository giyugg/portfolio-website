import type { APIRoute } from "astro";
import {
  buildClearOauthCookie,
  buildSessionCookie,
  completeGoogleCallback,
  createAdminSessionToken,
} from "@lib/auth";

export const prerender = false;

export const GET: APIRoute = async ({ request, url }) => {
  const isProd = import.meta.env.PROD;
  const headers = new Headers();
  headers.append("Set-Cookie", buildClearOauthCookie(isProd));

  if (url.searchParams.get("error")) {
    headers.set("Location", "/admin/login?error=cancelled");
    return new Response(null, { status: 302, headers });
  }

  const result = await completeGoogleCallback(request, url);

  if (!result.ok) {
    headers.set("Location", `/admin/login?error=${result.reason}`);
    return new Response(null, { status: 302, headers });
  }

  const token = await createAdminSessionToken(result.identity);
  headers.append("Set-Cookie", buildSessionCookie(token, isProd));
  headers.set("Location", result.next);
  return new Response(null, { status: 302, headers });
};
