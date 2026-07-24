import { db } from "@/lib/db";
import { ok, notFound, serverError } from "@/lib/api";

type Ctx = { params: Promise<{ slug: string }> };

// GET /api/smart-router/[slug]
// Public endpoint: returns the smart router page data for a client.
// The smart router asks "how did we do, 1 to 5", routes 4-5 to the Google
// review link, and 1-3 to a private feedback path + owner alert.
export async function GET(_req: Request, { params }: Ctx) {
  try {
    const { slug } = await params;
    const client = await db.client.findUnique({ where: { smartRouterSlug: slug } });
    if (!client) return notFound("Smart Router link not found");
    return ok({
      businessName: client.businessName,
      industry: client.industry,
      googleProfileUrl: client.googleProfileUrl,
      smartRouterSlug: client.smartRouterSlug,
    });
  } catch (e) {
    console.error(e);
    return serverError();
  }
}
