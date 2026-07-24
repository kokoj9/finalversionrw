import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { ok, bad, unauthorized, notFound, serverError } from "@/lib/api";

type Ctx = { params: Promise<{ id: string }> };

// GET /api/campaigns/[id]
export async function GET(_req: Request, { params }: Ctx) {
  try {
    const session = await getSession();
    if (!session) return unauthorized();
    const { id } = await params;
    const campaign = await db.campaign.findUnique({
      where: { id },
      include: { client: { select: { businessName: true, industry: true } } },
    });
    if (!campaign) return notFound("Campaign not found");
    if (session.role !== "ADMIN" && session.clientId !== campaign.clientId) return unauthorized();
    return ok({
      ...campaign,
      createdAt: campaign.createdAt.toISOString(),
      launchedAt: campaign.launchedAt?.toISOString() ?? null,
      completedAt: campaign.completedAt?.toISOString() ?? null,
      lastTickAt: campaign.lastTickAt?.toISOString() ?? null,
    });
  } catch (e) {
    console.error(e);
    return serverError();
  }
}

// PATCH /api/campaigns/[id] -> update name/message/twilioNumber/dailyLimit/status (pause)
export async function PATCH(req: Request, { params }: Ctx) {
  try {
    const session = await getSession();
    if (!session) return unauthorized();
    const { id } = await params;
    const campaign = await db.campaign.findUnique({ where: { id } });
    if (!campaign) return notFound("Campaign not found");
    if (session.role !== "ADMIN" && session.clientId !== campaign.clientId) return unauthorized();
    const body = await req.json();
    const allowed = ["name", "message", "twilioNumber", "dailyLimit", "status"];
    const data: Record<string, unknown> = {};
    for (const k of allowed) if (k in body) data[k] = body[k];
    const updated = await db.campaign.update({ where: { id }, data });
    return ok({ ...updated, createdAt: updated.createdAt.toISOString() });
  } catch (e) {
    console.error(e);
    return serverError();
  }
}
