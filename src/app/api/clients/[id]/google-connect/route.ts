import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { encrypt } from "@/lib/crypto";
import { ok, bad, unauthorized, notFound, serverError } from "@/lib/api";

type Ctx = { params: Promise<{ id: string }> };

// POST /api/clients/[id]/google-connect
// DEMO MODE connect: when GOOGLE_CLIENT_ID is not configured, this simulates
// the OAuth flow by storing a fake (but encrypted) refresh token so the UI
// shows a connected state. Use the real "Connect Google Business" button
// (which redirects to Google) when GOOGLE_CLIENT_ID is set.
//
// DELETE /api/clients/[id]/google-connect
// Disconnects Google Business Profile: clears the stored refresh token.
export async function POST(_req: Request, { params }: Ctx) {
  try {
    const admin = await requireAdmin().catch(() => null);
    if (!admin) return unauthorized();
    const { id } = await params;
    const client = await db.client.findUnique({ where: { id } });
    if (!client) return notFound("Client not found");

    // Store a demo token (encrypted) so the system treats this client as connected.
    // In production with real GOOGLE_CLIENT_ID, use the OAuth flow instead.
    const demoToken = encrypt("demo_refresh_token_" + Date.now());
    const updated = await db.client.update({
      where: { id },
      data: {
        googleRefreshToken: demoToken,
        googleConnected: true,
        googleConnectedAt: new Date(),
      },
    });
    await db.activity.create({
      data: {
        clientId: id,
        type: "WEBHOOK_CONNECTED",
        message: "Google Business Profile connected (demo mode). Live sync would start now.",
        createdAt: new Date(),
      },
    });
    return ok({ ok: true, googleConnected: true, demo: true });
  } catch (e) {
    console.error(e);
    return serverError();
  }
}

export async function DELETE(_req: Request, { params }: Ctx) {
  try {
    const admin = await requireAdmin().catch(() => null);
    if (!admin) return unauthorized();
    const { id } = await params;
    const client = await db.client.findUnique({ where: { id } });
    if (!client) return notFound("Client not found");
    const updated = await db.client.update({
      where: { id },
      data: {
        googleRefreshToken: null,
        googleConnected: false,
        googleConnectedAt: null,
      },
    });
    await db.activity.create({
      data: {
        clientId: id,
        type: "WEBHOOK_CONNECTED",
        message: "Google Business Profile disconnected.",
        createdAt: new Date(),
      },
    });
    return ok({ ok: true, googleConnected: false });
  } catch (e) {
    console.error(e);
    return serverError();
  }
}
