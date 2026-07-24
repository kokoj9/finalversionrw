// Shared TypeScript types mirroring the Prisma models and API shapes.
// Kept simple (no Prisma import) so they can be used on the client too.

export type Role = "ADMIN" | "CLIENT";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  clientId: string | null;
}

export type ClientPlan = "STARTER" | "GROWTH" | "SCALE";
export type ClientStatus = "ACTIVE" | "PAUSED";
export type CrmType = "JOBBER" | "HOUSECALL_PRO" | "GHL" | "OTHER";

export interface Client {
  id: string;
  businessName: string;
  industry: string;
  contactName: string;
  googleProfileUrl: string;
  googleBusinessId: string | null;
  googleRefreshToken: string | null; // encrypted, never sent to the client
  googleConnected: boolean;
  googleConnectedAt: string | null;
  serviceProvided: string | null;
  crmType: CrmType;
  twilioNumber: string;
  smartRouterSlug: string;
  webhookConnected: boolean;
  bccEmail: string | null;
  avgRating: number;
  totalReviews: number;
  reviewsThisMonth: number;
  pendingReplies: number;
  status: ClientStatus;
  plan: ClientPlan;
  monthlyFee: number;
  createdAt: string;
}

export type ContactStatus = "ACTIVE" | "OPTED_OUT" | "REPLIED";
export type Sentiment = "POSITIVE" | "NEUTRAL" | "NEGATIVE" | null;

export interface Contact {
  id: string;
  clientId: string;
  phone: string;
  firstName: string | null;
  lastName: string | null;
  status: ContactStatus;
  sentiment: Sentiment;
  createdAt: string;
}

export type CampaignStatus = "DRAFT" | "SENDING" | "COMPLETED" | "PAUSED";
export type CampaignType = "DRIP" | "WEBHOOK";

export interface Campaign {
  id: string;
  clientId: string;
  name: string;
  message: string;
  twilioNumber: string;
  type: CampaignType;
  status: CampaignStatus;
  totalContacts: number;
  sentCount: number;
  reviewCount: number;
  optOutCount: number;
  dailyLimit: number;
  createdAt: string;
  launchedAt: string | null;
  completedAt: string | null;
  lastTickAt: string | null;
  client?: Pick<Client, "businessName" | "industry">;
}

export type CampaignSendStatus = "PENDING" | "SENT" | "FAILED" | "OPTED_OUT";

export interface CampaignSend {
  id: string;
  campaignId: string;
  contactId: string | null;
  phone: string;
  status: CampaignSendStatus;
  sentAt: string | null;
}

export type ReviewReplyStatus = "PENDING" | "APPROVED" | "POSTED" | "EDITED" | "AUTO_POSTED" | "DRAFT";
export type ReviewSource = "GOOGLE" | "SMART_ROUTER" | "WEBHOOK" | "BCC";

export interface Review {
  id: string;
  clientId: string;
  authorName: string;
  authorInitials: string;
  rating: number;
  text: string;
  sentiment: Sentiment;
  aiReply: string | null;
  replyStatus: ReviewReplyStatus;
  autoPosted: boolean;
  source: ReviewSource;
  reviewDate: string;
  postedAt: string | null;
  createdAt: string;
}

export type ActivityType =
  | "SMS_SENT"
  | "REVIEW_RECEIVED"
  | "REPLY_APPROVED"
  | "CAMPAIGN_LAUNCHED"
  | "CLIENT_ADDED"
  | "OPT_OUT"
  | "CLIENT_LOGIN"
  | "WEBHOOK_RECEIVED"
  | "BCC_RECEIVED"
  | "AUTO_REPLY_POSTED"
  | "NEGATIVE_DRAFT"
  | "WEBHOOK_CONNECTED";

export interface Activity {
  id: string;
  clientId: string | null;
  type: ActivityType;
  message: string;
  createdAt: string;
}

// A client as returned to the frontend (refresh token always stripped server-side)
export type SafeClient = Omit<Client, "googleRefreshToken">;

export interface ClientStats {
  client: SafeClient;
  reviewsThisMonth: number;
  avgRating: number;
  totalReviews: number;
  pendingReplies: number;
  sentThisMonth: number;
  reviewConversion: number;
  optOutRate: number;
  ratingBreakdown: { rating: number; count: number }[];
  reviewsTrend: { date: string; count: number }[];
}

export interface AgencyStats {
  totalClients: number;
  mrr: number;
  totalReviewsGenerated: number;
  totalSmsSent: number;
  avgRatingAcrossClients: number;
  activeCampaigns: number;
  pendingReplies: number;
  monthlyReviews: { month: string; count: number }[];
  clients: { id: string; businessName: string; industry: string; reviewsThisMonth: number; avgRating: number; mrr: number; status: ClientStatus }[];
}
