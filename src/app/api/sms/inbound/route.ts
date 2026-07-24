import { db } from "@/lib/db";
import { ok, bad, serverError } from "@/lib/api";
import { parseInboundSms, isOptOut } from "@/lib/twilio";

// POST /api/sms/inbound
// Twilio webhook for inbound SMS replies. When a customer replies STOP (or
// UNSUBSCRIBE, CANCEL, etc.), we opt them out of future campaigns.
// Configure this URL in your Twilio phone number's messaging webhook.
//
// Expects form-encoded data (Twilio's default): From, Body, MessageSid
export async function POST(req: Request) {
  try {
    const contentType = req.headers.get("content-type") || "";
    let formData: URLSearchParams;

    if (contentType.includes("application/x-www-form-urlencoded")) {
      const text = await req.text();
      formData = new URLSearchParams(text);
    } else {
      // Fallback: accept JSON { From, Body }
      const json = await req.json().catch(() => ({}));
      formData = new URLSearchParams();
      if (json.from) formData.set("From", json.from);
      if (json.body) formData.set("Body", json.body);
    }

    const parsed = parseInboundSms(formData);
    if (!parsed) {
      return bad("Missing From or Body fields");
    }

    const { from, body } = parsed;

    // Find the contact by phone across all clients
    const contact = await db.contact.findFirst({
      where: { phone: from },
    });

    if (!contact) {
      // Unknown number, just acknowledge
      return ok({ ok: true, matched: false });
    }

    if (isOptOut(body)) {
      await db.contact.update({
        where: { id: contact.id },
        data: { status: "OPTED_OUT" },
      });
      await db.activity.create({
        data: {
          clientId: contact.clientId,
          type: "OPT_OUT",
          message: `Customer ${from} replied "${body.trim()}" and was opted out.`,
          createdAt: new Date(),
        },
      });
      return ok({ ok: true, matched: true, optedOut: true });
    }

    // Non-STOP reply: record sentiment based on the reply (simple heuristic)
    const num = body.match(/\d/);
    let sentiment: "POSITIVE" | "NEUTRAL" | "NEGATIVE" | null = null;
    if (num) {
      const n = parseInt(num[0], 10);
      if (n >= 4) sentiment = "POSITIVE";
      else if (n === 3) sentiment = "NEUTRAL";
      else if (n <= 2) sentiment = "NEGATIVE";
    }
    if (sentiment) {
      await db.contact.update({
        where: { id: contact.id },
        data: { status: "REPLIED", sentiment },
      });
    }

    return ok({ ok: true, matched: true, optedOut: false, sentiment });
  } catch (e) {
    console.error(e);
    return serverError();
  }
}
