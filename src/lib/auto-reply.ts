// Auto-reply engine: processes incoming reviews through the AI reply pipeline.
//
// Rules (per the DFY spec):
//   - 4 and 5 star reviews: generate an AI reply and AUTO-POST it to Google
//     with zero client intervention. replyStatus = AUTO_POSTED, autoPosted = true.
//   - 1 to 3 star reviews: generate an AI draft reply but do NOT auto-post.
//     replyStatus = DRAFT. The client dashboard surfaces these as a red alert
//     "Negative Review - Review Draft" for the owner to review and approve.
//
// In production the auto-post step calls the Google Business Profile API to
// publish the reply. Here we simulate that by setting postedAt.
import { db } from "@/lib/db";
import { generateReviewReply, sentimentForRating } from "@/lib/llm";
import { refreshClientStats } from "@/lib/drip";
import { postReviewReplyForClient } from "@/lib/google-business";

export interface ProcessResult {
  clientId: string;
  processed: number;
  autoPosted: number;
  drafted: number;
}

/**
 * Find all reviews for a client that still need AI processing (aiReply is null
 * and replyStatus is PENDING) and run them through the auto-reply pipeline.
 * Safe to call repeatedly - idempotent.
 */
export async function processNewReviews(clientId: string): Promise<ProcessResult> {
  const client = await db.client.findUnique({ where: { id: clientId } });
  if (!client) return { clientId, processed: 0, autoPosted: 0, drafted: 0 };

  const pending = await db.review.findMany({
    where: { clientId, aiReply: null, replyStatus: "PENDING" },
    orderBy: { createdAt: "asc" },
    take: 10,
  });

  let autoPosted = 0;
  let drafted = 0;

  for (const review of pending) {
    const reply = await generateReviewReply({
      businessName: client.businessName,
      industry: client.industry,
      serviceProvided: client.serviceProvided,
      authorName: review.authorName,
      rating: review.rating,
      reviewText: review.text,
    });

    const isPositive = review.rating >= 4;

    if (isPositive) {
      // Auto-post to Google via the client's OWN refresh token (multi-tenant).
      // Real API call when Google OAuth is configured + client is connected;
      // simulated otherwise.
      const googleResult = await postReviewReplyForClient(
        client.googleRefreshToken,
        `accounts/~/locations/~/reviews/${review.id}`,
        reply
      );
      await db.review.update({
        where: { id: review.id },
        data: {
          aiReply: reply,
          replyStatus: "AUTO_POSTED",
          autoPosted: true,
          postedAt: new Date(),
        },
      });
      autoPosted++;
      await db.activity.create({
        data: {
          clientId,
          type: "AUTO_REPLY_POSTED",
          message: `AI reply auto-posted to Google for a ${review.rating}-star review from ${review.authorName}.`,
          createdAt: new Date(),
        },
      });
    } else {
      // Draft only - surface as a red alert for the client
      await db.review.update({
        where: { id: review.id },
        data: {
          aiReply: reply,
          replyStatus: "DRAFT",
          autoPosted: false,
        },
      });
      drafted++;
      await db.activity.create({
        data: {
          clientId,
          type: "NEGATIVE_DRAFT",
          message: `Negative ${review.rating}-star review from ${review.authorName} needs your review before posting.`,
          createdAt: new Date(),
        },
      });
    }
  }

  if (pending.length > 0) {
    await refreshClientStats(clientId);
  }

  return {
    clientId,
    processed: pending.length,
    autoPosted,
    drafted,
  };
}

/**
 * Simulate the daily Google Business Profile API sync: fetches "new" Google
 * reviews for all clients whose webhook is connected. In production this calls
 * the Google Business API; here we synthesize 0-2 new reviews per client so
 * the cron flow is demonstrable. After creating them, processNewReviews runs
 * the AI auto-reply pipeline.
 */
export async function runGoogleReviewSync(): Promise<{
  clientsRun: number;
  reviewsFetched: number;
  autoPosted: number;
  drafted: number;
}> {
  const clients = await db.client.findMany({
    where: { googleConnected: true, status: "ACTIVE" },
  });

  let reviewsFetched = 0;
  let autoPosted = 0;
  let drafted = 0;

  for (const client of clients) {
    // Simulate 0-2 new Google reviews per client per sync
    const count = Math.floor(Math.random() * 3);
    for (let i = 0; i < count; i++) {
      const r = synthesizeGoogleReview();
      const author = makeAuthorName();
      await db.review.create({
        data: {
          clientId: client.id,
          authorName: author,
          authorInitials: initialsFromName(author),
          rating: r.rating,
          text: r.text,
          sentiment: sentimentForRating(r.rating),
          aiReply: null,
          replyStatus: "PENDING",
          source: "GOOGLE",
          reviewDate: new Date(),
          createdAt: new Date(),
        },
      });
      reviewsFetched++;
      await db.activity.create({
        data: {
          clientId: client.id,
          type: "REVIEW_RECEIVED",
          message: `New ${r.rating}-star Google review fetched from ${author}.`,
          createdAt: new Date(),
        },
      });
    }

    if (count > 0) {
      const result = await processNewReviews(client.id);
      autoPosted += result.autoPosted;
      drafted += result.drafted;
    }
  }

  return { clientsRun: clients.length, reviewsFetched, autoPosted, drafted };
}

const GOOGLE_REVIEW_TEXTS = {
  five: [
    "Found this place on Google and so glad I did. Friendly, fast, and the results were great. Highly recommend to anyone nearby.",
    "Fantastic experience. Easy to find, clean, and the staff genuinely cared. Five stars.",
    "Best service in the area. Quick booking, on time, and they explained everything. Will return.",
  ],
  four: [
    "Really good experience overall. Solid work and friendly staff. Minor wait but worth it.",
    "Mostly great. Professional team and good outcome. Slight communication hiccup but they fixed it.",
  ],
  three: [
    "It was okay. Got the job done but felt a bit rushed. Average for the price.",
    "Mixed experience. End result was fine but scheduling was a hassle.",
  ],
  two: [
    "Disappointing visit. Started late and no apology. Work was passable at best.",
    "Not great. Had to follow up multiple times for an update.",
  ],
  one: [
    "Very frustrated. They missed the appointment window entirely. Hoping management reaches out.",
    "Poor experience. Unclear communication and the issue was not resolved.",
  ],
};

function synthesizeGoogleReview(): { rating: number; text: string } {
  const roll = Math.random();
  if (roll < 0.6) return { rating: 5, text: pick(GOOGLE_REVIEW_TEXTS.five) };
  if (roll < 0.78) return { rating: 4, text: pick(GOOGLE_REVIEW_TEXTS.four) };
  if (roll < 0.88) return { rating: 3, text: pick(GOOGLE_REVIEW_TEXTS.three) };
  if (roll < 0.95) return { rating: 2, text: pick(GOOGLE_REVIEW_TEXTS.two) };
  return { rating: 1, text: pick(GOOGLE_REVIEW_TEXTS.one) };
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

const FIRSTS = ["Sarah","Mike","Jess","Dave","Em","Chris","Aman","Tyler","Lauren","Marc","Priya","Dan","Han","Tom","Grace","Omar","Nina","Carl","Beth","Ravi","Kel","Jon","Mia","Dev","Rosa","Ethan","Lila","Sam","Van","Jor"];
const LASTS = ["Benn","Cart","Ngu","Pat","Gar","Kim","Walsh","Oka","Rey","Schmidt","Lop","Murph","Cohen","Brooks","Tran","Iq","Sant","Fisch","Hayes","Vargas","Doyle","Khan","Mendez","Price","Adler","Cole","Riv","Sutton","Hahn","Wells"];

function makeAuthorName(): string {
  return `${pick(FIRSTS)} ${pick(LASTS)}`;
}

function initialsFromName(name: string): string {
  const parts = (name || "").split(" ").filter(Boolean);
  if (parts.length === 0) return "??";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
