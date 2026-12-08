import { defineMiddleware } from "astro:middleware";
import { verifyAdminRequest } from "@lib/auth";

export const onRequest = defineMiddleware(async (context, next) => {
  const { pathname } = context.url;
  const isLoginPage = pathname === "/admin/login" || pathname === "/admin/login/";
  const isAdminPage =
    !isLoginPage && (pathname === "/admin" || pathname.startsWith("/admin/"));
  const isAdminApi = pathname.startsWith("/api/admin/");

  if (!isAdminPage && !isAdminApi) {
    return next();
  }

  const admin = await verifyAdminRequest(context.request);

  if (!admin) {
    if (isAdminApi) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }

    const nextParam = encodeURIComponent(pathname + context.url.search);
    return context.redirect(`/admin/login?next=${nextParam}`);
  }

  context.locals.admin = admin;
  return next();
});
