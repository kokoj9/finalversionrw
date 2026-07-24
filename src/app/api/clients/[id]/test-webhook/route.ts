import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { ok, unauthorized, notFound, serverError } from "@/lib/api";

type Ctx = { params: Promise<{ id: string }> };

// POST /api/clients/[id]/test-webhook
// Fires a sample "Job Completed" payload at this client's webhook URL to
// verify the integration end-to-end. Returns the webhook response.
export async function POST(_req: Request, { params }: Ctx) {
  try {
    const admin = await requireAdmin().catch(() => null);
    if (!admin) return unauthorized();
    const { id } = await params;
    const client = await db.client.findUnique({ where: { id } });
    if (!client) return notFound("Client not found");

    const samplePhone = "+1" + String(Math.floor(2000000000 + Math.random() * 7999999999));
    const payload = {
      event: "job.completed",
      crm: client.crmType,
      customer: {
        name: "Jamie Test Customer",
        phone: samplePhone,
      },
      job: {
        service: client.serviceProvided || client.industry,
        completedAt: new Date().toISOString(),
      },
    };

    // Call our own webhook endpoint internally (absolute URL based on request origin
    // is not available server-side reliably, so call the handler logic directly via fetch
    // to localhost). For the demo we hit the local route.
    const base = process.env.NODE_ENV === "production" ? "https://repengine.app" : "http://localhost:3000";
    const res = await fetch(`${base}/api/webhooks/${id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    return ok({ sent: true, status: res.status, response: data, samplePhone });
  } catch (e) {
    console.error(e);
    return serverError();
  }
}
