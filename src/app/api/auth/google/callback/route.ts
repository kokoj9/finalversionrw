import { db } from "@/lib/db";
import { config } from "@/lib/config";
import { exchangeCodeForTokens } from "@/lib/google-business";
import { timingSafeEqual, createHmac } from "crypto";

// GET /api/auth/google/callback?code=xxx&state=xxx
// Google redirects here after the client approves access. We verify the state
// signature, exchange the code for a refresh token, and store it (encrypted)
// on the client record. Then redirect back to the agency integrations page.
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const code = searchParams.get("code");
    const state = searchParams.get("state");
    const error = searchParams.get("error");

    if (error) {
      return Response.redirect(`${config.appUrl}/?google_error=${encodeURIComponent(error)}`);
    }
    if (!code || !state) {
      return Response.redirect(`${config.appUrl}/?google_error=missing_code_or_state`);
    }

    // Verify the state signature (CSRF protection)
    const parts = state.split(".");
    if (parts.length !== 2) {
      return Response.redirect(`${config.appUrl}/?google_error=invalid_state`);
    }
    const [payload, sig] = parts;
    const expected = createHmac("sha256", config.sessionSecret).update(payload).digest("hex");
    try {
      const a = Buffer.from(sig, "hex");
      const b = Buffer.from(expected, "hex");
      if (a.length !== b.length || !timingSafeEqual(a, b)) {
        return Response.redirect(`${config.appUrl}/?google_error=invalid_state_signature`);
      }
    } catch {
      return Response.redirect(`${config.appUrl}/?google_error=state_verify_failed`);
    }

    // Decode the clientId from state
    let clientId: string;
    try {
      const raw = Buffer.from(payload, "base64").toString("utf8");
      const parsed = JSON.parse(raw);
      clientId = parsed.cid;
      if (!clientId) throw new Error("no cid");
    } catch {
      return Response.redirect(`${config.appUrl}/?google_error=invalid_state_payload`);
    }

    // Exchange the code for tokens
    const result = await exchangeCodeForTokens(code);
    if (!result) {
      return Response.redirect(`${config.appUrl}/?google_error=token_exchange_failed`);
    }

    // Store the encrypted refresh token on the client
    await db.client.update({
      where: { id: clientId },
      data: {
        googleRefreshToken: result.refreshTokenEncrypted,
        googleConnected: true,
        googleConnectedAt: new Date(),
      },
    });

    await db.activity.create({
      data: {
        clientId,
        type: "WEBHOOK_CONNECTED",
        message: "Google Business Profile connected. Live review sync is now active.",
        createdAt: new Date(),
      },
    });

    return Response.redirect(`${config.appUrl}/?google_connected=1&client=${clientId}`);
  } catch (e) {
    console.error(e);
    return Response.redirect(`${config.appUrl}/?google_error=server_error`);
  }
}
