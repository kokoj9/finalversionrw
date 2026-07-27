import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { ok, bad, unauthorized, serverError, slugify, sanitizeClient } from "@/lib/api";

// GET /api/clients -> list all clients (admin only). Never exposes googleRefreshToken.
export async function GET() {
  try {
    const session = await requireAdmin().catch(() => null);
    if (!session) return unauthorized();
    const clients = await db.client.findMany({
      orderBy: { createdAt: "desc" },
    });
    return ok(clients.map((c) => sanitizeClient(c)));
  } catch (e) {
    console.error(e);
    return serverError();
  }
}

// POST /api/clients -> create a new client (admin only)
export async function POST(req: Request) {
  try {
    const session = await requireAdmin().catch(() => null);
    if (!session) return unauthorized();
    const body = await req.json();
    const {
      businessName,
      industry,
      contactName,
      googleProfileUrl,
      googleBusinessId,
      serviceProvided,
      crmType,
      twilioNumber,
      plan,
      monthlyFee,
    } = body;
    if (!businessName || !industry || !contactName || !googleProfileUrl || !twilioNumber) {
      return bad("Missing required fields");
    }
    let slug = slugify(businessName);
    // ensure uniqueness for both slug and bcc email
    let existing = await db.client.findUnique({ where: { smartRouterSlug: slug } });
    let n = 1;
    while (existing) {
      slug = `${slugify(businessName)}-${n++}`;
      existing = await db.client.findUnique({ where: { smartRouterSlug: slug } });
    }
    let bccEmail = `${slug}@in.repengine.app`;
    let bccExists = await db.client.findUnique({ where: { bccEmail } });
    let m = 1;
    while (bccExists) {
      bccEmail = `${slug}-${m++}@in.repengine.app`;
      bccExists = await db.client.findUnique({ where: { bccEmail } });
    }
    const client = await db.client.create({
      data: {
        businessName,
        industry,
        contactName,
        googleProfileUrl,
        googleBusinessId: googleBusinessId || null,
        serviceProvided: serviceProvided || null,
        crmType: crmType || "OTHER",
        twilioNumber,
        smartRouterSlug: slug,
        bccEmail,
        webhookConnected: false,
        plan: plan || "STARTER",
        monthlyFee: monthlyFee || 150,
      },
    });
    // create a client login user with a random temporary password
    const email = `owner@${slug}.com`;
    const { hashPassword } = await import("@/lib/password");
    const tempPassword = Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6);
    const hashedPassword = await hashPassword(tempPassword);
    await db.user.create({
      data: {
        email,
        password: hashedPassword,
        name: contactName,
        role: "CLIENT",
        clientId: client.id,
      },
    });
    await db.activity.create({
      data: {
        clientId: client.id,
        type: "CLIENT_ADDED",
        message: `${businessName} onboarded on the ${plan || "STARTER"} plan.`,
        createdAt: new Date(),
      },
    });
    return ok({ ...client, clientLoginEmail: email, clientLoginPassword: tempPassword });
  } catch (e) {
    console.error(e);
    return serverError();
  }
}
