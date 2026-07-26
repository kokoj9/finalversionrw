import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { ok, bad, unauthorized, serverError } from "@/lib/api";

// GET /api/activity?clientId=...&limit=...
export async function GET(req: Request) {
  try {
    const session = await getSession();
    if (!session) return unauthorized();
    const { searchParams } = new URL(req.url);
    const clientId = searchParams.get("clientId");
    if (!clientId) return bad("clientId is required");
    if (session.role !== "ADMIN" && session.clientId !== clientId) return unauthorized();
    const limit = Math.min(Number(searchParams.get("limit") || 20), 100);
    const activities = await db.activity.findMany({
      where: { clientId },
      orderBy: { createdAt: "desc" },
      take: limit,
    });
    return ok(
      activities.map((a) => ({ ...a, createdAt: a.createdAt.toISOString() }))
    );
  } catch (e) {
    console.error(e);
    return serverError();
  }
}
