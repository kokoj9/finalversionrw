import { requireAdmin } from "@/lib/auth";
import { config } from "@/lib/config";
import { getGoogleAuthUrl } from "@/lib/google-business";
import { ok, bad, unauthorized, serverError } from "@/lib/api";
import { createHmac } from "crypto";

// GET /api/auth/google/connect?clientId=xxx
// Admin initiates the Google OAuth flow for a specific client. Redirects to
// Google's consent screen. Google redirects back to /api/auth/google/callback
// with the code + state.
export async function GET(req: Request) {
  try {
    const admin = await requireAdmin().catch(() => null);
    if (!admin) return unauthorized();

    const { searchParams } = new URL(req.url);
    const clientId = searchParams.get("clientId");
    if (!clientId) return bad("clientId is required");

    if (!config.google.configured) {
      return bad(
        "Google OAuth is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in your .env file, or use the demo Connect button.",
        400
      );
    }

    // Build a signed state token encoding the clientId (CSRF protection).
    // The callback verifies this signature before storing the token.
    const payload = Buffer.from(
      JSON.stringify({ cid: clientId, t: Date.now() })
    ).toString("base64");
    const sig = createHmac("sha256", config.sessionSecret).update(payload).digest("hex");
    const state = `${payload}.${sig}`;

    const authUrl = getGoogleAuthUrl(clientId, state);
    if (!authUrl) return bad("Failed to build Google auth URL");

    return ok({ authUrl });
  } catch (e) {
    console.error(e);
    return serverError();
  }
}
