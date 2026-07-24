import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { ok, unauthorized, notFound, serverError } from "@/lib/api";

type Ctx = { params: Promise<{ id: string }> };

// PATCH /api/clients/[id]/connect-webhook
// Toggles the webhookConnected flag. The agency marks it connected once they
// have pasted the webhook URL into the client's CRM (Jobber/Housecall Pro/GHL).
export async function PATCH(_req: Request, { params }: Ctx) {
  try {
    const admin = await requireAdmin().catch(() => null);
    if (!admin) return unauthorized();
    const { id } = await params;
    const client = await db.client.findUnique({ where: { id } });
    if (!client) return notFound("Client not found");
    const updated = await db.client.update({
      where: { id },
      data: { webhookConnected: !client.webhookConnected },
    });
    await db.activity.create({
      data: {
        clientId: id,
        type: "WEBHOOK_CONNECTED",
        message: updated.webhookConnected
          ? `Webhook marked connected for ${client.businessName}. Automation is now live.`
          : `Webhook marked disconnected for ${client.businessName}.`,
        createdAt: new Date(),
      },
    });
    return ok({ ...updated, createdAt: updated.createdAt.toISOString() });
  } catch (e) {
    console.error(e);
    return serverError();
  }
}
