import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { ok, unauthorized, notFound, serverError, sanitizeClient } from "@/lib/api";
import type { ClientStats, Client } from "@/lib/types";

type Ctx = { params: Promise<{ id: string }> };

// GET /api/clients/[id]/stats -> aggregated stats for the client dashboard
export async function GET(_req: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const session = await getSession();
    if (!session) return unauthorized();
    if (session.role !== "ADMIN" && session.clientId !== id) return unauthorized();

    const client = await db.client.findUnique({ where: { id } });
    if (!client) return notFound("Client not found");

    const reviews = await db.review.findMany({
      where: { clientId: id },
      orderBy: { reviewDate: "desc" },
    });
    const campaigns = await db.campaign.findMany({ where: { clientId: id } });

    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const reviewsThisMonth = reviews.filter((r) => new Date(r.createdAt) >= monthStart).length;
    const pendingReplies = reviews.filter((r) => r.replyStatus === "PENDING").length;
    const avgRating =
      reviews.length > 0
        ? Math.round((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length) * 10) / 10
        : client.avgRating;

    const sentThisMonth = campaigns
      .filter((c) => c.launchedAt && new Date(c.launchedAt) >= monthStart)
      .reduce((s, c) => s + c.sentCount, 0);
    const totalSentAllTime = campaigns.reduce((s, c) => s + c.sentCount, 0);
    const totalReviewsFromCampaigns = campaigns.reduce((s, c) => s + c.reviewCount, 0);
    const reviewConversion =
      totalSentAllTime > 0 ? Math.round((totalReviewsFromCampaigns / totalSentAllTime) * 100) : 0;
    const totalOptOuts = campaigns.reduce((s, c) => s + c.optOutCount, 0);
    const optOutRate = totalSentAllTime > 0 ? Math.round((totalOptOuts / totalSentAllTime) * 100) : 0;

    // rating breakdown 1..5
    const ratingBreakdown = [5, 4, 3, 2, 1].map((rating) => ({
      rating,
      count: reviews.filter((r) => r.rating === rating).length,
    }));

    // reviews trend: last 8 weeks
    const weeks: { date: string; count: number }[] = [];
    for (let i = 7; i >= 0; i--) {
      const start = new Date(now.getTime() - i * 7 * 86400000);
      const end = new Date(start.getTime() + 7 * 86400000);
      const count = reviews.filter((r) => {
        const d = new Date(r.reviewDate);
        return d >= start && d < end;
      }).length;
      weeks.push({ date: start.toISOString().slice(0, 10), count });
    }

    const clientJson: Client = {
      ...client,
      status: client.status as Client["status"],
      plan: client.plan as Client["plan"],
      crmType: client.crmType as Client["crmType"],
      googleConnectedAt: client.googleConnectedAt?.toISOString() ?? null,
      createdAt: client.createdAt.toISOString(),
    };

    const stats: ClientStats = {
      client: sanitizeClient(clientJson),
      reviewsThisMonth,
      avgRating,
      totalReviews: reviews.length,
      pendingReplies,
      sentThisMonth,
      reviewConversion,
      optOutRate,
      ratingBreakdown,
      reviewsTrend: weeks,
    };
    return ok(stats);
  } catch (e) {
    console.error(e);
    return serverError();
  }
}
