// Seed script for the Review Reputation Engine
// Run with: bun run prisma/seed.ts
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const db = new PrismaClient();

const now = new Date();
const daysAgo = (n: number) => new Date(now.getTime() - n * 86400000);
const hoursAgo = (n: number) => new Date(now.getTime() - n * 3600000);
const minsAgo = (n: number) => new Date(now.getTime() - n * 60000);

function randPhone() {
  let p = "+1";
  for (let i = 0; i < 10; i++) p += Math.floor(Math.random() * 10);
  return p;
}

const firstNames = ["Sarah","Mike","Jessica","David","Emily","Chris","Amanda","Tyler","Lauren","Marcus","Priya","Daniel","Hannah","Tom","Grace","Omar","Nina","Carlos","Beth","Ravi","Kelly","Jonas","Mia","Devon","Rosa","Ethan","Lila","Sam","Vanessa","Jordan"];
const lastNames = ["Bennett","Carter","Nguyen","Patel","Garcia","Kim","Walsh","Okafor","Reyes","Schmidt","Lopez","Murphy","Cohen","Brooks","Tran","Iqbal","Santos","Fischer","Hayes","Vargas","Doyle","Khan","Mendez","Price","Adler","Cole","Rivera","Sutton","Hahn","Wells"];

function randName() {
  return {
    first: firstNames[Math.floor(Math.random() * firstNames.length)],
    last: lastNames[Math.floor(Math.random() * lastNames.length)],
  };
}

async function main() {
  console.log("Seeding database...");

  // Wipe
  await db.activity.deleteMany();
  await db.campaignSend.deleteMany();
  await db.campaign.deleteMany();
  await db.review.deleteMany();
  await db.contact.deleteMany();
  await db.user.deleteMany();
  await db.client.deleteMany();

  // Admin
  const adminPassword = await bcrypt.hash("admin123", 10);
  const admin = await db.user.create({
    data: {
      email: "admin@repengine.com",
      password: adminPassword,
      name: "Alex Mercer",
      role: "ADMIN",
    },
  });

  // Clients
  const clientDefs = [
    {
      businessName: "Brightsmile Dental Group",
      industry: "Dental",
      contactName: "Dr. Lena Ortiz",
      googleProfileUrl: "https://g.page/brightsmile-dental",
      googleBusinessId: "0x8085807b4e7d9a9f:0x4c1b1c1b1c1b1c1b",
      serviceProvided: "dental cleanings and cosmetic dentistry",
      crmType: "JOBBER",
      twilioNumber: "+1 (415) 555-0142",
      smartRouterSlug: "brightsmile",
      webhookConnected: true,
      bccEmail: "brightsmile@in.repengine.app",
      avgRating: 4.8,
      totalReviews: 213,
      reviewsThisMonth: 27,
      pendingReplies: 4,
      plan: "SCALE",
      monthlyFee: 400,
    },
    {
      businessName: "Ember & Oak Kitchen",
      industry: "Restaurant",
      contactName: "Marco Bianchi",
      googleProfileUrl: "https://g.page/ember-oak-kitchen",
      googleBusinessId: "0x8085807b4e7d9a9f:0x4c2c2c2c2c2c2c2c",
      serviceProvided: "private dining and catering",
      crmType: "HOUSECALL_PRO",
      twilioNumber: "+1 (415) 555-0177",
      smartRouterSlug: "emberoak",
      webhookConnected: true,
      bccEmail: "emberoak@in.repengine.app",
      avgRating: 4.6,
      totalReviews: 487,
      reviewsThisMonth: 41,
      pendingReplies: 2,
      plan: "SCALE",
      monthlyFee: 400,
    },
    {
      businessName: "Northwind HVAC Services",
      industry: "HVAC",
      contactName: "Greg Sullivan",
      googleProfileUrl: "https://g.page/northwind-hvac",
      googleBusinessId: "0x8085807b4e7d9a9f:0x4c3c3c3c3c3c3c3c",
      serviceProvided: "HVAC repair and seasonal maintenance",
      crmType: "JOBBER",
      twilioNumber: "+1 (415) 555-0193",
      smartRouterSlug: "northwind",
      webhookConnected: true,
      bccEmail: "northwind@in.repengine.app",
      avgRating: 4.7,
      totalReviews: 156,
      reviewsThisMonth: 18,
      pendingReplies: 3,
      plan: "GROWTH",
      monthlyFee: 250,
    },
    {
      businessName: "Lumiere MedSpa",
      industry: "MedSpa",
      contactName: "Dr. Priya Shah",
      googleProfileUrl: "https://g.page/lumiere-medspa",
      googleBusinessId: "0x8085807b4e7d9a9f:0x4c4c4c4c4c4c4c4c",
      serviceProvided: "facials and laser skin treatments",
      crmType: "GHL",
      twilioNumber: "+1 (415) 555-0156",
      smartRouterSlug: "lumiere",
      webhookConnected: true,
      bccEmail: "lumiere@in.repengine.app",
      avgRating: 4.9,
      totalReviews: 322,
      reviewsThisMonth: 33,
      pendingReplies: 1,
      plan: "GROWTH",
      monthlyFee: 250,
    },
    {
      businessName: "Apex Auto Detailing",
      industry: "Auto",
      contactName: "Darnell Reed",
      googleProfileUrl: "https://g.page/apex-auto-detail",
      googleBusinessId: null, // not yet connected - zero state demo
      serviceProvided: "full interior and exterior auto detailing",
      crmType: "OTHER",
      twilioNumber: "+1 (415) 555-0118",
      smartRouterSlug: "apexauto",
      webhookConnected: false, // zero state: webhook not connected yet
      bccEmail: "apexauto@in.repengine.app",
      avgRating: 4.5,
      totalReviews: 98,
      reviewsThisMonth: 12,
      pendingReplies: 2,
      plan: "STARTER",
      monthlyFee: 150,
    },
  ];

  const reviewTexts = {
    five: [
      "Absolutely incredible experience from start to finish. The team was professional, on time, and the results exceeded my expectations. I have already recommended them to three friends.",
      "Best decision I made this year. Friendly staff, clean facility, and they genuinely care about their customers. Five stars is not enough.",
      "Outstanding service. They took the time to explain everything and made me feel valued. Will definitely be coming back.",
      "Could not be happier. The attention to detail was unreal and the pricing was transparent with no surprises. Highly recommend.",
      "From the moment I walked in I felt taken care of. Quick, efficient, and genuinely kind people. This is how every business should run.",
    ],
    four: [
      "Really good experience overall. The service was solid and the staff was friendly. Only small thing was the wait time was a bit longer than expected, but worth it.",
      "Mostly great. The work itself was excellent, just wish communication leading up to the appointment had been a little clearer.",
      "Happy with the results. A couple of minor hiccups along the way but they handled it gracefully and made it right.",
      "Solid four stars. Professional team and good outcome. Pricing felt a touch high but the quality justifies it.",
    ],
    three: [
      "It was okay. Nothing terrible but nothing that blew me away either. The service got done, staff was fine, just felt a bit rushed.",
      "Mixed feelings. The end result was acceptable but the scheduling process was frustrating and I had to follow up twice.",
      "Average experience. They did the job but I expected a bit more attention given the price point.",
    ],
    two: [
      "Disappointing. The appointment started 45 minutes late and no one apologized. The work was passable but the whole experience felt disorganized.",
      "Not great. I had to call multiple times to get an update and the final result did not match what was promised.",
    ],
    one: [
      "Very frustrated. They missed the scheduled window entirely and I had to rearrange my whole day. Hoping management reaches out to make this right.",
      "Poor experience from start to finish. Unclear communication and the issue was not resolved. Would not recommend based on this visit.",
    ],
  };

  // SEO-friendly AI reply templates. Each includes the business name and the
  // service provided for local SEO, stays under 60 words, and uses no em dashes.
  const aiReplyTemplates = (businessName: string, service: string) => ({
    five: [
      `Thank you for the wonderful review! We are thrilled you loved your ${service} with ${businessName}. Our team takes pride in every visit, and we cannot wait to welcome you back soon.`,
      `We are so grateful for your kind words! Delivering top-quality ${service} is what ${businessName} is all about. Thank you for trusting us, and we look forward to seeing you again.`,
    ],
    four: [
      `Thank you for sharing this, and for the honest note on the wait. We are glad your ${service} with ${businessName} won you over, and we are tightening up scheduling. Hope to see you again soon!`,
    ],
    three: [
      `Thank you for the honest review of your ${service}. We hear you on feeling rushed, and ${businessName} is addressing that so every guest gets full attention. We would love to earn that fifth star next visit.`,
    ],
    two: [
      `We are sorry your ${service} felt disorganized, and we appreciate you sharing this. That is not the standard at ${businessName}. Please reach out directly so we can look into it and make it right.`,
    ],
    one: [
      `We are truly sorry for the frustration with your ${service}. Missing our scheduled window is on us, and ${businessName} wants to make it right. Please contact our manager directly so we can follow up personally.`,
    ],
  });

  for (const cdef of clientDefs) {
    const client = await db.client.create({ data: cdef });

    // For connected clients, store a demo Google refresh token (encrypted) so
    // the multi-tenant Google sync flow is demonstrable. In production each
    // client connects their own Business Profile via the real OAuth flow.
    if (cdef.webhookConnected) {
      const { encrypt } = await import("@/lib/crypto");
      await db.client.update({
        where: { id: client.id },
        data: {
          googleRefreshToken: encrypt("demo_refresh_token_" + client.id),
          googleConnected: true,
          googleConnectedAt: new Date(),
        },
      });
    }

    // Client user login (hashed password)
    const emailBase = cdef.smartRouterSlug;
    const clientPassword = await bcrypt.hash("client123", 10);
    await db.user.create({
      data: {
        email: `owner@${emailBase}.com`,
        password: clientPassword,
        name: cdef.contactName,
        role: "CLIENT",
        clientId: client.id,
      },
    });

    // Contacts (40-70 per client)
    const contactCount = 40 + Math.floor(Math.random() * 30);
    const contacts: { id: string }[] = [];
    for (let i = 0; i < contactCount; i++) {
      const nm = randName();
      const c = await db.contact.create({
        data: {
          clientId: client.id,
          phone: randPhone(),
          firstName: nm.first,
          lastName: nm.last,
          status: Math.random() < 0.08 ? "OPTED_OUT" : (Math.random() < 0.4 ? "REPLIED" : "ACTIVE"),
          sentiment: Math.random() < 0.4 ? (Math.random() < 0.8 ? "POSITIVE" : "NEUTRAL") : null,
          createdAt: daysAgo(Math.floor(Math.random() * 40)),
        },
      });
      contacts.push({ id: c.id });
    }

    // Campaigns: 1 active sending, 2 completed, 1 draft
    // Completed campaign A
    const compA = await db.campaign.create({
      data: {
        clientId: client.id,
        name: "Spring Follow-up Blast",
        message: `Hi {first}, it's ${cdef.businessName}. We loved serving you recently! How did we do, 1 to 5? Reply with a number. (Reply STOP to opt out)`,
        twilioNumber: cdef.twilioNumber,
        status: "COMPLETED",
        totalContacts: 120,
        sentCount: 120,
        reviewCount: 34,
        optOutCount: 5,
        dailyLimit: 25,
        createdAt: daysAgo(38),
        launchedAt: daysAgo(36),
        completedAt: daysAgo(31),
        lastTickAt: daysAgo(31),
      },
    });
    // Completed campaign B
    const compB = await db.campaign.create({
      data: {
        clientId: client.id,
        name: "Post-Service Review Ask",
        message: `Hi {first}, thanks for choosing ${cdef.businessName}! Your feedback means the world. How did we do, 1 to 5? (STOP to opt out)`,
        twilioNumber: cdef.twilioNumber,
        status: "COMPLETED",
        totalContacts: 85,
        sentCount: 85,
        reviewCount: 22,
        optOutCount: 3,
        dailyLimit: 25,
        createdAt: daysAgo(20),
        launchedAt: daysAgo(18),
        completedAt: daysAgo(14),
        lastTickAt: daysAgo(14),
      },
    });
    // Active sending campaign
    const active = await db.campaign.create({
      data: {
        clientId: client.id,
        name: "Monthly Review Drip - Active",
        message: `Hi {first}, ${cdef.businessName} here! We hope you loved your visit. Quick question: how did we do, 1 to 5? (STOP to opt out)`,
        twilioNumber: cdef.twilioNumber,
        status: "SENDING",
        totalContacts: 60,
        sentCount: 28,
        reviewCount: 8,
        optOutCount: 1,
        dailyLimit: 25,
        createdAt: daysAgo(3),
        launchedAt: daysAgo(2),
        lastTickAt: minsAgo(4),
      },
    });
    // Draft campaign
    await db.campaign.create({
      data: {
        clientId: client.id,
        name: "Quarterly Win-back Sequence",
        message: `Hi {first}, it's been a while since you visited ${cdef.businessName}. We would love your feedback - how did we do, 1 to 5? (STOP to opt out)`,
        twilioNumber: cdef.twilioNumber,
        status: "DRAFT",
        totalContacts: 0,
        sentCount: 0,
        dailyLimit: 25,
        createdAt: hoursAgo(6),
      },
    });

    // Campaign sends for active (28 sent, rest pending)
    for (let i = 0; i < active.totalContacts; i++) {
      const c = contacts[i % contacts.length];
      const isSent = i < active.sentCount;
      const isOptOut = isSent && i % 28 === 5;
      await db.campaignSend.create({
        data: {
          campaignId: active.id,
          contactId: c.id,
          phone: randPhone(),
          status: !isSent ? "PENDING" : isOptOut ? "OPTED_OUT" : "SENT",
          sentAt: isSent ? hoursAgo(48 - i) : null,
        },
      });
    }
    // Sends for completed A
    for (let i = 0; i < 60; i++) {
      const c = contacts[i % contacts.length];
      await db.campaignSend.create({
        data: {
          campaignId: compA.id,
          contactId: c.id,
          phone: randPhone(),
          status: i % 24 === 5 ? "OPTED_OUT" : "SENT",
          sentAt: daysAgo(35 - (i % 5)),
        },
      });
    }

    // Reviews: 14 per client. Per the DFY model:
    //   - 4 and 5 star: AI reply auto-posted to Google (AUTO_POSTED)
    //   - 1 to 3 star: AI reply drafted, pending client review (DRAFT)
    // The first `pendingReplies` entries are reserved as DRAFT (negatives) so
    // the client dashboard has actionable red alerts. The rest are auto-posted
    // positives plus a couple of fully-processed negatives.
    const reviewCount = 14;
    const draftCount = cdef.pendingReplies;
    const replies = aiReplyTemplates(cdef.businessName, cdef.serviceProvided || cdef.industry);
    for (let i = 0; i < reviewCount; i++) {
      const isDraft = i < draftCount;
      const ratingRoll = Math.random();
      let rating: number;
      let sentiment: string;
      let textPool: string[];
      let replyPool: string[];
      if (isDraft) {
        // negatives for the draft alerts
        if (ratingRoll < 0.5) { rating = 2; sentiment = "NEGATIVE"; textPool = reviewTexts.two; replyPool = replies.two; }
        else if (ratingRoll < 0.8) { rating = 3; sentiment = "NEUTRAL"; textPool = reviewTexts.three; replyPool = replies.three; }
        else { rating = 1; sentiment = "NEGATIVE"; textPool = reviewTexts.one; replyPool = replies.one; }
      } else {
        // positives that were auto-posted, plus occasional processed negative
        if (ratingRoll < 0.65) { rating = 5; sentiment = "POSITIVE"; textPool = reviewTexts.five; replyPool = replies.five; }
        else if (ratingRoll < 0.88) { rating = 4; sentiment = "POSITIVE"; textPool = reviewTexts.four; replyPool = replies.four; }
        else if (ratingRoll < 0.94) { rating = 3; sentiment = "NEUTRAL"; textPool = reviewTexts.three; replyPool = replies.three; }
        else { rating = 2; sentiment = "NEGATIVE"; textPool = reviewTexts.two; replyPool = replies.two; }
      }

      const nm = randName();
      const isPositive = rating >= 4;
      const replyStatus = isDraft
        ? "DRAFT"
        : isPositive
          ? "AUTO_POSTED"
          : "AUTO_POSTED"; // processed negatives also get posted after review
      const autoPosted = !isDraft && isPositive;
      const aiReply = replyPool[Math.floor(Math.random() * replyPool.length)];
      const postedAt = isDraft ? null : daysAgo(Math.floor(Math.random() * 20));

      await db.review.create({
        data: {
          clientId: client.id,
          authorName: `${nm.first} ${nm.last}`,
          authorInitials: nm.first[0] + nm.last[0],
          rating,
          text: textPool[Math.floor(Math.random() * textPool.length)],
          sentiment,
          aiReply,
          replyStatus,
          autoPosted,
          source: Math.random() < 0.7 ? "SMART_ROUTER" : "GOOGLE",
          reviewDate: daysAgo(Math.floor(Math.random() * 25)),
          postedAt,
          createdAt: daysAgo(Math.floor(Math.random() * 25)),
        },
      });
    }

    // Activities
    const actTypes = [
      { type: "CAMPAIGN_LAUNCHED", msg: `Campaign "${active.name}" launched to ${active.totalContacts} contacts` },
      { type: "SMS_SENT", msg: `${active.sentCount} SMS messages sent so far in active drip` },
      { type: "REVIEW_RECEIVED", msg: `New ${Math.random() < 0.7 ? "5-star" : "4-star"} review received from a recent customer` },
      { type: "AUTO_REPLY_POSTED", msg: `AI reply auto-posted to Google for a 5-star review - no action needed` },
      { type: "NEGATIVE_DRAFT", msg: `Negative review drafted - owner notified to review before posting` },
      { type: "WEBHOOK_RECEIVED", msg: `Webhook received from ${cdef.crmType}: job completed, SMS queued` },
      { type: "OPT_OUT", msg: `1 contact opted out via STOP reply` },
      { type: "REVIEW_RECEIVED", msg: `New review received via Smart Router link` },
      { type: "SMS_SENT", msg: `Drip batch of 25 messages queued for delivery` },
      { type: "CLIENT_LOGIN", msg: `Business owner logged in to review dashboard` },
      { type: "WEBHOOK_CONNECTED", msg: `Webhook connected to ${cdef.crmType} - automation is live` },
    ];
    for (let i = 0; i < 10; i++) {
      const a = actTypes[Math.floor(Math.random() * actTypes.length)];
      await db.activity.create({
        data: {
          clientId: client.id,
          type: a.type,
          message: a.msg,
          createdAt: hoursAgo(Math.floor(Math.random() * 120)),
        },
      });
    }
  }

  console.log("Seed complete.");
  console.log("Demo admin login:  admin@repengine.com (see seed source for demo password)");
  console.log("Demo client logins: owner@brightsmile.com, owner@emberoak.com, owner@northwind.com, owner@lumiere.com, owner@apexauto.com (see seed source for demo password)");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
