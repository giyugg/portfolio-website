import { defineMiddleware } from "astro:middleware";
import { verifyAdminRequest } from "@lib/auth";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

export const onRequest = defineMiddleware(async (context, next) => {
  const { pathname } = context.url;
  const method = context.request.method;
  const isLoginPage = pathname === "/admin/login" || pathname === "/admin/login/";
  const isAdminPage =
    !isLoginPage && (pathname === "/admin" || pathname.startsWith("/admin/"));
  const isAdminApi = pathname.startsWith("/api/admin/");
  const isLogout = pathname === "/api/auth/logout";

  // CSRF defence: state-changing requests must come from our own origin.
  if ((isAdminApi || isLogout) && !["GET", "HEAD", "OPTIONS"].includes(method)) {
    const origin = context.request.headers.get("origin");
    if (!origin || origin !== context.url.origin) {
      return json(403, { error: "Forbidden" });
    }
  }

  if (!isAdminPage && !isAdminApi) {
    return next();
  }

  const admin = await verifyAdminRequest(context.request);

  if (!admin) {
    if (isAdminApi) return json(401, { error: "Unauthorized" });
    const nextParam = encodeURIComponent(pathname + context.url.search);
    return context.redirect(`/admin/login?next=${nextParam}`);
  }

  context.locals.admin = admin;
  const response = await next();
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
});
