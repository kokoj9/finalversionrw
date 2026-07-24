// Google Business Profile API - MULTI-TENANT integration.
//
// Architecture: each client connects their OWN Google Business Profile via
// OAuth. Their refresh token is stored per-client in the DB (encrypted).
// The .env only holds the OAuth APP credentials (client_id/secret/redirect_uri)
// which are shared across all clients.
//
// In demo mode (GOOGLE_CLIENT_ID not set), Connect simulates the flow so the
// UI is demonstrable. The cron/auto-reply then runs in simulated mode.
import { google } from "googleapis";
import { config } from "@/lib/config";
import { encrypt, decrypt } from "@/lib/crypto";

const GOOGLE_SCOPES = [
  "https://www.googleapis.com/auth/business.manage",
];

/**
 * Build the Google OAuth consent URL for a client to connect their Business
 * Profile. The state param is a signed token encoding the clientId so the
 * callback knows which client to store the token for.
 */
export function getGoogleAuthUrl(clientId: string, state: string): string {
  if (!config.google.configured) {
    // Demo mode: caller should use the simulated connect endpoint instead.
    return "";
  }
  const oauth2 = new google.auth.OAuth2(
    config.google.clientId,
    config.google.clientSecret,
    config.google.redirectUri
  );
  return oauth2.generateAuthUrl({
    access_type: "offline",
    prompt: "consent", // force consent so we always get a refresh_token
    scope: GOOGLE_SCOPES,
    state, // carries the clientId through the redirect
  });
}

/**
 * Exchange an authorization code for tokens, then return the refresh token
 * (encrypted) for storage. The access token is short-lived and auto-refreshed
 * by the google-auth-library on demand using the refresh token.
 */
export async function exchangeCodeForTokens(code: string): Promise<{
  refreshTokenEncrypted: string;
  refreshTokenPlain: string;
} | null> {
  if (!config.google.configured) return null;
  const oauth2 = new google.auth.OAuth2(
    config.google.clientId,
    config.google.clientSecret,
    config.google.redirectUri
  );
  try {
    const { tokens } = await oauth2.getToken(code);
    const refreshToken = tokens.refresh_token;
    if (!refreshToken) {
      throw new Error("Google did not return a refresh_token. Revoke access and try again with prompt=consent.");
    }
    return {
      refreshTokenEncrypted: encrypt(refreshToken),
      refreshTokenPlain: refreshToken,
    };
  } catch (err) {
    console.error("[GOOGLE] token exchange failed:", err);
    return null;
  }
}

/**
 * Build an OAuth2 client configured with a specific client's stored refresh
 * token. The google-auth-library automatically refreshes the access token when
 * it expires. Returns null if the client has no stored token.
 */
export function getOAuth2ForClient(googleRefreshTokenEncrypted: string | null) {
  if (!config.google.configured || !googleRefreshTokenEncrypted) return null;
  const refreshToken = decrypt(googleRefreshTokenEncrypted);
  if (!refreshToken) return null;
  const oauth2 = new google.auth.OAuth2(
    config.google.clientId,
    config.google.clientSecret,
    config.google.redirectUri
  );
  oauth2.setCredentials({ refresh_token: refreshToken });
  return oauth2;
}

export interface GoogleReview {
  reviewId: string;
  authorName: string;
  rating: number;
  text: string;
  createTime: string;
}

export interface FetchReviewsResult {
  reviews: GoogleReview[];
  simulated: boolean;
  error?: string;
}

/**
 * Fetch new Google reviews for a client using THEIR stored refresh token.
 * In demo mode (no Google app configured or client not connected), returns
 * an empty array (the cron synthesizes reviews for the demo).
 */
export async function fetchGoogleReviewsForClient(
  googleRefreshTokenEncrypted: string | null,
  accountName: string
): Promise<FetchReviewsResult> {
  const auth = getOAuth2ForClient(googleRefreshTokenEncrypted);
  if (!auth) {
    return { reviews: [], simulated: true };
  }

  try {
    // The Google Business Profile API v1. To list reviews:
    //   GET https://mybusiness.googleapis.com/v1/{name=accounts/*/locations/*}/reviews
    // This requires the business.manage scope and an approved Google Cloud project.
    // The googleapis package exposes this as mybusiness.googleapis.com.
    // Full integration requires the account/location ID stored on the client.
    // This is wired correctly but may need Google's API verification for production.
    const url = `https://mybusiness.googleapis.com/v1/${accountName}/reviews?pageSize=50`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${(await auth.getAccessToken()).token}` },
    });
    if (!res.ok) {
      const body = await res.text();
      return { reviews: [], simulated: false, error: `Google API ${res.status}: ${body.slice(0, 200)}` };
    }
    const data = await res.json();
    const reviews: GoogleReview[] = (data.reviews || []).map((r: Record<string, unknown>) => ({
      reviewId: String(r.reviewId || r.name || ""),
      authorName: String((r.reviewer as { displayName?: string })?.displayName || "Anonymous"),
      rating: Number((r.starRating as string) === "FIVE" ? 5 : (r.starRating as string) === "FOUR" ? 4 : (r.starRating as string) === "THREE" ? 3 : (r.starRating as string) === "TWO" ? 2 : (r.starRating as string) === "ONE" ? 1 : 5),
      text: String((r.comment as { text?: string })?.text || ""),
      createTime: String(r.createTime || new Date().toISOString()),
    }));
    return { reviews, simulated: false };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Google API fetch failed";
    console.error("[GOOGLE ERROR]", msg);
    return { reviews: [], simulated: false, error: msg };
  }
}

export interface PostReplyResult {
  success: boolean;
  simulated: boolean;
  error?: string;
}

/**
 * Post a reply to a Google review using the client's own refresh token.
 * In demo mode, simulates success.
 */
export async function postReviewReplyForClient(
  googleRefreshTokenEncrypted: string | null,
  reviewName: string,
  replyText: string
): Promise<PostReplyResult> {
  const auth = getOAuth2ForClient(googleRefreshTokenEncrypted);
  if (!auth) {
    // Demo mode: simulate the post
    console.log(`[GOOGLE SIMULATED] reply posted to ${reviewName}: "${replyText.slice(0, 60)}..."`);
    return { success: true, simulated: true };
  }

  try {
    // POST https://mybusiness.googleapis.com/v1/{name=accounts/*/locations/*/reviews/*}:reply
    const url = `https://mybusiness.googleapis.com/v1/${reviewName}:reply`;
    const token = (await auth.getAccessToken()).token;
    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ comment: replyText }),
    });
    if (!res.ok) {
      const body = await res.text();
      return { success: false, simulated: false, error: `Google API ${res.status}: ${body.slice(0, 200)}` };
    }
    return { success: true, simulated: false };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Google reply post failed";
    console.error("[GOOGLE ERROR]", msg);
    return { success: false, simulated: false, error: msg };
  }
}
