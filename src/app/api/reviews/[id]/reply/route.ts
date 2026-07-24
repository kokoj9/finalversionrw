import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { ok, unauthorized, notFound, serverError } from "@/lib/api";
import { generateReviewReply } from "@/lib/llm";

type Ctx = { params: Promise<{ id: string }> };

// POST /api/reviews/[id]/reply
// Generates an AI reply (and persists it) for a review. Returns the reply text.
export async function POST(_req: Request, { params }: Ctx) {
  try {
    const session = await getSession();
    if (!session) return unauthorized();
    const { id } = await params;
    const review = await db.review.findUnique({
      where: { id },
      include: { client: true },
    });
    if (!review) return notFound("Review not found");
    if (session.role !== "ADMIN" && session.clientId !== review.clientId) return unauthorized();

    // If we already have a generated reply, return it (idempotent)
    if (review.aiReply) {
      return ok({ reply: review.aiReply, cached: true });
    }

    const reply = await generateReviewReply({
      businessName: review.client.businessName,
      industry: review.client.industry,
      authorName: review.authorName,
      rating: review.rating,
      reviewText: review.text,
    });

    await db.review.update({
      where: { id },
      data: { aiReply: reply },
    });

    return ok({ reply, cached: false });
  } catch (e) {
    console.error(e);
    return serverError();
  }
}
