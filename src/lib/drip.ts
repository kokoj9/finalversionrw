// Drip campaign simulation engine.
// In production this would throttle to 25 texts/day via a queue + Twilio.
// For the live demo we advance a small batch on each progress poll so the
// user sees the campaign move in real time. STOP replies opt contacts out,
// and a share of sends generate real reviews that flow into the client dashboard.
import { db } from "@/lib/db";
import { processNewReviews } from "@/lib/auto-reply";
import { sendSms } from "@/lib/twilio";

// Batch size per progress tick (demo accelerated; production = 25/day).
const TICK_BATCH = 3;
// Probabilities
const OPT_OUT_RATE = 0.04; // 4% of sends reply STOP
const REVIEW_RATE = 0.28; // 28% of sends leave a review
const POSITIVE_REVIEW_RATE = 0.82; // of reviews, 82% are 4-5 star

const REVIEW_TEXTS = {
  five: [
    "Amazing experience from start to finish. The team was friendly, on time, and the results were even better than I hoped.",
    "Could not be happier. Professional, clean, and genuinely caring staff. I have already told my neighbors about them.",
    "Five stars all the way. They explained everything clearly and the whole visit was smooth. Highly recommend.",
    "Best in town, hands down. The attention to detail was unreal and pricing was transparent. Will be back.",
    "So impressed. Quick, kind, and the results speak for themselves. Thank you to the whole team.",
  ],
  four: [
    "Really good experience overall. Service was solid and staff was friendly. Wait was a touch long but worth it.",
    "Mostly great. Work was excellent, just wish scheduling communication had been a bit clearer. Would use again.",
    "Happy with the results. A couple of minor hiccups but they handled it gracefully and made it right.",
    "Solid four stars. Professional team and good outcome. Pricing felt a bit high but quality justifies it.",
  ],
  three: [
    "It was okay. Nothing terrible but nothing that blew me away either. Got the job done, staff was fine.",
    "Mixed feelings. End result was acceptable but scheduling was frustrating and I had to follow up twice.",
    "Average experience. They did the job but I expected a bit more attention given the price point.",
  ],
  two: [
    "Disappointing. Appointment started late and no one apologized. Work was passable but felt disorganized.",
    "Not great. Had to call multiple times for an update and the final result did not match what was promised.",
  ],
  one: [
    "Very frustrated. They missed the scheduled window entirely. Hoping management reaches out to make this right.",
    "Poor experience from start to finish. Unclear communication and the issue was not resolved.",
  ],
};

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function firstNameFromAuthor(name: string): string {
  return (name || "there").split(" ")[0] || "there";
}

function initialsFromName(name: string): string {
  const parts = (name || "").split(" ").filter(Boolean);
  if (parts.length === 0) return "??";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function makeAuthorName(): string {
  const firsts = ["Sarah","Mike","Jess","Dave","Em","Chris","Aman","Tyler","Lauren","Marc","Priya","Dan","Han","Tom","Grace","Omar","Nina","Carl","Beth","Ravi","Kel","Jon","Mia","Dev","Rosa","Ethan","Lila","Sam","Van","Jor"];
  const lasts = ["Benn","Cart","Ngu","Pat","Gar","Kim","Walsh","Oka","Rey","Schmidt","Lop","Murph","Cohen","Brooks","Tran","Iq","Sant","Fisch","Hayes","Vargas","Doyle","Khan","Mendez","Price","Adler","Cole","Riv","Sutton","Hahn","Wells"];
  return `${pick(firsts)} ${pick(lasts)}`;
}

function ratingForSentiment(): { rating: number; sentiment: "POSITIVE" | "NEUTRAL" | "NEGATIVE"; text: string } {
  if (Math.random() < POSITIVE_REVIEW_RATE) {
    // 4 or 5
    if (Math.random() < 0.7) {
      return { rating: 5, sentiment: "POSITIVE", text: pick(REVIEW_TEXTS.five) };
    }
    return { rating: 4, sentiment: "POSITIVE", text: pick(REVIEW_TEXTS.four) };
  }
  if (Math.random() < 0.5) {
    return { rating: 3, sentiment: "NEUTRAL", text: pick(REVIEW_TEXTS.three) };
  }
  if (Math.random() < 0.5) {
    return { rating: 2, sentiment: "NEGATIVE", text: pick(REVIEW_TEXTS.two) };
  }
  return { rating: 1, sentiment: "NEGATIVE", text: pick(REVIEW_TEXTS.one) };
}

export interface DripResult {
  campaignId: string;
  status: string;
  sentCount: number;
  totalContacts: number;
  reviewCount: number;
  optOutCount: number;
  completed: boolean;
  newReviews: number;
  newOptOuts: number;
}

/**
 * Advance a campaign by one tick. Idempotent and safe to call from a GET
 * progress endpoint. Returns the updated counts.
 */
export async function advanceCampaign(campaignId: string): Promise<DripResult | null> {
  const campaign = await db.campaign.findUnique({ where: { id: campaignId } });
  if (!campaign || campaign.status !== "SENDING") return null;

  // Find pending sends, up to TICK_BATCH
  const pending = await db.campaignSend.findMany({
    where: { campaignId, status: "PENDING" },
    take: TICK_BATCH,
    orderBy: { id: "asc" },
  });

  if (pending.length === 0) {
    // Nothing left, mark complete
    await db.campaign.update({
      where: { id: campaignId },
      data: { status: "COMPLETED", completedAt: new Date(), lastTickAt: new Date() },
    });
    return {
      campaignId,
      status: "COMPLETED",
      sentCount: campaign.sentCount,
      totalContacts: campaign.totalContacts,
      reviewCount: campaign.reviewCount,
      optOutCount: campaign.optOutCount,
      completed: true,
      newReviews: 0,
      newOptOuts: 0,
    };
  }

  let newReviews = 0;
  let newOptOuts = 0;

  for (const send of pending) {
    const optsOut = Math.random() < OPT_OUT_RATE;
    if (optsOut) {
      // Mark send opted out, contact opted out
      await db.campaignSend.update({
        where: { id: send.id },
        data: { status: "OPTED_OUT", sentAt: new Date() },
      });
      if (send.contactId) {
        await db.contact.update({
          where: { id: send.contactId },
          data: { status: "OPTED_OUT" },
        });
      }
      newOptOuts++;
      await db.activity.create({
        data: {
          clientId: campaign.clientId,
          type: "OPT_OUT",
          message: "Contact replied STOP and was opted out of future campaigns.",
          createdAt: new Date(),
        },
      });
      continue;
    }

    // Send the SMS via Twilio (real if configured, simulated in demo mode)
    let firstName = "there";
    if (send.contactId) {
      const contact = await db.contact.findUnique({ where: { id: send.contactId } });
      if (contact?.firstName) firstName = contact.firstName;
    }
    const personalizedMessage = campaign.message.replace(/\{first\}/g, firstName);
    const smsResult = await sendSms(send.phone, personalizedMessage, campaign.twilioNumber);

    await db.campaignSend.update({
      where: { id: send.id },
      data: { status: smsResult.success ? "SENT" : "FAILED", sentAt: smsResult.success ? new Date() : null },
    });
    if (send.contactId && smsResult.success) {
      await db.contact.update({
        where: { id: send.contactId },
        data: { status: "REPLIED" },
      });
    }

    // Maybe a review comes in
    if (Math.random() < REVIEW_RATE) {
      const r = ratingForSentiment();
      const author = makeAuthorName();
      await db.review.create({
        data: {
          clientId: campaign.clientId,
          authorName: author,
          authorInitials: initialsFromName(author),
          rating: r.rating,
          text: r.text,
          sentiment: r.sentiment,
          aiReply: null,
          replyStatus: "PENDING",
          source: "SMART_ROUTER",
          reviewDate: new Date(),
          createdAt: new Date(),
        },
      });
      newReviews++;
      await db.activity.create({
        data: {
          clientId: campaign.clientId,
          type: "REVIEW_RECEIVED",
          message: `New ${r.rating}-star review received via Smart Router from ${firstNameFromAuthor(author)}.`,
          createdAt: new Date(),
        },
      });
    }
  }

  // Update campaign counts
  const sentDelta = pending.length - newOptOuts;
  const updated = await db.campaign.update({
    where: { id: campaignId },
    data: {
      sentCount: { increment: sentDelta },
      reviewCount: { increment: newReviews },
      optOutCount: { increment: newOptOuts },
      lastTickAt: new Date(),
    },
  });

  // Refresh client aggregate stats
  await refreshClientStats(campaign.clientId);

  // Fire-and-forget: process any new reviews through the AI auto-reply engine.
  // 4-5 star reviews get an AI reply and are auto-posted to Google; 1-3 star
  // reviews get a draft and surface as a red alert for the client to review.
  if (newReviews > 0) {
    void processNewReviews(campaign.clientId).catch((e) =>
      console.error("background auto-reply failed:", e)
    );
  }

  const completed = updated.sentCount >= updated.totalContacts;
  if (completed) {
    await db.campaign.update({
      where: { id: campaignId },
      data: { status: "COMPLETED", completedAt: new Date() },
    });
    await db.activity.create({
      data: {
        clientId: campaign.clientId,
        type: "CAMPAIGN_LAUNCHED",
        message: `Campaign "${campaign.name}" finished. ${updated.sentCount} sent, ${updated.reviewCount} reviews generated.`,
        createdAt: new Date(),
      },
    });
  }

  return {
    campaignId,
    status: completed ? "COMPLETED" : updated.status,
    sentCount: updated.sentCount,
    totalContacts: updated.totalContacts,
    reviewCount: updated.reviewCount,
    optOutCount: updated.optOutCount,
    completed,
    newReviews,
    newOptOuts,
  };
}

/** Recompute aggregate review stats for a client. */
export async function refreshClientStats(clientId: string) {
  const reviews = await db.review.findMany({ where: { clientId } });
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const thisMonth = reviews.filter((r) => new Date(r.createdAt) >= monthStart);
  const pending = reviews.filter((r) => r.replyStatus === "PENDING").length;
  const avg =
    reviews.length > 0
      ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length
      : 0;

  await db.client.update({
    where: { id: clientId },
    data: {
      totalReviews: reviews.length,
      reviewsThisMonth: thisMonth.length,
      pendingReplies: pending,
      avgRating: Math.round(avg * 10) / 10,
    },
  });
}
