import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { ok, bad, unauthorized, notFound, serverError } from "@/lib/api";
import { refreshClientStats } from "@/lib/drip";

type Ctx = { params: Promise<{ id: string }> };

// POST /api/reviews/[id]/approve
// Approves (optionally with an edited reply) and marks the reply as POSTED to
// Google. In production this would call the Google Business API.
export async function POST(req: Request, { params }: Ctx) {
  try {
    const session = await getSession();
    if (!session) return unauthorized();
    const { id } = await params;
    const review = await db.review.findUnique({ where: { id } });
    if (!review) return notFound("Review not found");
    if (session.role !== "ADMIN" && session.clientId !== review.clientId) return unauthorized();

    let body: { editedReply?: string } = {};
    try { body = await req.json(); } catch { body = {}; }

    const finalReply = body.editedReply?.trim() || review.aiReply;
    if (!finalReply) return bad("No reply to approve. Generate an AI reply first.");

    const updated = await db.review.update({
      where: { id },
      data: {
        aiReply: finalReply,
        replyStatus: body.editedReply?.trim() ? "EDITED" : "POSTED",
        postedAt: new Date(),
      },
    });

    await db.activity.create({
      data: {
        clientId: review.clientId,
        type: "REPLY_APPROVED",
        message: `AI reply approved and posted to Google for a ${review.rating}-star review from ${review.authorName}.`,
        createdAt: new Date(),
      },
    });

    await refreshClientStats(review.clientId);

    return ok({
      ...updated,
      reviewDate: updated.reviewDate.toISOString(),
      postedAt: updated.postedAt?.toISOString() ?? null,
      createdAt: updated.createdAt.toISOString(),
    });
  } catch (e) {
    console.error(e);
    return serverError();
  }
}
