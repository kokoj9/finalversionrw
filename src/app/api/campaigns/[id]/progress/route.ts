import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { ok, unauthorized, notFound, serverError } from "@/lib/api";
import { advanceCampaign, type DripResult } from "@/lib/drip";

type Ctx = { params: Promise<{ id: string }> };

// GET /api/campaigns/[id]/progress
// Advances the drip by one tick (sends a small batch, simulates replies and
// opt-outs) and returns the current state plus recent sends. The frontend
// polls this every ~2.5s while a campaign is SENDING.
export async function GET(_req: Request, { params }: Ctx) {
  try {
    const session = await getSession();
    if (!session) return unauthorized();
    const { id } = await params;
    const campaign = await db.campaign.findUnique({ where: { id } });
    if (!campaign) return notFound("Campaign not found");
    if (session.role !== "ADMIN" && session.clientId !== campaign.clientId) return unauthorized();

    let drip: DripResult | null = null;
    if (campaign.status === "SENDING") {
      drip = await advanceCampaign(id);
    }

    const fresh = await db.campaign.findUnique({ where: { id } });
    const recentSends = await db.campaignSend.findMany({
      where: { campaignId: id },
      orderBy: { sentAt: "desc" },
      take: 8,
    });

    return ok({
      campaign: {
        ...fresh,
        createdAt: fresh!.createdAt.toISOString(),
        launchedAt: fresh!.launchedAt?.toISOString() ?? null,
        completedAt: fresh!.completedAt?.toISOString() ?? null,
        lastTickAt: fresh!.lastTickAt?.toISOString() ?? null,
      },
      drip,
      recentSends: recentSends.map((s) => ({
        ...s,
        sentAt: s.sentAt?.toISOString() ?? null,
      })),
    });
  } catch (e) {
    console.error(e);
    return serverError();
  }
}
