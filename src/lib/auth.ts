import { SignJWT, jwtVerify } from "jose";
import { createHash, timingSafeEqual } from "node:crypto";

export interface AdminIdentity {
  email: string;
  devBypass?: boolean;
}

export const SESSION_COOKIE_NAME = "admin_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days

function getEnv(name: string): string | undefined {
  return (import.meta.env as Record<string, string | undefined>)[name] ?? process.env[name];
}

function getCookieValue(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const [rawKey, ...rest] = part.trim().split("=");
    if (rawKey === name) {
      return decodeURIComponent(rest.join("="));
    }
  }
  return null;
}

function constantTimeEquals(a: string, b: string): boolean {
  const hashA = createHash("sha256").update(a).digest();
  const hashB = createHash("sha256").update(b).digest();
  return timingSafeEqual(hashA, hashB);
}

function getSigningKey(): Uint8Array {
  const secret =
    getEnv("SESSION_SECRET") ||
    (getEnv("ADMIN_PASSWORD") ? `fallback-${getEnv("ADMIN_PASSWORD")}` : "");
  if (!secret) {
    throw new Error("Missing SESSION_SECRET (or ADMIN_PASSWORD) environment variable.");
  }
  return new TextEncoder().encode(secret);
}

export function verifyAdminCredentials(email: string, password: string): boolean {
  const adminEmail = getEnv("ADMIN_EMAIL")?.trim().toLowerCase();
  const adminPassword = getEnv("ADMIN_PASSWORD");

  if (!adminEmail || !adminPassword) {
    console.error("[auth] Missing ADMIN_EMAIL or ADMIN_PASSWORD environment variables.");
    return false;
  }

  const normalizedInputEmail = email.trim().toLowerCase();
  return (
    constantTimeEquals(normalizedInputEmail, adminEmail) &&
    constantTimeEquals(password, adminPassword)
  );
}

export async function createAdminSessionToken(email: string): Promise<string> {
  const key = getSigningKey();
  return new SignJWT({ email: email.trim().toLowerCase(), role: "admin" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(key);
}

export function buildSessionCookie(token: string, isProd: boolean): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${SESSION_MAX_AGE_SECONDS}`,
  ];
  if (isProd) parts.push("Secure");
  return parts.join("; ");
}

export function buildClearSessionCookie(isProd: boolean): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
  ];
  if (isProd) parts.push("Secure");
  return parts.join("; ");
}

export async function verifyAdminRequest(request: Request): Promise<AdminIdentity | null> {
  const adminEmail = getEnv("ADMIN_EMAIL")?.trim().toLowerCase();

  // Optional local development bypass (strictly disabled in production builds)
  if (import.meta.env.DEV && getEnv("DEV_ADMIN_BYPASS") === "true") {
    return {
      email: adminEmail || "dev@localhost",
      devBypass: true,
    };
  }

  if (!adminEmail) {
    return null;
  }

  const token = getCookieValue(request.headers.get("cookie"), SESSION_COOKIE_NAME);
  if (!token) {
    return null;
  }

  try {
    const key = getSigningKey();
    const { payload } = await jwtVerify(token, key);
    const jwtEmail = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : null;
    if (!jwtEmail || jwtEmail !== adminEmail) {
      return null;
    }
    return { email: jwtEmail };
  } catch {
    return null;
  }
}
