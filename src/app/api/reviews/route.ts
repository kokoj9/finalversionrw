import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { ok, bad, unauthorized, serverError } from "@/lib/api";

// GET /api/reviews?clientId=...&status=...
export async function GET(req: Request) {
  try {
    const session = await getSession();
    if (!session) return unauthorized();
    const { searchParams } = new URL(req.url);
    const clientId = searchParams.get("clientId");
    if (!clientId) return bad("clientId is required");
    if (session.role !== "ADMIN" && session.clientId !== clientId) return unauthorized();
    const status = searchParams.get("status");
    const where: Record<string, unknown> = { clientId };
    if (status) where.replyStatus = status;
    const reviews = await db.review.findMany({
      where,
      orderBy: { reviewDate: "desc" },
      take: 200,
    });
    return ok(
      reviews.map((r) => ({
        ...r,
        reviewDate: r.reviewDate.toISOString(),
        postedAt: r.postedAt?.toISOString() ?? null,
        createdAt: r.createdAt.toISOString(),
      }))
    );
  } catch (e) {
    console.error(e);
    return serverError();
  }
}
