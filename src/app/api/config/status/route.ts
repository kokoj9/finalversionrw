import { requireAdmin } from "@/lib/auth";
import { configStatus } from "@/lib/config";
import { ok, unauthorized, serverError } from "@/lib/api";

// GET /api/config/status -> returns which integrations are configured (admin only)
export async function GET() {
  try {
    const admin = await requireAdmin().catch(() => null);
    if (!admin) return unauthorized();
    return ok(configStatus());
  } catch (e) {
    console.error(e);
    return serverError();
  }
}
