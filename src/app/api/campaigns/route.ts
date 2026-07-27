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

    const where =
      session.role === "ADMIN"
        ? clientId
          ? { clientId }
          : {}
        : { clientId: session.clientId! };

    const campaigns = await db.campaign.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        client: {
          select: {
            businessName: true,
            industry: true,
          },
        },
      },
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
<<<<<<< HEAD
}
=======
}
>>>>>>> f0be867 (Fix admin API endpoints)
