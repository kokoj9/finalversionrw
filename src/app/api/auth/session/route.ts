// Alias for /api/auth/me to match NextAuth convention
// This endpoint is expected by some integrations but our custom auth uses /api/auth/me
import { getSession } from "@/lib/auth";
import { ok, unauthorized } from "@/lib/api";

export async function GET() {
  const session = await getSession();
  if (!session) return unauthorized();
  return ok(session);
}