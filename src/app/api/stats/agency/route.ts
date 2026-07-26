import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { ok, unauthorized, serverError } from "@/lib/api";
import type { AgencyStats } from "@/lib/types";

// GET /api/stats/agency -> agency-wide dashboard stats (admin only)
export async function GET() {
  try {
    const admin = await requireAdmin().catch(() => null);
    if (!admin) return unauthorized();

    const clients = await db.client.findMany({ orderBy: { createdAt: "desc" } });
    const campaigns = await db.campaign.findMany();
    const reviews = await db.review.findMany();

    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    const mrr = clients.reduce((s, c) => s + c.monthlyFee, 0);
    const totalReviewsGenerated = reviews.length;
    const totalSmsSent = campaigns.reduce((s, c) => s + c.sentCount, 0);
    const avgRatingAcrossClients =
      clients.length > 0
        ? Math.round((clients.reduce((s, c) => s + c.avgRating, 0) / clients.length) * 10) / 10
        : 0;
    const activeCampaigns = campaigns.filter((c) => c.status === "SENDING").length;
    const pendingReplies = reviews.filter((r) => r.replyStatus === "PENDING").length;

    // monthly reviews trend: last 6 months
    const months: { month: string; count: number }[] = [];
    const monthNames = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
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
  } catch (e) {
    console.error(e);
    return serverError();
  }
}
