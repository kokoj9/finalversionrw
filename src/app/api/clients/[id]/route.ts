import { db } from "@/lib/db";
import { requireAdmin, getSession } from "@/lib/auth";
import { ok, unauthorized, notFound, serverError, sanitizeClient } from "@/lib/api";

type Ctx = { params: Promise<{ id: string }> };

// An admin OR the client owner may access a client record.
async function getSessionForClientAccess(clientId: string) {
  const session = await getSession();
  if (!session) return null;
  if (session.role === "ADMIN") return session;
  if (session.role === "CLIENT" && session.clientId === clientId) return session;
  return null;
}

// GET /api/clients/[id]
export async function GET(_req: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const session = await getSessionForClientAccess(id);
    if (!session) return unauthorized();
    const client = await db.client.findUnique({ where: { id } });
    if (!client) return notFound("Client not found");
    return ok(sanitizeClient(client));
  } catch (e) {
    console.error(e);
    return serverError();
  }
}

// PATCH /api/clients/[id]
export async function PATCH(req: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const admin = await requireAdmin().catch(() => null);
    if (!admin) return unauthorized();
    const body = await req.json();
    const allowed = [
      "businessName","industry","contactName","googleProfileUrl","googleBusinessId",
      "serviceProvided","crmType","twilioNumber","webhookConnected","bccEmail",
      "status","plan","monthlyFee","avgRating","totalReviews","reviewsThisMonth","pendingReplies",
    ];
    const data: Record<string, unknown> = {};
    for (const k of allowed) if (k in body) data[k] = body[k];
    const updated = await db.client.update({ where: { id }, data });
    return ok(sanitizeClient(updated));
  } catch (e) {
    console.error(e);
    return serverError();
  }
}

// DELETE /api/clients/[id]
export async function DELETE(_req: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const admin = await requireAdmin().catch(() => null);
    if (!admin) return unauthorized();
    await db.client.delete({ where: { id } });
    return ok({ ok: true });
  } catch (e) {
    console.error(e);
    return serverError();
  }
}
