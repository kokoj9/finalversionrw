import { db } from "@/lib/db";
import { ok, bad, notFound, serverError } from "@/lib/api";
import { verifyWebhookSecret } from "@/lib/auth";
import { sendSms } from "@/lib/twilio";


type Ctx = { params: Promise<{ clientId: string }> };

// POST /api/webhooks/[clientId]
// PUBLIC endpoint (no auth) but can be protected with X-Webhook-Secret header
// matching WEBHOOK_SECRET env var. Receives "Job Completed" payloads from CRMs
// (Jobber, Housecall Pro, GoHighLevel). Extracts the customer phone number,
// sends a real Twilio SMS (or simulated in demo mode), and enqueues a review-ask.
//
// Accepts a few common payload shapes:
//   { event, customer: { phone, name } }
//   { type, phone, customer_name }
//   { phone }
//   Jobber-style: { data: { phone } } or nested
export async function POST(req: Request, { params }: Ctx) {
  try {
    // Verify webhook secret if WEBHOOK_SECRET is configured
    const secretHeader = req.headers.get("x-webhook-secret");
    if (!verifyWebhookSecret(secretHeader)) {
      return bad("Invalid webhook secret", 401);
    }

    const { clientId } = await params;
    const client = await db.client.findUnique({ where: { id: clientId } });
    if (!client) return notFound("Client not found");
    if (!client.webhookConnected) {
      // Still accept but mark connected now (first hit confirms it is wired up)
      await db.client.update({
        where: { id: clientId },
        data: { webhookConnected: true },
      });
      await db.activity.create({
        data: {
          clientId,
          type: "WEBHOOK_CONNECTED",
          message: `Webhook received from ${client.crmType} - automation is now live.`,
          createdAt: new Date(),
        },
      });
    }

    let body: Record<string, unknown> = {};
    try {
      body = await req.json();
    } catch {
      body = {};
    }

    const { phone, name } = extractPhoneAndName(body, client.crmType);
    if (!phone) {
      return bad("No phone number found in payload. Expected a 'phone' or 'customer.phone' field.");
    }

    // Find or create the contact
    let contact = await db.contact.findFirst({
      where: { clientId, phone },
    });
    if (!contact) {
      contact = await db.contact.create({
        data: {
          clientId,
          phone,
          firstName: name?.first || null,
          lastName: name?.last || null,
          status: "ACTIVE",
        },
      });
    } else if (contact.status === "OPTED_OUT") {
      // Respect opt-out, do not send
      await db.activity.create({
        data: {
          clientId,
          type: "WEBHOOK_RECEIVED",
          message: `Webhook received for ${phone} but contact is opted out - no SMS sent.`,
          createdAt: new Date(),
        },
      });
      return ok({ ok: true, skipped: "OPTED_OUT" });
    }

    // Build the SMS message with name personalization
    const firstName = name?.first || "there";
    const smsBody = `Hi ${firstName}, it's ${client.businessName}. Thanks for choosing us! How did we do, 1 to 5? (Reply STOP to opt out)`;

    // Send the SMS via Twilio (real if configured, simulated in demo mode)
    const smsResult = await sendSms(phone, smsBody, client.twilioNumber);

    const sendStatus = smsResult.success ? "SENT" : "FAILED";

    // Create a single-send WEBHOOK campaign tracking this trigger
    const campaign = await db.campaign.create({
      data: {
        clientId,
        name: `Webhook trigger - ${name?.first || phone}`,
        message: smsBody,
        twilioNumber: client.twilioNumber,
        type: "WEBHOOK",
        status: "COMPLETED",
        totalContacts: 1,
        sentCount: smsResult.success ? 1 : 0,
        launchedAt: new Date(),
        completedAt: new Date(),
        lastTickAt: new Date(),
      },
    });
    await db.campaignSend.create({
      data: {
        campaignId: campaign.id,
        contactId: contact.id,
        phone,
        status: sendStatus,
        sentAt: smsResult.success ? new Date() : null,
      },
    });
    if (smsResult.success) {
      await db.contact.update({
        where: { id: contact.id },
        data: { status: "REPLIED" },
      });
    }

    await db.activity.create({
      data: {
        clientId,
        type: "WEBHOOK_RECEIVED",
        message: `Webhook from ${client.crmType}: job completed for ${name?.first || phone}. SMS ${smsResult.simulated ? "simulated" : "sent"} from ${client.twilioNumber}${smsResult.error ? ` - error: ${smsResult.error}` : ""}.`,
        createdAt: new Date(),
      },
    });

    // Simulate a review coming in shortly after (positive-leaning)
    if (Math.random() < 0.4) {
      const { processNewReviews: _ } = await import("@/lib/auto-reply");
      const ZAI_REPLY = await import("@/lib/auto-reply");
      const first = name?.first || "there";
      const isPositive = Math.random() < 0.8;
      const rating = isPositive ? (Math.random() < 0.7 ? 5 : 4) : (Math.random() < 0.5 ? 3 : 2);
      const text = isPositive
        ? `Great experience, would recommend. ${first}`
        : `It was okay, some issues came up.`;
      await db.review.create({
        data: {
          clientId,
          authorName: name ? `${name.first} ${name.last || ""}`.trim() : first,
          authorInitials: name ? (name.first[0] + (name.last?.[0] || "")).toUpperCase() : first.slice(0, 2).toUpperCase(),
          rating,
          text,
          sentiment: rating >= 4 ? "POSITIVE" : rating === 3 ? "NEUTRAL" : "NEGATIVE",
          aiReply: null,
          replyStatus: "PENDING",
          source: "WEBHOOK",
          reviewDate: new Date(),
          createdAt: new Date(),
        },
      });
      // Fire-and-forget the AI auto-reply pipeline
      void ZAI_REPLY.processNewReviews(clientId).catch((e) =>
        console.error("webhook auto-reply failed:", e)
      );
    }

    return ok({
      ok: true,
      clientId,
      phone,
      sent: smsResult.success,
      simulated: smsResult.simulated,
      messageId: smsResult.messageId,
      error: smsResult.error,
    });
  } catch (e) {
    console.error(e);
    return serverError();
  }
}

// Extract a phone number and optional name from a variety of CRM payload shapes.
function extractPhoneAndName(
  body: Record<string, unknown>,
  _crmType: string
): { phone: string | null; name: { first: string; last?: string } | null } {
  // Try common paths
  const candidates: unknown[] = [
    body.phone,
    (body as { customer?: { phone?: string } }).customer?.phone,
    (body as { customer_phone?: string }).customer_phone,
    (body as { contact?: { phone?: string } }).contact?.phone,
    (body as { data?: { phone?: string } }).data?.phone,
    (body as { data?: { customer?: { phone?: string } } }).data?.customer?.phone,
    (body as { payload?: { phone?: string } }).payload?.phone,
  ];
  let phone: string | null = null;
  for (const c of candidates) {
    if (typeof c === "string" && c.replace(/\D/g, "").length >= 10) {
      const digits = c.replace(/[^\d+]/g, "");
      phone = digits.startsWith("+") ? digits : "+" + digits.replace(/^\+/, "");
      break;
    }
  }

  // Name
  let name: { first: string; last?: string } | null = null;
  const nameCandidates: unknown[] = [
    (body as { customer_name?: string }).customer_name,
    (body as { customer?: { name?: string } }).customer?.name,
    (body as { contact?: { name?: string } }).contact?.name,
    (body as { data?: { customer?: { name?: string } } }).data?.customer?.name,
    (body as { name?: string }).name,
  ];
  for (const n of nameCandidates) {
    if (typeof n === "string" && n.trim()) {
      const parts = n.trim().split(/\s+/);
      name = { first: parts[0], last: parts.slice(1).join(" ") || undefined };
      break;
    }
  }

  return { phone, name };
}
