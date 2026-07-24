import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { ok, unauthorized, notFound, serverError } from "@/lib/api";

type Ctx = { params: Promise<{ id: string }> };

// GET /api/reviews/[id]
export async function GET(_req: Request, { params }: Ctx) {
  try {
    const session = await getSession();
    if (!session) return unauthorized();
    const { id } = await params;
    const review = await db.review.findUnique({ where: { id } });
    if (!review) return notFound("Review not found");
    if (session.role !== "ADMIN" && session.clientId !== review.clientId) return unauthorized();
    return ok({
      ...review,
      reviewDate: review.reviewDate.toISOString(),
      postedAt: review.postedAt?.toISOString() ?? null,
      createdAt: review.createdAt.toISOString(),
    });
  } catch (e) {
    console.error(e);
    return serverError();
  }
}
