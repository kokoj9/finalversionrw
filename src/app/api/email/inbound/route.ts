import { db } from "@/lib/db";
import { ok, bad, serverError } from "@/lib/api";

// POST /api/email/inbound
// Simulates receiving a BCC email. In production this is wired to an email
// inbound service (SendGrid Inbound Parse, Postmark, etc.). The body contains
// the parsed email: { to, from, subject, text }. We match `to` to a client's
// bccEmail, parse a phone number out of the email body, and enqueue the SMS.
export async function POST(req: Request) {
  try {
    let body: { to?: string; from?: string; subject?: string; text?: string; html?: string };
    try {
      body = await req.json();
    } catch {
      return bad("Invalid JSON body");
    }
    const to = (body.to || "").toLowerCase().trim();
    if (!to) return bad("Missing 'to' field");

    const client = await db.client.findFirst({
      where: { bccEmail: to },
    });
    if (!client) {
      return bad(`No client found for BCC address ${to}`);
    }

    const text = body.text || body.html || "";
    const phoneMatch = text.match(/(\+?\d[\d\s().-]{9,})/);
    if (!phoneMatch) {
      await db.activity.create({
        data: {
          clientId: client.id,
          type: "BCC_RECEIVED",
          message: `BCC email received from ${body.from || "unknown"} but no phone number could be parsed.`,
          createdAt: new Date(),
        },
      });
      return bad("No phone number found in email body");
    }
    const digits = phoneMatch[1].replace(/[^\d+]/g, "");
    const phone = digits.startsWith("+") ? digits : "+" + digits.replace(/^\+/, "");

    // Find or create contact
    let contact = await db.contact.findFirst({ where: { clientId: client.id, phone } });
    if (!contact) {
      contact = await db.contact.create({
        data: { clientId: client.id, phone, status: "ACTIVE" },
      });
    }

    if (contact.status === "OPTED_OUT") {
      return ok({ ok: true, skipped: "OPTED_OUT" });
    }

    // Enqueue the SMS (simulate immediate send)
    const campaign = await db.campaign.create({
      data: {
        clientId: client.id,
        name: `BCC trigger - invoice email`,
        message: `Hi {first}, it's ${client.businessName}. Thanks for your business! How did we do, 1 to 5? (Reply STOP to opt out)`,
        twilioNumber: client.twilioNumber,
        type: "WEBHOOK",
        status: "COMPLETED",
        totalContacts: 1,
        sentCount: 1,
        launchedAt: new Date(),
        completedAt: new Date(),
        lastTickAt: new Date(),
      },
    });
    await db.campaignSend.create({
      data: { campaignId: campaign.id, contactId: contact.id, phone, status: "SENT", sentAt: new Date() },
    });
    await db.contact.update({ where: { id: contact.id }, data: { status: "REPLIED" } });

    await db.activity.create({
      data: {
        clientId: client.id,
        type: "BCC_RECEIVED",
        message: `BCC invoice email from ${body.from || "unknown"} triggered a review-ask SMS to ${phone}.`,
        createdAt: new Date(),
      },
    });

    return ok({ ok: true, clientId: client.id, phone, sent: true });
  } catch (e) {
    console.error(e);
    return serverError();
  }
}
