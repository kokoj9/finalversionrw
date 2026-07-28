import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { ok, unauthorized, serverError } from "@/lib/api";
import type { AgencyStats, ClientStats, Client, Activity, Review } from "@/lib/types";

// GET /api/dashboard -> aggregated stats for dashboard (agency or client view)
export async function GET(req: Request) {
  try {
    const session = await getSession();
    if (!session) return unauthorized();

    const { searchParams } = new URL(req.url);
    const clientId = searchParams.get("clientId");

    if (session.role === "ADMIN") {
      // Agency dashboard - return agency-wide stats
      const clients = await db.client.findMany({ orderBy: { createdAt: "desc" } });
      const campaigns = await db.campaign.findMany();
      const reviews = await db.review.findMany();
      const activities = await db.activity.findMany({
        orderBy: { createdAt: "desc" },
        take: 50,
      });

      const now = new Date();
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
      const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

      const mrr = clients.reduce((s, c) => s + c.monthlyFee, 0);
      const totalReviewsGenerated = reviews.length;
      const totalSmsSent = campaigns.reduce((s, c) => s + c.sentCount, 0);
      const avgRatingAcrossClients =
        clients.length > 0
          ? Math.round((clients.reduce((s, c) => s + c.avgRating, 0) / clients.length) * 10) / 10
          : 0;
      const activeCampaigns = campaigns.filter((c) => c.status === "SENDING").length;
      const pendingReplies = reviews.filter((r) => r.replyStatus === "PENDING").length;

      // Monthly reviews trend (last 6 months)
      const months: { month: string; count: number }[] = [];
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const next = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
        const count = reviews.filter((r) => {
          const rd = new Date(r.createdAt);
          return rd >= d && rd < next;
        }).length;
        months.push({ month: `${monthNames[d.getMonth()]}`, count });
      }

      const stats: AgencyStats = {
        totalClients: clients.length,
        mrr,
        totalReviewsGenerated,
        totalSmsSent,
        avgRatingAcrossClients,
        activeCampaigns,
        pendingReplies,
        monthlyReviews: months,
        clients: clients.map((c) => ({
          id: c.id,
          businessName: c.businessName,
          industry: c.industry,
          reviewsThisMonth: c.reviewsThisMonth,
          avgRating: c.avgRating,
          mrr: c.monthlyFee,
          status: c.status as "ACTIVE" | "PAUSED",
        })),
      };
      return ok(stats);
    } else {
      // Client dashboard - return client-specific stats
      const id = clientId || session.clientId;
      if (!id) return unauthorized();

      const client = await db.client.findUnique({ where: { id } });
      if (!client) return unauthorized();

      const reviews = await db.review.findMany({
        where: { clientId: id },
        orderBy: { reviewDate: "desc" },
      });
      const campaigns = await db.campaign.findMany({ where: { clientId: id } });
      const activities = await db.activity.findMany({
        where: { clientId: id },
        orderBy: { createdAt: "desc" },
        take: 50,
      });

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

      // Rating breakdown 1..5
      const ratingBreakdown = [5, 4, 3, 2, 1].map((rating) => ({
        rating,
        count: reviews.filter((r) => r.rating === rating).length,
      }));

      // Reviews trend: last 8 weeks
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
        client: {
          ...clientJson,
          googleRefreshToken: undefined, // sanitize
        },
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
    }
  } catch (e) {
    console.error(e);
    return serverError();
  }
}