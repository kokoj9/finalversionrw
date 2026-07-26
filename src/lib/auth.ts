// HMAC-signed cookie session. The session token is base64(payload) + "." +
// HMAC(payload, secret). Tampering with the payload breaks the signature.
// Good enough for a single-instance SaaS; swap for NextAuth/JWT if you need
// federated auth or multi-instance session sharing.
import { cookies } from "next/headers";
import { createHmac, timingSafeEqual } from "crypto";
import { db } from "@/lib/db";
import { config } from "@/lib/config";
import type { SessionUser } from "@/lib/types";

const SESSION_COOKIE = "re_session";
const MAX_AGE = 60 * 60 * 24 * 7; // 7 days

function sign(payload: string): string {
  const hmac = createHmac("sha256", config.sessionSecret);
  hmac.update(payload);
  return hmac.digest("hex");
}

export function encodeSession(userId: string): string {
  const payload = Buffer.from(
    JSON.stringify({ uid: userId, t: Date.now() })
  ).toString("base64");
  const sig = sign(payload);
  return `${payload}.${sig}`;
}

export function decodeSession(token: string): { uid: string; t: number } | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = sign(payload);
  // Timing-safe comparison to avoid signature oracle attacks
  try {
    const a = Buffer.from(sig, "hex");
    const b = Buffer.from(expected, "hex");
    if (a.length !== b.length) return null;
    if (!timingSafeEqual(a, b)) return null;
  } catch {
    return null;
  }
  try {
    const raw = Buffer.from(payload, "base64").toString("utf8");
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.uid === "string") return parsed;
    return null;
  } catch {
    return null;
  }
}

export async function setSessionCookie(userId: string): Promise<string> {
  const token = encodeSession(userId);
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: config.nodeEnv === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
  });
  return token;
}

/**
 * Get the Set-Cookie header value for a session token (use when returning
 * NextResponse.json directly, since cookies().set() doesn't propagate).
 */
export function getSessionCookieHeader(userId: string): string {
  const token = encodeSession(userId);
  const parts = [
    `${SESSION_COOKIE}=${token}`,
    "HttpOnly",
    "SameSite=Lax",
    "Path=/",
    `Max-Age=${MAX_AGE}`,
  ];
  if (config.nodeEnv === "production") parts.push("Secure");
  return parts.join("; ");
}

export async function clearSessionCookie() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

export async function getSession(): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const decoded = decodeSession(token);
  if (!decoded) return null;
  const user = await db.user.findUnique({
    where: { id: decoded.uid },
    select: { id: true, email: true, name: true, role: true, clientId: true },
  });
  if (!user) return null;
  return user as SessionUser;
}

export async function requireAdmin(): Promise<SessionUser> {
  const session = await getSession();
  if (!session || session.role !== "ADMIN") {
    throw new Error("UNAUTHORIZED");
  }
  return session;
}

export async function requireClient(): Promise<SessionUser> {
  const session = await getSession();
  if (!session || session.role !== "CLIENT" || !session.clientId) {
    throw new Error("UNAUTHORIZED");
  }
  return session;
}

/**
 * Verify a webhook HMAC signature (for CRM webhooks).
 * CRMs can send a shared secret in a header (e.g. X-Webhook-Secret) that we
 * compare against WEBHOOK_SECRET. If WEBHOOK_SECRET is not set, the endpoint
 * is open (demo mode). In production, always set WEBHOOK_SECRET.
 */
export function verifyWebhookSecret(headerValue: string | null): boolean {
  const expected = process.env.WEBHOOK_SECRET;
  if (!expected) return true; // demo mode: accept all
  if (!headerValue) return false;
  try {
    const a = Buffer.from(headerValue);
    const b = Buffer.from(expected);
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}
