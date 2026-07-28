"use client";
// Client (Business Owner) Dashboard - DFY mode.
// 100% view-only analytics. The AI engine auto-posts replies to Google
// for 4-5 star reviews. 1-3 star reviews become red alert drafts the
// owner approves from the Reviews tab. Zero technical setup for the client.
import { useQuery } from "@tanstack/react-query";
import {
  Star,
  ArrowRight,
  Sparkles,
  Send,
  CheckCircle2,
  Rocket,
  Building2,
  UserMinus,
  LogIn,
  Webhook,
  Mail,
  Bot,
  AlertTriangle,
  Settings,
  Activity as ActivityIcon,
  type LucideIcon,
} from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import { useAppStore } from "@/lib/store";
import { apiGet } from "@/lib/api-client";
import type { ClientStats, Activity, ActivityType, Review } from "@/lib/types";
import { StarRating, RatingBars, EmptyState } from "@/components/shared";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { relativeTime } from "@/lib/format";
import { cn } from "@/lib/utils";

const ACTIVITY_ICON: Record<ActivityType, LucideIcon> = {
  SMS_SENT: Send,
  REVIEW_RECEIVED: Star,
  REPLY_APPROVED: CheckCircle2,
  CAMPAIGN_LAUNCHED: Rocket,
  CLIENT_ADDED: Building2,
  OPT_OUT: UserMinus,
  CLIENT_LOGIN: LogIn,
  WEBHOOK_RECEIVED: Webhook,
  BCC_RECEIVED: Mail,
  AUTO_REPLY_POSTED: Bot,
  NEGATIVE_DRAFT: AlertTriangle,
  WEBHOOK_CONNECTED: Webhook,
};

const ACTIVITY_COLOR: Record<ActivityType, string> = {
  SMS_SENT: "bg-sky-500/12 text-sky-600 dark:text-sky-400",
  REVIEW_RECEIVED: "bg-amber-500/12 text-amber-600 dark:text-amber-400",
  REPLY_APPROVED: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
  CAMPAIGN_LAUNCHED: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
  CLIENT_ADDED: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
  OPT_OUT: "bg-rose-500/12 text-rose-600 dark:text-rose-400",
  CLIENT_LOGIN: "bg-muted text-muted-foreground",
  WEBHOOK_RECEIVED: "bg-sky-500/12 text-sky-600 dark:text-sky-400",
  BCC_RECEIVED: "bg-sky-500/12 text-sky-600 dark:text-sky-400",
  AUTO_REPLY_POSTED: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
  NEGATIVE_DRAFT: "bg-rose-500/12 text-rose-600 dark:text-rose-400",
  WEBHOOK_CONNECTED: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
};

export function ClientDashboard() {
  const clientId = useAppStore((s) => s.session)?.clientId;
  const selectedClient = useAppStore((s) => s.selectedClient);
  const setClientView = useAppStore((s) => s.setClientView);

  const { data: stats, isLoading, isError } = useQuery({
    queryKey: ["client-stats", clientId],
    queryFn: () => apiGet<ClientStats>(`/api/clients/${clientId}/stats`),
    enabled: !!clientId,
  });

  const { data: activity = [] } = useQuery({
    queryKey: ["client-activity", clientId, 6],
    queryFn: () =>
      apiGet<Activity[]>(`/api/activity?clientId=${clientId}&limit=6`),
    enabled: !!clientId,
  });

  // DFY: pull the full review feed so we can count negative drafts (1-3 star,
  // awaiting owner approval) and auto-posted positives this month.
  const { data: reviews = [] } = useQuery({
    queryKey: ["reviews", clientId],
    queryFn: () => apiGet<Review[]>(`/api/reviews?clientId=${clientId}`),
    enabled: !!clientId,
  });

  const firstName =
    selectedClient?.contactName?.split(" ")[0]?.trim() || "there";
  const businessName = selectedClient?.businessName || "your business";
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const reviewsThisMonth = stats?.reviewsThisMonth ?? 0;

  // Negative drafts awaiting the owner's one human-in-loop approval.
  const draftCount = reviews.filter(
    (r) => r.replyStatus === "DRAFT"
  ).length;

  // Auto-posted positives in the current calendar month.
  const now = new Date();
  const autoPostedThisMonth = reviews.filter((r) => {
    if (!r.autoPosted) return false;
    const d = new Date(r.createdAt);
    return (
      d.getMonth() === now.getMonth() &&
      d.getFullYear() === now.getFullYear()
    );
  }).length;

  // Zero-state: the agency is still configuring this client's AI engine.
  // Show a calm full-screen setup card instead of the analytics dashboard.
  if (selectedClient && !selectedClient.webhookConnected) {
    return <ZeroState />;
  }

  if (!clientId) {
    return (
      <EmptyState
        icon={ActivityIcon}
        title="Account not linked"
        description="Your login is not linked to a business yet. Contact your agency."
      />
    );
  }

  if (isError) {
    return (
      <EmptyState
        icon={AlertTriangle}
        title="Could not load dashboard"
        description="Try refreshing the page. If this keeps happening, sign out and sign in again."
      />
    );
  }

  if (isLoading || !stats) {
    return <DashboardSkeleton />;
  }

  return (
    <div className="space-y-6">
      {/* Hero greeting */}
      <div className="relative overflow-hidden rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/10 via-primary/5 to-transparent p-6 sm:p-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-medium text-primary">{greeting},</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
              {firstName}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              <span className="font-semibold text-foreground">
                {businessName}
              </span>
              <span className="mx-2 text-muted-foreground/40">|</span>
              You generated{" "}
              <span className="font-semibold text-primary">
                {reviewsThisMonth}{" "}
                {reviewsThisMonth === 1 ? "review" : "reviews"}
              </span>{" "}
              this month.
            </p>
          </div>
          <div className="hidden shrink-0 items-center gap-2 rounded-full bg-primary/15 px-4 py-2 text-primary sm:flex">
            <Sparkles className="h-4 w-4" />
            <span className="text-sm font-medium">Keep it up!</span>
          </div>
        </div>
      </div>

      {/* Trust metrics - hero numbers */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {/* Reviews This Month */}
        <Card className="p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-muted-foreground">
                Reviews This Month
              </p>
              <p className="mt-2 text-4xl font-bold tracking-tight tabular-nums">
                {stats.reviewsThisMonth}
              </p>
              <div className="mt-2 flex items-center gap-2">
                <StarRating rating={stats.avgRating} size="sm" />
                <span className="text-xs text-muted-foreground">
                  Avg {stats.avgRating.toFixed(1)} stars
                </span>
              </div>
            </div>
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
              <Star className="h-6 w-6" />
            </div>
          </div>
        </Card>

        {/* Average Star Rating */}
        <Card className="p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-muted-foreground">
                Average Star Rating
              </p>
              <div className="mt-2 flex items-baseline gap-2">
                <p className="text-4xl font-bold tracking-tight tabular-nums">
                  {stats.avgRating.toFixed(1)}
                </p>
                <span className="text-sm text-muted-foreground">/ 5</span>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <StarRating rating={stats.avgRating} size="sm" />
                <span className="text-xs text-muted-foreground">
                  {stats.totalReviews} total reviews
                </span>
              </div>
            </div>
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-500/12 text-amber-600 dark:text-amber-400">
              <Star className="h-6 w-6" />
            </div>
          </div>
        </Card>

        {/* Drafts Needing Review (negative reviews awaiting owner approval) */}
        <Card className="p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-muted-foreground">
                Drafts Needing Review
              </p>
              <p className="mt-2 text-4xl font-bold tracking-tight tabular-nums">
                {draftCount}
              </p>
              <p className="mt-2 text-xs text-muted-foreground">
                {draftCount > 0
                  ? "Negative review drafts waiting"
                  : "All caught up"}
              </p>
              {draftCount > 0 ? (
                <Button
                  size="sm"
                  className="mt-3"
                  onClick={() => setClientView("client-reviews")}
                >
                  Review now
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              ) : (
                <div className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Nothing to review
                </div>
              )}
            </div>
            <div
              className={cn(
                "flex h-12 w-12 shrink-0 items-center justify-center rounded-xl",
                draftCount > 0
                  ? "bg-rose-500/12 text-rose-600 dark:text-rose-400"
                  : "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
              )}
            >
              {draftCount > 0 ? (
                <AlertTriangle className="h-6 w-6" />
              ) : (
                <CheckCircle2 className="h-6 w-6" />
              )}
            </div>
          </div>
        </Card>
      </div>

      {/* Auto-posted banner - the DFY headline number */}
      <div className="flex items-center gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/8 p-4 sm:p-5">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
          <Bot className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
            {autoPostedThisMonth}{" "}
            {autoPostedThisMonth === 1 ? "reply" : "replies"} auto-posted this
            month
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Your AI engine has handled {autoPostedThisMonth}{" "}
            {autoPostedThisMonth === 1 ? "reply" : "replies"} automatically.
          </p>
        </div>
      </div>

      {/* Chart + rating breakdown */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Reviews Over Time</CardTitle>
            <CardDescription>New reviews from the last 8 weeks</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={stats.reviewsTrend}
                  margin={{ top: 8, right: 8, bottom: 0, left: -16 }}
                >
                  <defs>
                    <linearGradient
                      id="reviewTrendFill"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="5%"
                        stopColor="oklch(0.58 0.13 160)"
                        stopOpacity={0.35}
                      />
                      <stop
                        offset="95%"
                        stopColor="oklch(0.58 0.13 160)"
                        stopOpacity={0}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="var(--border)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(d: string) => {
                      const dt = new Date(d);
                      return `${dt.getMonth() + 1}/${dt.getDate()}`;
                    }}
                  />
                  <YAxis
                    allowDecimals={false}
                    domain={[0, "auto"]}
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    tickLine={false}
                    axisLine={false}
                    width={32}
                  />
                  <Tooltip
                    cursor={{ stroke: "var(--border)", strokeWidth: 1 }}
                    contentStyle={{
                      borderRadius: 8,
                      border: "1px solid var(--border)",
                      background: "var(--popover)",
                      color: "var(--popover-foreground)",
                      fontSize: 12,
                    }}
                    labelFormatter={(d: string) => {
                      const dt = new Date(d);
                      return `${dt.getMonth() + 1}/${dt.getDate()}`;
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="count"
                    name="Reviews"
                    stroke="oklch(0.58 0.13 160)"
                    strokeWidth={2.5}
                    fill="url(#reviewTrendFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Rating Breakdown</CardTitle>
            <CardDescription>How customers rate you</CardDescription>
          </CardHeader>
          <CardContent>
            <RatingBars breakdown={stats.ratingBreakdown} />
            <div className="mt-5 rounded-lg bg-muted/60 p-3 text-center">
              <p className="text-xs text-muted-foreground">Overall average</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">
                {stats.avgRating.toFixed(1)}
                <span className="text-sm text-muted-foreground"> / 5</span>
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent activity */}
      <Card>
        <CardHeader>
          <CardTitle>Recent Activity</CardTitle>
          <CardDescription>
            What&apos;s been happening at {businessName}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {activity.length === 0 ? (
            <EmptyState
              icon={ActivityIcon}
              title="No activity yet"
              description="Your recent actions and customer interactions will appear here."
            />
          ) : (
            <ul className="space-y-1">
              {activity.map((a) => {
                const Icon = ACTIVITY_ICON[a.type] ?? ActivityIcon;
                const color =
                  ACTIVITY_COLOR[a.type] ?? "bg-muted text-muted-foreground";
                return (
                  <li
                    key={a.id}
                    className="flex items-start gap-3 rounded-lg px-2 py-2.5 transition hover:bg-muted/50"
                  >
                    <div
                      className={cn(
                        "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                        color
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm leading-snug text-foreground">
                        {a.message}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {relativeTime(a.createdAt)}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function ZeroState() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4 py-10">
      <Card className="max-w-md p-8 text-center sm:p-10">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Settings className="h-8 w-8 animate-spin [animation-duration:3.5s]" />
        </div>
        <h2 className="mt-6 text-xl font-bold tracking-tight sm:text-2xl">
          Your AI Engine is being configured
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Your agency is setting up your review automation. Check back soon.
        </p>
        <div className="mt-6 flex items-center justify-center gap-2 rounded-lg bg-muted/60 px-4 py-3 text-xs text-muted-foreground">
          <Sparkles className="h-3.5 w-3.5 text-primary" />
          <span>Questions? Contact your agency.</span>
        </div>
      </Card>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-28 w-full rounded-2xl" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-40 rounded-xl" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Skeleton className="h-80 rounded-xl lg:col-span-2" />
        <Skeleton className="h-80 rounded-xl" />
      </div>
      <Skeleton className="h-72 rounded-xl" />
    </div>
  );
}
