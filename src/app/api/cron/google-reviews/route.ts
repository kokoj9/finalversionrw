import { runGoogleReviewSync, processNewReviews } from "@/lib/auto-reply";
import { ok, bad, serverError } from "@/lib/api";
import { config } from "@/lib/config";

// POST /api/cron/google-reviews
// Daily cron job. Protected by CRON_SECRET (send as ?secret=xxx or X-Cron-Secret
// header). Schedule with Vercel Cron, Railway cron, or any scheduler:
//
//   curl -X POST "https://yourapp.com/api/cron/google-reviews?secret=YOUR_SECRET"
//
// What it does:
//   1. Fetches new Google reviews for all connected clients (real Google API
//      when configured, simulated in demo mode)
//   2. Sends each review text to the LLM to generate a reply
//   3. AUTO-POSTS the reply to Google for 4-5 star reviews (no human needed)
//   4. DRAFTS the reply for 1-3 star reviews (surfaces as a red alert)
//
// Query params:
//   ?clientId=xxx  -> run only for one client (used by the "Sync Now" button)
//   ?secret=xxx    -> CRON_SECRET (required if CRON_SECRET env var is set)
export async function POST(req: Request) {
  try {
    // Verify cron secret if configured.
    // Supports 3 auth methods:
    //   1. ?secret=xxx query param (manual curl, cron-job.org)
    //   2. X-Cron-Secret header (custom)
    //   3. Authorization: Bearer xxx header (Vercel Cron automatic)
    if (config.cronSecret) {
      const { searchParams } = new URL(req.url);
      const querySecret = searchParams.get("secret");
      const headerSecret = req.headers.get("x-cron-secret");
      const authHeader = req.headers.get("authorization") || "";
      const bearerSecret = authHeader.startsWith("Bearer ")
        ? authHeader.slice(7)
        : null;
      const secret = querySecret || headerSecret || bearerSecret;
      if (secret !== config.cronSecret) {
        return bad("Invalid cron secret", 401);
      }
    }

    const { searchParams } = new URL(req.url);
    const clientId = searchParams.get("clientId");

    if (clientId) {
      const result = await processNewReviews(clientId);
      return ok({ scope: "single", ...result });
    }

    const result = await runGoogleReviewSync();
    return ok({ scope: "all", ...result });
  } catch (e) {
    console.error(e);
    return serverError();
  }
}

// GET alias so it can be triggered from a browser / scheduler easily
export async function GET(req: Request) {
  return POST(req);
}
