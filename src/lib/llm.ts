// AI review reply generation using z-ai-web-dev-sdk (backend only).
//
// Prompt rules (per the Review Reputation Engine spec):
//   - Under 60 words
//   - Grateful and professional
//   - Naturally includes the business name and the service provided (local SEO)
//   - No em dashes anywhere in the output
//   - 5 star: thank by name, mention service, invite back
//   - neutral (3-4): thank, acknowledge the gap, move it private
//   - negative (1-2): calm, apologize, never argue, take offline with a real contact
// Never reveal private customer details. Replies are public, so they speak to
// future customers too.
import ZAI from "z-ai-web-dev-sdk";

let zaiInstance: Awaited<ReturnType<typeof ZAI.create>> | null = null;

async function getZai() {
  if (!zaiInstance) zaiInstance = await ZAI.create();
  return zaiInstance;
}

export function sentimentForRating(rating: number): "POSITIVE" | "NEUTRAL" | "NEGATIVE" {
  if (rating >= 4) return "POSITIVE";
  if (rating === 3) return "NEUTRAL";
  return "NEGATIVE";
}

export async function generateReviewReply(opts: {
  businessName: string;
  industry: string;
  serviceProvided?: string | null;
  authorName: string;
  rating: number;
  reviewText: string;
}): Promise<string> {
  const sentiment = sentimentForRating(opts.rating);
  const service = opts.serviceProvided?.trim() || opts.industry;

  const guidelines =
    sentiment === "POSITIVE"
      ? "Thank the reviewer by their first name. Naturally mention the business name and the " + service + " service they received. Keep it warm and invite them back. One to two short sentences."
      : sentiment === "NEUTRAL"
        ? "Thank them for the honest feedback about the " + service + " service. Acknowledge the gap without excuses and invite them to reach out directly so you can make it right. Two to three short sentences."
        : "Apologize sincerely for the experience with the " + service + " service. Stay calm, do not argue, do not reveal private details. Offer a real contact path to take it offline. Two to three short sentences.";

  const systemPrompt =
    `You are an expert reputation manager writing a public Google review reply on behalf of ${opts.businessName}, a ${opts.industry} business. ` +
    `The reply will be posted publicly and must read as a real, professional, human response. ` +
    `Hard rules: under 60 words. Grateful and professional tone. Naturally include the business name "${opts.businessName}" and the service "${service}" for local SEO. ` +
    `Do NOT use em dashes (the character) anywhere. Do NOT use hashtags. Do NOT use quotation marks around the reply. Output only the reply text, no preamble. ` +
    `Guidelines for this reply: ${guidelines}`;

  const userPrompt =
    `Reviewer name: ${opts.authorName}\n` +
    `Star rating: ${opts.rating}/5\n` +
    `Review text: "${opts.reviewText}"\n\n` +
    `Write the public reply now. Under 60 words. No em dashes.`;

  try {
    const zai = await getZai();
    const completion = await zai.chat.completions.create({
      messages: [
        { role: "assistant", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      thinking: { type: "disabled" },
    });
    let reply = completion.choices[0]?.message?.content?.trim();
    if (!reply) throw new Error("Empty AI reply");
    // Strip surrounding quotes if the model added them
    reply = reply.replace(/^["']|["']$/g, "").trim();
    // Enforce no em dashes defensively
    reply = reply.replace(/\u2014/g, "-").replace(/\u2013/g, "-");
    return reply;
  } catch (err) {
    console.error("LLM reply generation failed:", err);
    return fallbackReply(opts.authorName, opts.businessName, service, sentiment);
  }
}

function fallbackReply(
  name: string,
  business: string,
  service: string,
  sentiment: "POSITIVE" | "NEUTRAL" | "NEGATIVE"
): string {
  const first = (name || "there").split(" ")[0] || "there";
  if (sentiment === "POSITIVE") {
    return `Thank you, ${first}! We are so glad you loved your ${service} with ${business}. Your kind words mean the world to our team, and we cannot wait to welcome you back.`;
  }
  if (sentiment === "NEUTRAL") {
    return `Thank you for the honest feedback on your ${service}, ${first}. We hear you and we are working on it. Please reach out to ${business} directly anytime so we can make it right.`;
  }
  return `We are truly sorry your ${service} fell short, ${first}. That is not our standard at ${business}. Please contact us directly so our manager can look into this and make it right.`;
}
