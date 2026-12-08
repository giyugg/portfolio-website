import type { APIRoute } from "astro";
import {
  buildSessionCookie,
  createAdminSessionToken,
  verifyAdminCredentials,
} from "@lib/auth";

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  try {
    const body = await request.json();
    const email = typeof body.email === "string" ? body.email : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!email || !password) {
      return new Response(JSON.stringify({ error: "Email and password are required." }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (!verifyAdminCredentials(email, password)) {
      return new Response(JSON.stringify({ error: "Invalid email or password." }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }

    const token = await createAdminSessionToken(email);
    const cookie = buildSessionCookie(token, import.meta.env.PROD);

    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Set-Cookie": cookie,
      },
    });
  } catch (err) {
    console.error("[api/auth/login] Error:", err);
    return new Response(JSON.stringify({ error: "Login failed. Check server configuration." }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
