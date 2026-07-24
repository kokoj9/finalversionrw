import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { ok, bad, unauthorized, notFound, serverError } from "@/lib/api";

type Ctx = { params: Promise<{ id: string }> };

// POST /api/campaigns/[id]/launch
// Queues all active (non-opted-out) contacts for the client into CampaignSend
// records (PENDING) and flips the campaign to SENDING. The drip is advanced
// lazily by the progress endpoint (simulating a 25/day throttle, accelerated
// for the live demo).
export async function POST(req: Request, { params }: Ctx) {
  try {
    const admin = await requireAdmin().catch(() => null);
    if (!admin) return unauthorized();
    const { id } = await params;
    const campaign = await db.campaign.findUnique({ where: { id } });
    if (!campaign) return notFound("Campaign not found");
    if (campaign.status === "SENDING") return bad("Campaign is already sending");
    if (campaign.status === "COMPLETED") return bad("Campaign already completed");

    // Optionally accept a fresh phone list to create contacts + sends on the fly
    let body: { phones?: string } = {};
    try {
      body = await req.json();
    } catch {
      body = {};
    }

    let contactsToQueue: { id: string; phone: string; firstName: string | null }[] = [];

    if (body.phones && typeof body.phones === "string") {
      // Create contacts from the pasted list and queue them
      const { parsePhoneList } = await import("@/lib/api");
      const parsed = parsePhoneList(body.phones);
      const created: { id: string; phone: string; firstName: string | null }[] = [];
      for (const p of parsed) {
        const c = await db.contact.create({
          data: {
            clientId: campaign.clientId,
            phone: p.phone,
            firstName: p.first || null,
            lastName: p.last || null,
            status: "ACTIVE",
          },
        });
        created.push({ id: c.id, phone: c.phone, firstName: c.firstName });
      }
      contactsToQueue = created;
    } else {
      // Queue all active contacts for the client
      const active = await db.contact.findMany({
        where: { clientId: campaign.clientId, status: "ACTIVE" },
        select: { id: true, phone: true, firstName: true },
      });
      contactsToQueue = active;
    }

    if (contactsToQueue.length === 0) {
      return bad("No active contacts to queue. Upload contacts or paste phone numbers first.");
    }

    // Remove any existing PENDING sends for this campaign (idempotent relaunch of a draft)
    await db.campaignSend.deleteMany({ where: { campaignId: id, status: "PENDING" } });

    // Create PENDING sends
    await db.campaignSend.createMany({
      data: contactsToQueue.map((c) => ({
        campaignId: id,
        contactId: c.id,
        phone: c.phone,
        status: "PENDING",
      })),
    });

    const updated = await db.campaign.update({
      where: { id },
      data: {
        status: "SENDING",
        totalContacts: contactsToQueue.length,
        sentCount: 0,
        reviewCount: 0,
        optOutCount: 0,
        launchedAt: new Date(),
        lastTickAt: new Date(),
      },
    });

    await db.activity.create({
      data: {
        clientId: campaign.clientId,
        type: "CAMPAIGN_LAUNCHED",
        message: `Campaign "${campaign.name}" launched to ${contactsToQueue.length} contacts from ${campaign.twilioNumber}.`,
        createdAt: new Date(),
      },
    });

    return ok({
      ...updated,
      createdAt: updated.createdAt.toISOString(),
      launchedAt: updated.launchedAt?.toISOString() ?? null,
      completedAt: updated.completedAt?.toISOString() ?? null,
      lastTickAt: updated.lastTickAt?.toISOString() ?? null,
    });
  } catch (e) {
    console.error(e);
    return serverError();
  }
}
