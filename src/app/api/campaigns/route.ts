import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { ok, bad, unauthorized, serverError } from "@/lib/api";

// GET /api/campaigns?clientId=...
export async function GET(req: Request) {
  try {
    const session = await getSession();
    if (!session) return unauthorized();
    const { searchParams } = new URL(req.url);
    const clientId = searchParams.get("clientId");
    if (!clientId) return bad("clientId is required");
    if (session.role !== "ADMIN" && session.clientId !== clientId) return unauthorized();
    const campaigns = await db.campaign.findMany({
      where: { clientId },
      orderBy: { createdAt: "desc" },
      include: { client: { select: { businessName: true, industry: true } } },
    });
    return ok(
      campaigns.map((c) => ({
        ...c,
        client: c.client,
        createdAt: c.createdAt.toISOString(),
        launchedAt: c.launchedAt?.toISOString() ?? null,
        completedAt: c.completedAt?.toISOString() ?? null,
        lastTickAt: c.lastTickAt?.toISOString() ?? null,
      }))
    );
  } catch (e) {
    console.error(e);
    return serverError();
  }
}

// POST /api/campaigns -> create a new campaign (draft)
export async function POST(req: Request) {
  try {
    const session = await getSession();
    if (!session) return unauthorized();
    const body = await req.json();
    const { clientId, name, message, twilioNumber, dailyLimit } = body;
    if (!clientId || !name || !message || !twilioNumber) {
      return bad("clientId, name, message, twilioNumber are required");
    }
    if (session.role !== "ADMIN" && session.clientId !== clientId) return unauthorized();
    const campaign = await db.campaign.create({
      data: {
        clientId,
        name,
        message,
        twilioNumber,
        dailyLimit: dailyLimit || 25,
        status: "DRAFT",
      },
    });
    return ok({ ...campaign, createdAt: campaign.createdAt.toISOString() });
  } catch (e) {
    console.error(e);
    return serverError();
  }
}
