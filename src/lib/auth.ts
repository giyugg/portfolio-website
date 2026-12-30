import { SignJWT, jwtVerify, createRemoteJWKSet } from "jose";

export interface AdminIdentity {
  email: string;
  name?: string;
  picture?: string;
  devBypass?: boolean;
}

export const SESSION_COOKIE_NAME = "admin_session";
export const OAUTH_COOKIE_NAME = "admin_oauth";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days
const OAUTH_MAX_AGE_SECONDS = 60 * 10; // 10 minutes

const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_JWKS = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));

function getEnv(name: string): string | undefined {
  return (import.meta.env as Record<string, string | undefined>)[name] ?? process.env[name];
}

function getCookieValue(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const [rawKey, ...rest] = part.trim().split("=");
    if (rawKey === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

function getSigningKey(): Uint8Array {
  const secret = getEnv("SESSION_SECRET");
  if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET must be set to a random string of at least 32 characters.");
  }
  return new TextEncoder().encode(secret);
}

/** Emails allowed to access /admin (comma-separated ADMIN_EMAILS). Not a secret. */
export function getAllowedAdminEmails(): string[] {
  return (getEnv("ADMIN_EMAILS") ?? getEnv("ADMIN_EMAIL") ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isAllowedAdminEmail(email: string): boolean {
  return getAllowedAdminEmails().includes(email.trim().toLowerCase());
}

function cookie(name: string, value: string, maxAge: number, isProd: boolean): string {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAge}`,
  ];
  if (isProd) parts.push("Secure");
  return parts.join("; ");
}

// ---------- Session ----------

export async function createAdminSessionToken(identity: AdminIdentity): Promise<string> {
  return new SignJWT({
    email: identity.email.trim().toLowerCase(),
    name: identity.name,
    picture: identity.picture,
    role: "admin",
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(getSigningKey());
}

export function buildSessionCookie(token: string, isProd: boolean): string {
  return cookie(SESSION_COOKIE_NAME, token, SESSION_MAX_AGE_SECONDS, isProd);
}

export function buildClearSessionCookie(isProd: boolean): string {
  return cookie(SESSION_COOKIE_NAME, "", 0, isProd);
}

export async function verifyAdminRequest(request: Request): Promise<AdminIdentity | null> {
  if (import.meta.env.DEV && getEnv("DEV_ADMIN_BYPASS") === "true") {
    return { email: getAllowedAdminEmails()[0] || "dev@localhost", devBypass: true };
  }

  const token = getCookieValue(request.headers.get("cookie"), SESSION_COOKIE_NAME);
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, getSigningKey(), { algorithms: ["HS256"] });
    const email = typeof payload.email === "string" ? payload.email.toLowerCase() : "";
    // Re-checked on every request: removing an email from ADMIN_EMAILS revokes access.
    if (!email || !isAllowedAdminEmail(email)) return null;
    return {
      email,
      name: typeof payload.name === "string" ? payload.name : undefined,
      picture: typeof payload.picture === "string" ? payload.picture : undefined,
    };
  } catch {
    return null;
  }
}

// ---------- Google OAuth ----------

function getGoogleConfig(origin: string) {
  const clientId = getEnv("GOOGLE_CLIENT_ID");
  const clientSecret = getEnv("GOOGLE_CLIENT_SECRET");
  if (!clientId || !clientSecret) {
    throw new Error("Missing GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET.");
  }
  const redirectUri = getEnv("GOOGLE_REDIRECT_URI") || `${origin}/api/auth/google/callback`;
  return { clientId, clientSecret, redirectUri };
}

export async function buildGoogleAuthRedirect(
  origin: string,
  nextPath: string,
  isProd: boolean,
): Promise<{ url: string; setCookie: string }> {
  const { clientId, redirectUri } = getGoogleConfig(origin);
  const state = crypto.randomUUID();
  const nonce = crypto.randomUUID();

  const oauthToken = await new SignJWT({ state, nonce, next: nextPath })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${OAUTH_MAX_AGE_SECONDS}s`)
    .sign(getSigningKey());

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state,
    nonce,
    prompt: "select_account",
  });

  return {
    url: `${GOOGLE_AUTH_URL}?${params}`,
    setCookie: cookie(OAUTH_COOKIE_NAME, oauthToken, OAUTH_MAX_AGE_SECONDS, isProd),
  };
}

export function buildClearOauthCookie(isProd: boolean): string {
  return cookie(OAUTH_COOKIE_NAME, "", 0, isProd);
}

export type GoogleCallbackResult =
  | { ok: true; identity: AdminIdentity; next: string }
  | { ok: false; reason: "invalid" | "denied" };

export async function completeGoogleCallback(
  request: Request,
  url: URL,
): Promise<GoogleCallbackResult> {
  try {
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    const oauthCookie = getCookieValue(request.headers.get("cookie"), OAUTH_COOKIE_NAME);
    if (!code || !state || !oauthCookie) return { ok: false, reason: "invalid" };

    const { payload: saved } = await jwtVerify(oauthCookie, getSigningKey(), {
      algorithms: ["HS256"],
    });
    if (saved.state !== state) return { ok: false, reason: "invalid" };

    const { clientId, clientSecret, redirectUri } = getGoogleConfig(url.origin);
    const tokenRes = await fetch(GOOGLE_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });
    if (!tokenRes.ok) return { ok: false, reason: "invalid" };
    const tokens = (await tokenRes.json()) as { id_token?: string };
    if (!tokens.id_token) return { ok: false, reason: "invalid" };

    const { payload } = await jwtVerify(tokens.id_token, GOOGLE_JWKS, {
      issuer: ["https://accounts.google.com", "accounts.google.com"],
      audience: clientId,
    });
    if (payload.nonce !== saved.nonce) return { ok: false, reason: "invalid" };

    const email = typeof payload.email === "string" ? payload.email.toLowerCase() : "";
    if (!email || payload.email_verified !== true || !isAllowedAdminEmail(email)) {
      return { ok: false, reason: "denied" };
    }

    const rawNext = typeof saved.next === "string" ? saved.next : "/admin";
    const next = rawNext.startsWith("/admin") && !rawNext.startsWith("//") ? rawNext : "/admin";

    return {
      ok: true,
      next,
      identity: {
        email,
        name: typeof payload.name === "string" ? payload.name : undefined,
        picture: typeof payload.picture === "string" ? payload.picture : undefined,
      },
    };
  } catch (err) {
    console.error("[auth] Google callback failed:", err);
    return { ok: false, reason: "invalid" };
  }
}
