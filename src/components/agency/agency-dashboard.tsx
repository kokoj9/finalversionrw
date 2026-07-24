"use client";
// Agency control center: top-level KPIs, 6-month review trend, top clients,
// and a "Clients Needing Attention" list (pending replies or paused).
import { useQuery } from "@tanstack/react-query";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import {
  Users,
  DollarSign,
  Star,
  Send,
  Sparkles,
  AlertTriangle,
  ArrowRight,
  Building2,
} from "lucide-react";
import { apiGet } from "@/lib/api-client";
import type { AgencyStats, Client, Activity } from "@/lib/types";
import {
  StatCard,
  StarRating,
  PageHeader,
  InitialsAvatar,
  StatusPill,
  EmptyState,
} from "@/components/shared";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAppStore } from "@/lib/store";
import {
  formatCurrency,
  formatNumber,
  relativeTime,
} from "@/lib/format";
import {
  Send as SendIcon,
  Star as StarIcon,
  CheckCircle2,
  Rocket,
  UserPlus,
  UserX,
  LogIn,
  type LucideIcon,
} from "lucide-react";

const ACTIVITY_ICON: Record<string, LucideIcon> = {
  SMS_SENT: SendIcon,
  REVIEW_RECEIVED: StarIcon,
  REPLY_APPROVED: CheckCircle2,
  CAMPAIGN_LAUNCHED: Rocket,
  CLIENT_ADDED: UserPlus,
  OPT_OUT: UserX,
  CLIENT_LOGIN: LogIn,
};

export function AgencyDashboard() {
  const setAgencyView = useAppStore((s) => s.setAgencyView);
  const setSelectedClient = useAppStore((s) => s.setSelectedClient);

  const { data: stats, isLoading: statsLoading } = useQuery<AgencyStats>({
    queryKey: ["agency-stats"],
    queryFn: () => apiGet<AgencyStats>("/api/stats/agency"),
    refetchInterval: 15000,
  });

  const { data: clients } = useQuery<Client[]>({
    queryKey: ["clients"],
    queryFn: () => apiGet<Client[]>("/api/clients"),
  });

  // Recent activity: fetch the most recently-added client's feed for the dashboard preview.
  const firstClientId = clients?.[0]?.id;
  const { data: recentActivity } = useQuery<Activity[]>({
    queryKey: ["dashboard-activity", firstClientId],
    queryFn: () =>
      apiGet<Activity[]>(
        `/api/activity?clientId=${firstClientId}&limit=6`
      ),
    enabled: !!firstClientId,
    refetchInterval: 12000,
  });

  function openClient(c: { id: string; businessName: string; industry: string }) {
    setSelectedClient({
      id: c.id,
      businessName: c.businessName,
      industry: c.industry,
    } as Client);
    setAgencyView("agency-client-detail");
  }

  const topClients = [...(stats?.clients ?? [])]
    .sort((a, b) => b.reviewsThisMonth - a.reviewsThisMonth)
    .slice(0, 5);

  const attentionClients =
    clients
      ?.filter((c) => c.pendingReplies > 0 || c.status === "PAUSED")
      .sort((a, b) => b.pendingReplies - a.pendingReplies)
      .slice(0, 6) ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Agency Control Center"
        description="Live snapshot of every client, campaign, and review across your portfolio."
        action={
          <Button onClick={() => setAgencyView("agency-campaigns")}>
            <Send className="h-4 w-4" />
            Launch Campaign
          </Button>
        }
      />

      {/* KPI row */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
        {statsLoading ? (
          Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-32 rounded-xl" />
          ))
        ) : (
          <>
            <StatCard
              icon={Users}
              label="Total Clients"
              value={formatNumber(stats?.totalClients ?? 0)}
              sub="Active accounts"
              accent="emerald"
            />
            <StatCard
              icon={DollarSign}
              label="Monthly Recurring"
              value={formatCurrency(stats?.mrr ?? 0)}
              sub="Sum of all plans"
              accent="emerald"
            />
            <StatCard
              icon={Star}
              label="Reviews Generated"
              value={formatNumber(stats?.totalReviewsGenerated ?? 0)}
              sub="All-time across clients"
              accent="amber"
            />
            <StatCard
              icon={Send}
              label="SMS Sent"
              value={formatNumber(stats?.totalSmsSent ?? 0)}
              sub="Campaign volume"
              accent="default"
            />
            <StatCard
              icon={Sparkles}
              label="Avg Rating"
              value={(stats?.avgRatingAcrossClients ?? 0).toFixed(1)}
              sub="Across all clients"
              accent="amber"
            />
          </>
        )}
      </div>

      {/* Trend + top clients */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">
              Reviews Generated - Last 6 Months
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-2">
            {statsLoading ? (
              <Skeleton className="h-64 w-full rounded-lg" />
            ) : (
              <ResponsiveContainer width="100%" height={260}>
                <AreaChart
                  data={stats?.monthlyReviews ?? []}
                  margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.45} />
                      <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-muted" vertical={false} />
                  <XAxis
                    dataKey="month"
                    tickLine={false}
                    axisLine={false}
                    className="text-xs text-muted-foreground"
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    className="text-xs text-muted-foreground"
                    allowDecimals={false}
                    width={36}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 12,
                      border: "1px solid var(--border)",
                      background: "var(--popover)",
                      color: "var(--popover-foreground)",
                      fontSize: 12,
                    }}
                    labelStyle={{ fontWeight: 600 }}
                  />
                  <Area
                    type="monotone"
                    dataKey="count"
                    name="Reviews"
                    stroke="var(--primary)"
                    strokeWidth={2.5}
                    fill="url(#revGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Top Clients This Month</CardTitle>
          </CardHeader>
          <CardContent className="pt-2">
            {statsLoading ? (
              <div className="space-y-3">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full rounded-lg" />
                ))}
              </div>
            ) : topClients.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No clients yet.
              </p>
            ) : (
              <ul className="space-y-1">
                {topClients.map((c, idx) => (
                  <li key={c.id}>
                    <button
                      onClick={() => openClient(c)}
                      className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition hover:bg-accent"
                    >
                      <span className="w-4 text-xs font-bold text-muted-foreground">
                        {idx + 1}
                      </span>
                      <InitialsAvatar
                        initials={c.businessName.slice(0, 2).toUpperCase()}
                        name={c.businessName}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {c.businessName}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {c.industry} - {c.reviewsThisMonth} reviews
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <StarRating rating={c.avgRating} size="sm" />
                        <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                          {formatCurrency(c.mrr)}
                        </span>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Attention + recent activity */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-base">
                <AlertTriangle className="h-4 w-4 text-amber-500" />
                Clients Needing Attention
              </CardTitle>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setAgencyView("agency-clients")}
              >
                All clients
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="pt-2">
            {!clients ? (
              <div className="space-y-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full rounded-lg" />
                ))}
              </div>
            ) : attentionClients.length === 0 ? (
              <EmptyState
                icon={CheckCircle2}
                title="All caught up"
                description="No clients have pending replies or paused accounts right now."
              />
            ) : (
              <ul className="divide-y divide-border">
                {attentionClients.map((c) => (
                  <li
                    key={c.id}
                    className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0"
                  >
                    <InitialsAvatar
                      initials={c.businessName.slice(0, 2).toUpperCase()}
                      name={c.businessName}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {c.businessName}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {c.industry}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {c.pendingReplies > 0 && (
                        <span className="rounded-full bg-amber-500/12 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-400">
                          {c.pendingReplies} pending
                        </span>
                      )}
                      <StatusPill status={c.status} />
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openClient(c)}
                      >
                        View
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Recent Activity</CardTitle>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setAgencyView("agency-activity")}
              >
                All
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="pt-2">
            {!recentActivity ? (
              <div className="space-y-2">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-10 w-full rounded-lg" />
                ))}
              </div>
            ) : recentActivity.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No activity yet.
              </p>
            ) : (
              <ul className="scroll-thin max-h-[320px] space-y-3 overflow-y-auto pr-1">
                {recentActivity.map((a) => {
                  const Icon = ACTIVITY_ICON[a.type] ?? Sparkles;
                  return (
                    <li key={a.id} className="flex items-start gap-3">
                      <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                        <Icon className="h-3.5 w-3.5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm leading-snug">{a.message}</p>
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

      {/* Quick portfolio strip */}
      {clients && clients.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Portfolio</CardTitle>
          </CardHeader>
          <CardContent className="pt-2">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {clients.slice(0, 10).map((c) => (
                <button
                  key={c.id}
                  onClick={() => openClient(c)}
                  className="flex items-center gap-3 rounded-xl border border-border bg-background p-3 text-left transition hover:border-primary/40 hover:shadow-sm"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Building2 className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{c.businessName}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {c.industry}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
