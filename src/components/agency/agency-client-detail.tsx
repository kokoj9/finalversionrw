"use client";
// Agency client detail: full 360 view with tabs (Overview, Campaigns,
// Reviews, Contacts, Integrations). Reads selectedClient from the store
// and refetches the full record + per-tab data by id.
import { useState, useEffect, useSyncExternalStore } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  Send,
  Star,
  MessageSquare,
  Users as UsersIcon,
  Upload,
  TrendingUp,
  Percent,
  Ban,
  Mail,
  Building2,
  Phone,
  ExternalLink,
  Loader2,
  Copy,
  Check,
  Cable,
  Webhook,
  RefreshCw,
  Plug,
  Plug2,
  Chrome,
  ChevronDown,
  Info,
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
import { apiGet, apiPost, apiPatch, apiDelete, ApiError } from "@/lib/api-client";
import type {
  Client,
  ClientStats,
  Campaign,
  Review,
  Contact,
  Activity,
  CrmType,
} from "@/lib/types";
import { useAppStore } from "@/lib/store";
import {
  PageHeader,
  StatCard,
  StarRating,
  StatusPill,
  SentimentBadge,
  RatingBars,
  InitialsAvatar,
  EmptyState,
  ProgressBar,
} from "@/components/shared";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  formatCurrency,
  formatDate,
  formatNumber,
  formatPhone,
  relativeTime,
} from "@/lib/format";

export function AgencyClientDetail() {
  const selectedClient = useAppStore((s) => s.selectedClient);
  const setAgencyView = useAppStore((s) => s.setAgencyView);
  const setSelectedClient = useAppStore((s) => s.setSelectedClient);
  const qc = useQueryClient();
  const [tab, setTab] = useState("overview");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [phoneText, setPhoneText] = useState("");
  const [copied, setCopied] = useState<"webhook" | "bcc" | null>(null);
  const [connectingGoogle, setConnectingGoogle] = useState(false);

  // Detect the OAuth callback redirect (?google_connected=1) on mount and
  // toast success, then clean the URL. The callback redirects to / with the
  // query param; if the user lands back here we surface the success toast.
  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      window.location.search.includes("google_connected=1")
    ) {
      toast.success("Google Business Profile connected successfully!");
      const url = new URL(window.location.href);
      url.searchParams.delete("google_connected");
      url.searchParams.delete("client");
      window.history.replaceState({}, "", url.toString());
    }
  }, []);

  // Resolve the absolute origin on the client only (avoids SSR window access
  // and hydration mismatches). useSyncExternalStore returns "" on the server
  // and during hydration, then window.location.origin after mount.
  const origin = useClientOrigin();

  const id = selectedClient?.id;

  // Always refetch the full client record (the store may hold a partial).
  const { data: client } = useQuery<Client>({
    queryKey: ["client", id],
    queryFn: () => apiGet<Client>(`/api/clients/${id}`),
    enabled: !!id,
    initialData: selectedClient ?? undefined,
  });

  const { data: stats, isLoading: statsLoading } = useQuery<ClientStats>({
    queryKey: ["client-stats", id],
    queryFn: () => apiGet<ClientStats>(`/api/clients/${id}/stats`),
    enabled: !!id,
    refetchInterval: 20000,
  });

  const { data: campaigns, isLoading: campsLoading } = useQuery<Campaign[]>({
    queryKey: ["client-campaigns", id],
    queryFn: () => apiGet<Campaign[]>(`/api/campaigns?clientId=${id}`),
    enabled: !!id && tab === "campaigns",
  });

  const { data: reviews, isLoading: reviewsLoading } = useQuery<Review[]>({
    queryKey: ["client-reviews", id],
    queryFn: () => apiGet<Review[]>(`/api/reviews?clientId=${id}`),
    enabled: !!id && tab === "reviews",
  });

  const { data: contacts, isLoading: contactsLoading } = useQuery<Contact[]>({
    queryKey: ["client-contacts", id],
    queryFn: () => apiGet<Contact[]>(`/api/contacts?clientId=${id}`),
    enabled: !!id && tab === "contacts",
  });

  const uploadMutation = useMutation({
    mutationFn: (phones: string) =>
      apiPost<{ uploaded: number; duplicates: number; total: number }>(
        "/api/contacts",
        { clientId: id, phones }
      ),
    onSuccess: (res) => {
      toast.success(
        `${res.uploaded} new contact${res.uploaded === 1 ? "" : "s"} added (${res.duplicates} duplicate${res.duplicates === 1 ? "" : "s"} skipped)`
      );
      qc.invalidateQueries({ queryKey: ["client-contacts", id] });
      setUploadOpen(false);
      setPhoneText("");
    },
    onError: (e) =>
      toast.error(e instanceof ApiError ? e.message : "Upload failed"),
  });

  // Toggle the webhookConnected flag on the client (PATCH /api/clients/[id]/connect-webhook).
  const toggleWebhookMutation = useMutation({
    mutationFn: () => apiPatch<Client>(`/api/clients/${id}/connect-webhook`, {}),
    onSuccess: (updated) => {
      qc.invalidateQueries({ queryKey: ["client", id] });
      qc.invalidateQueries({ queryKey: ["clients"] });
      setSelectedClient(updated);
      toast.success(
        updated.webhookConnected
          ? "Webhook marked as connected. Automation is now live."
          : "Webhook marked as disconnected."
      );
    },
    onError: (e) =>
      toast.error(e instanceof ApiError ? e.message : "Toggle failed"),
  });

  // Fire a sample Jobber/Housecall Pro/GHL "Job Completed" payload at our webhook.
  const testWebhookMutation = useMutation({
    mutationFn: () =>
      apiPost<{ sent: boolean; status: number; response: unknown; samplePhone: string }>(
        `/api/clients/${id}/test-webhook`
      ),
    onSuccess: (res) => {
      toast.success("Test webhook fired - SMS queued", {
        description: `Sample customer phone: ${res.samplePhone}`,
      });
      qc.invalidateQueries({ queryKey: ["client-contacts", id] });
      qc.invalidateQueries({ queryKey: ["client-campaigns", id] });
    },
    onError: (e) =>
      toast.error(e instanceof ApiError ? e.message : "Test webhook failed"),
  });

  // Send a sample BCC invoice email through the inbound parser.
  const sendBccMutation = useMutation({
    mutationFn: () =>
      apiPost<{ ok: boolean; clientId: string; phone: string; sent: boolean }>(
        "/api/email/inbound",
        {
          to: client?.bccEmail,
          from: "test@agency.com",
          subject: "Invoice",
          text: "Customer phone: +15551234567",
        }
      ),
    onSuccess: (res) => {
      toast.success("Test BCC email processed", {
        description: `Parsed phone ${res.phone} - SMS queued.`,
      });
      qc.invalidateQueries({ queryKey: ["client-contacts", id] });
      qc.invalidateQueries({ queryKey: ["client-campaigns", id] });
    },
    onError: (e) =>
      toast.error(e instanceof ApiError ? e.message : "BCC test failed"),
  });

  // Run the Google review sync on demand for this single client.
  const syncGoogleMutation = useMutation({
    mutationFn: () =>
      apiPost<{
        scope: string;
        clientId: string;
        processed: number;
        autoPosted: number;
        drafted: number;
      }>(`/api/cron/google-reviews?clientId=${id}`),
    onSuccess: (res) => {
      toast.success(
        `Google sync complete: ${res.processed} reviews fetched, ${res.autoPosted} auto-posted, ${res.drafted} drafted`
      );
      qc.invalidateQueries({ queryKey: ["client-reviews", id] });
      qc.invalidateQueries({ queryKey: ["client-stats", id] });
      qc.invalidateQueries({ queryKey: ["client-activity", id] });
    },
    onError: (e) =>
      toast.error(e instanceof ApiError ? e.message : "Google sync failed"),
  });

  // Disconnect this client's Google Business Profile (clears the stored
  // encrypted refresh token).
  const disconnectGoogleMutation = useMutation({
    mutationFn: () =>
      apiDelete<{ ok: boolean; googleConnected: false }>(
        `/api/clients/${id}/google-connect`
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["client", id] });
      qc.invalidateQueries({ queryKey: ["clients"] });
      qc.invalidateQueries({ queryKey: ["client-stats", id] });
      toast.success("Google Business Profile disconnected");
    },
    onError: (e) =>
      toast.error(e instanceof ApiError ? e.message : "Disconnect failed"),
  });

  // Connect Google Business for this client. Tries the real OAuth flow
  // first (redirect to Google consent); if Google isn't configured, falls
  // back to the demo connect endpoint.
  async function handleConnectGoogle() {
    if (!id) return;
    setConnectingGoogle(true);
    try {
      const data = await apiGet<{ authUrl: string }>(
        `/api/auth/google/connect?clientId=${id}`
      );
      if (data.authUrl) {
        // Navigate to Google's consent screen. The browser leaves the SPA.
        window.location.href = data.authUrl;
        return;
      }
    } catch {
      // Google OAuth not configured - fall through to demo connect below.
    }
    try {
      await apiPost<{ ok: boolean; googleConnected: true; demo: true }>(
        `/api/clients/${id}/google-connect`
      );
      qc.invalidateQueries({ queryKey: ["client", id] });
      qc.invalidateQueries({ queryKey: ["clients"] });
      qc.invalidateQueries({ queryKey: ["client-stats", id] });
      toast.success("Google connected (demo mode)");
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Google connect failed");
    } finally {
      setConnectingGoogle(false);
    }
  }

  function copyToClipboard(text: string, kind: "webhook" | "bcc") {
    if (!text) return;
    navigator.clipboard?.writeText(text);
    setCopied(kind);
    setTimeout(() => setCopied(null), 1500);
    toast.success(kind === "webhook" ? "Webhook URL copied" : "BCC email copied");
  }

  if (!selectedClient || !id) {
    return (
      <EmptyState
        icon={Building2}
        title="No client selected"
        description="Pick a client from the list to see their full dashboard."
        action={
          <Button onClick={() => setAgencyView("agency-clients")}>
            <ArrowLeft className="h-4 w-4" />
            Back to Clients
          </Button>
        }
      />
    );
  }

  const contactCounts = (contacts ?? []).reduce(
    (acc, c) => {
      acc.total++;
      if (c.status === "ACTIVE") acc.active++;
      if (c.status === "OPTED_OUT") acc.optedOut++;
      return acc;
    },
    { total: 0, active: 0, optedOut: 0 }
  );

  return (
    <div className="space-y-6">
      <Button
        variant="ghost"
        size="sm"
        className="-ml-2"
        onClick={() => setAgencyView("agency-clients")}
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Clients
      </Button>

      <PageHeader
        title={client?.businessName ?? selectedClient.businessName}
        description={`${client?.industry ?? selectedClient.industry} - ${client?.contactName ?? ""}`}
        action={
          <div className="flex items-center gap-2">
            {client && <StatusPill status={client.status} />}
            <Button onClick={() => setAgencyView("agency-campaigns")}>
              <Send className="h-4 w-4" />
              Send SMS Campaign
            </Button>
          </div>
        }
      />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="campaigns">Campaigns</TabsTrigger>
          <TabsTrigger value="reviews">Reviews</TabsTrigger>
          <TabsTrigger value="contacts">Contacts</TabsTrigger>
          <TabsTrigger value="integrations">Integrations</TabsTrigger>
        </TabsList>

        {/* Overview tab */}
        <TabsContent value="overview" className="space-y-6 pt-4">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
            {statsLoading ? (
              Array.from({ length: 7 }).map((_, i) => (
                <Skeleton key={i} className="h-32 rounded-xl" />
              ))
            ) : (
              <>
                <StatCard
                  icon={Star}
                  label="Reviews This Month"
                  value={formatNumber(stats?.reviewsThisMonth ?? 0)}
                  accent="amber"
                />
                <StatCard
                  icon={Star}
                  label="Avg Rating"
                  value={(stats?.avgRating ?? 0).toFixed(1)}
                  sub="All-time average"
                  accent="emerald"
                />
                <StatCard
                  icon={MessageSquare}
                  label="Total Reviews"
                  value={formatNumber(stats?.totalReviews ?? 0)}
                  accent="default"
                />
                <StatCard
                  icon={Mail}
                  label="Pending Replies"
                  value={formatNumber(stats?.pendingReplies ?? 0)}
                  accent="rose"
                />
                <StatCard
                  icon={Send}
                  label="SMS Sent This Month"
                  value={formatNumber(stats?.sentThisMonth ?? 0)}
                  accent="default"
                />
                <StatCard
                  icon={Percent}
                  label="Review Conversion"
                  value={`${stats?.reviewConversion ?? 0}%`}
                  accent="emerald"
                />
                <StatCard
                  icon={Ban}
                  label="Opt-out Rate"
                  value={`${stats?.optOutRate ?? 0}%`}
                  accent="rose"
                />
                <StatCard
                  icon={TrendingUp}
                  label="MRR"
                  value={formatCurrency(client?.monthlyFee ?? 0)}
                  sub={`${client?.plan} plan`}
                  accent="emerald"
                />
              </>
            )}
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Review Volume - Last 8 Weeks</CardTitle>
              </CardHeader>
              <CardContent className="pt-2">
                {statsLoading ? (
                  <Skeleton className="h-56 w-full rounded-lg" />
                ) : (
                  <ResponsiveContainer width="100%" height={240}>
                    <AreaChart
                      data={stats?.reviewsTrend ?? []}
                      margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient id="trendGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.45} />
                          <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-muted" vertical={false} />
                      <XAxis
                        dataKey="date"
                        tickLine={false}
                        axisLine={false}
                        className="text-xs text-muted-foreground"
                        tickFormatter={(d) =>
                          new Date(d).toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                          })
                        }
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
                        labelFormatter={(d) => formatDate(d as string)}
                      />
                      <Area
                        type="monotone"
                        dataKey="count"
                        name="Reviews"
                        stroke="var(--primary)"
                        strokeWidth={2.5}
                        fill="url(#trendGrad)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Rating Breakdown</CardTitle>
              </CardHeader>
              <CardContent className="pt-2">
                {statsLoading ? (
                  <div className="space-y-2">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Skeleton key={i} className="h-6 w-full rounded-lg" />
                    ))}
                  </div>
                ) : (
                  <RatingBars breakdown={stats?.ratingBreakdown ?? []} />
                )}
              </CardContent>
            </Card>
          </div>

          {/* Contact info row */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Account Details</CardTitle>
            </CardHeader>
            <CardContent className="pt-2">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <DetailField
                  icon={Building2}
                  label="Industry"
                  value={client?.industry ?? "-"}
                />
                <DetailField
                  icon={Phone}
                  label="Twilio Number"
                  value={client?.twilioNumber ? formatPhone(client.twilioNumber) : "-"}
                />
                <DetailField
                  icon={UsersIcon}
                  label="Contact"
                  value={client?.contactName ?? "-"}
                />
                <a
                  href={client?.googleProfileUrl ?? "#"}
                  target="_blank"
                  rel="noreferrer"
                  className="group flex items-start gap-3 rounded-lg border border-border p-3 transition hover:border-primary/40"
                >
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <ExternalLink className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs text-muted-foreground">Google Profile</p>
                    <p className="truncate text-sm font-medium group-hover:text-primary">
                      {client?.googleProfileUrl ? "Open review page" : "-"}
                    </p>
                  </div>
                </a>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Campaigns tab */}
        <TabsContent value="campaigns" className="space-y-4 pt-4">
          {campsLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-20 w-full rounded-xl" />
              ))}
            </div>
          ) : !campaigns || campaigns.length === 0 ? (
            <EmptyState
              icon={Send}
              title="No campaigns yet"
              description="Launch a drip campaign to start sending review requests to this client's contacts."
              action={
                <Button onClick={() => setAgencyView("agency-campaigns")}>
                  <Send className="h-4 w-4" />
                  New Campaign
                </Button>
              }
            />
          ) : (
            <div className="space-y-3">
              {campaigns.map((c) => {
                const pct =
                  c.totalContacts > 0
                    ? Math.round((c.sentCount / c.totalContacts) * 100)
                    : 0;
                return (
                  <Card key={c.id} className="p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold">{c.name}</p>
                          <StatusPill status={c.status} />
                        </div>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {c.twilioNumber ? formatPhone(c.twilioNumber) : "-"} -{" "}
                          {c.launchedAt
                            ? `launched ${relativeTime(c.launchedAt)}`
                            : `created ${relativeTime(c.createdAt)}`}
                        </p>
                      </div>
                      <div className="text-right text-sm">
                        <p className="font-semibold tabular-nums">
                          {formatNumber(c.sentCount)} / {formatNumber(c.totalContacts)}
                        </p>
                        <p className="text-xs text-muted-foreground">{pct}% sent</p>
                      </div>
                    </div>
                    <div className="mt-3">
                      <ProgressBar value={c.sentCount} max={c.totalContacts} />
                    </div>
                    <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                      <div className="rounded-lg bg-muted/50 p-2">
                        <p className="font-semibold tabular-nums">{c.sentCount}</p>
                        <p className="text-muted-foreground">Sent</p>
                      </div>
                      <div className="rounded-lg bg-emerald-500/10 p-2">
                        <p className="font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                          {c.reviewCount}
                        </p>
                        <p className="text-muted-foreground">Reviews</p>
                      </div>
                      <div className="rounded-lg bg-rose-500/10 p-2">
                        <p className="font-semibold tabular-nums text-rose-700 dark:text-rose-400">
                          {c.optOutCount}
                        </p>
                        <p className="text-muted-foreground">Opt-outs</p>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* Reviews tab */}
        <TabsContent value="reviews" className="space-y-3 pt-4">
          {reviewsLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-32 w-full rounded-xl" />
              ))}
            </div>
          ) : !reviews || reviews.length === 0 ? (
            <EmptyState
              icon={Star}
              title="No reviews yet"
              description="Reviews collected from Google and the Smart Router will appear here."
            />
          ) : (
            reviews.map((r) => (
              <Card key={r.id} className="p-4">
                <div className="flex items-start gap-3">
                  <InitialsAvatar
                    initials={r.authorInitials || r.authorName.slice(0, 2)}
                    name={r.authorName}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold">{r.authorName}</p>
                        <p className="text-xs text-muted-foreground">
                          {relativeTime(r.reviewDate)} - {r.source === "GOOGLE" ? "Google" : "Smart Router"}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <StarRating rating={r.rating} size="sm" />
                        <SentimentBadge sentiment={r.sentiment} />
                      </div>
                    </div>
                    <p className="mt-2 text-sm text-foreground/90">{r.text}</p>
                    {r.aiReply && (
                      <div className="mt-3 rounded-lg border border-primary/20 bg-primary/5 p-3">
                        <p className="text-xs font-medium text-primary">
                          AI Reply - {r.replyStatus === "POSTED" ? "Posted" : "Draft"}
                        </p>
                        <p className="mt-1 text-sm text-foreground/80 line-clamp-3">
                          {r.aiReply}
                        </p>
                      </div>
                    )}
                    <div className="mt-2 flex items-center gap-2">
                      <StatusPill status={r.replyStatus} />
                      <Badge variant="outline" className="text-xs">
                        {r.source === "GOOGLE" ? "Google" : "Smart Router"}
                      </Badge>
                    </div>
                  </div>
                </div>
              </Card>
            ))
          )}
        </TabsContent>

        {/* Contacts tab */}
        <TabsContent value="contacts" className="space-y-4 pt-4">
          <div className="grid grid-cols-3 gap-3">
            <StatCard
              icon={UsersIcon}
              label="Total Contacts"
              value={contactsLoading ? "..." : formatNumber(contactCounts.total)}
              accent="default"
            />
            <StatCard
              icon={UsersIcon}
              label="Active"
              value={contactsLoading ? "..." : formatNumber(contactCounts.active)}
              accent="emerald"
            />
            <StatCard
              icon={Ban}
              label="Opted Out"
              value={contactsLoading ? "..." : formatNumber(contactCounts.optedOut)}
              accent="rose"
            />
          </div>

          <div className="flex justify-end">
            <Button onClick={() => setUploadOpen(true)}>
              <Upload className="h-4 w-4" />
              Upload Contacts
            </Button>
          </div>

          {contactsLoading ? (
            <Skeleton className="h-72 w-full rounded-xl" />
          ) : !contacts || contacts.length === 0 ? (
            <EmptyState
              icon={UsersIcon}
              title="No contacts uploaded"
              description="Upload a list of phone numbers to start sending review requests."
              action={
                <Button onClick={() => setUploadOpen(true)}>
                  <Upload className="h-4 w-4" />
                  Upload Contacts
                </Button>
              }
            />
          ) : (
            <Card className="p-0">
              <div className="scroll-thin max-h-[520px] overflow-y-auto">
                <Table>
                  <TableHeader className="sticky top-0 bg-card">
                    <TableRow>
                      <TableHead className="pl-4">Name</TableHead>
                      <TableHead>Phone</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="pr-4">Sentiment</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {contacts.map((c) => (
                      <TableRow key={c.id}>
                        <TableCell className="pl-4">
                          <span className="font-medium">
                            {c.firstName
                              ? `${c.firstName}${c.lastName ? " " + c.lastName : ""}`
                              : "Unknown"}
                          </span>
                        </TableCell>
                        <TableCell className="tabular-nums">
                          {formatPhone(c.phone)}
                        </TableCell>
                        <TableCell>
                          <StatusPill status={c.status} />
                        </TableCell>
                        <TableCell className="pr-4">
                          <SentimentBadge sentiment={c.sentiment} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </Card>
          )}
        </TabsContent>

        {/* Integrations tab */}
        <TabsContent value="integrations" className="space-y-6 pt-4">
          {!client ? (
            <Skeleton className="h-72 w-full rounded-xl" />
          ) : (
            <>
              {/* Webhook configuration */}
              <Card>
                <CardHeader className="pb-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <Webhook className="h-5 w-5" />
                      </div>
                      <div>
                        <CardTitle className="text-base">Inbound Webhook</CardTitle>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          Real-time automation. Fires when a job is completed in the CRM.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <CrmBadge crmType={client.crmType} />
                      <span
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium",
                          client.webhookConnected
                            ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400"
                            : "bg-amber-500/12 text-amber-700 dark:text-amber-400"
                        )}
                      >
                        <span
                          className={cn(
                            "h-1.5 w-1.5 rounded-full",
                            client.webhookConnected ? "bg-emerald-500" : "bg-amber-500"
                          )}
                        />
                        {client.webhookConnected ? "Connected" : "Not Connected"}
                      </span>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid gap-2">
                    <Label htmlFor="webhookUrl">Webhook URL</Label>
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <Input
                        id="webhookUrl"
                        readOnly
                        value={
                          origin
                            ? `${origin}/api/webhooks/${client.id}`
                            : `/api/webhooks/${client.id}`
                        }
                        className="font-mono text-xs sm:text-sm"
                      />
                      <Button
                        variant="outline"
                        className="shrink-0"
                        onClick={() =>
                          copyToClipboard(
                            origin
                              ? `${origin}/api/webhooks/${client.id}`
                              : `/api/webhooks/${client.id}`,
                            "webhook"
                          )
                        }
                      >
                        {copied === "webhook" ? (
                          <Check className="h-4 w-4 text-emerald-500" />
                        ) : (
                          <Copy className="h-4 w-4" />
                        )}
                        Copy
                      </Button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-muted/40 p-3">
                    <div className="flex items-center gap-2">
                      <Switch
                        checked={client.webhookConnected}
                        onCheckedChange={() => toggleWebhookMutation.mutate()}
                        disabled={toggleWebhookMutation.isPending}
                      />
                      <span className="text-sm font-medium">
                        {client.webhookConnected ? "Connected" : "Disconnected"}
                      </span>
                    </div>
                    <Separator orientation="vertical" className="hidden h-6 sm:block" />
                    <Button
                      variant={client.webhookConnected ? "outline" : "default"}
                      size="sm"
                      onClick={() => toggleWebhookMutation.mutate()}
                      disabled={toggleWebhookMutation.isPending}
                    >
                      {toggleWebhookMutation.isPending ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : client.webhookConnected ? (
                        <Plug2 className="h-4 w-4" />
                      ) : (
                        <Plug className="h-4 w-4" />
                      )}
                      {client.webhookConnected ? "Mark as Disconnected" : "Mark as Connected"}
                    </Button>
                    <Separator orientation="vertical" className="hidden h-6 sm:block" />
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => testWebhookMutation.mutate()}
                      disabled={testWebhookMutation.isPending}
                    >
                      {testWebhookMutation.isPending ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Send className="h-4 w-4" />
                      )}
                      Test Webhook
                    </Button>
                  </div>

                  <div className="rounded-lg border border-dashed border-border bg-muted/30 p-3 text-sm text-muted-foreground">
                    Paste this URL into your client&apos;s{" "}
                    <span className="font-medium text-foreground">
                      {CRM_LABEL[client.crmType]}
                    </span>{" "}
                    webhook settings under &quot;Job Completed&quot; events. When a job
                    finishes, we automatically text the customer asking for a review.
                  </div>
                </CardContent>
              </Card>

              {/* BCC email backup */}
              <Card>
                <CardHeader className="pb-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <Mail className="h-5 w-5" />
                    </div>
                    <div>
                      <CardTitle className="text-base">BCC Email Backup</CardTitle>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        Fallback path for CRMs that cannot send webhooks.
                      </p>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid gap-2">
                    <Label htmlFor="bccEmail">BCC Email Address</Label>
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <Input
                        id="bccEmail"
                        readOnly
                        value={client.bccEmail ?? ""}
                        className="font-mono text-xs sm:text-sm"
                      />
                      <Button
                        variant="outline"
                        className="shrink-0"
                        onClick={() => copyToClipboard(client.bccEmail ?? "", "bcc")}
                        disabled={!client.bccEmail}
                      >
                        {copied === "bcc" ? (
                          <Check className="h-4 w-4 text-emerald-500" />
                        ) : (
                          <Copy className="h-4 w-4" />
                        )}
                        Copy
                      </Button>
                    </div>
                  </div>

                  <div className="rounded-lg border border-dashed border-border bg-muted/30 p-3 text-sm text-muted-foreground">
                    If your client&apos;s CRM can&apos;t send webhooks, they can BCC this
                    address on their final invoice email. We parse the customer&apos;s phone
                    number and text them automatically.
                  </div>

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => sendBccMutation.mutate()}
                    disabled={sendBccMutation.isPending || !client.bccEmail}
                  >
                    {sendBccMutation.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    Send Test BCC
                  </Button>
                </CardContent>
              </Card>

              {/* Google Business Profile (multi-tenant: each client connects their own) */}
              <Card>
                <CardHeader className="pb-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <Chrome className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <CardTitle className="text-base">Google Business Profile</CardTitle>
                          {client.googleConnected ? (
                            <Badge className="gap-1 border-emerald-500/25 bg-emerald-500/12 text-emerald-700 dark:text-emerald-400">
                              <Check className="h-3 w-3" />
                              Connected
                            </Badge>
                          ) : (
                            <Badge className="gap-1 border-amber-500/25 bg-amber-500/12 text-amber-700 dark:text-amber-400">
                              Not Connected
                            </Badge>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {client.googleConnected
                            ? `Connected ${relativeTime(client.googleConnectedAt)} - each client uses their own Google account.`
                            : "Connect this client's own Google account to enable review sync."}
                        </p>
                      </div>
                    </div>
                    <Button
                      onClick={() => syncGoogleMutation.mutate()}
                      disabled={syncGoogleMutation.isPending || !client.googleConnected}
                      variant="outline"
                      size="sm"
                    >
                      {syncGoogleMutation.isPending ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <RefreshCw className="h-4 w-4" />
                      )}
                      Sync Google Reviews Now
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  {client.googleConnected ? (
                    <div className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/8 p-3 text-sm text-emerald-800 dark:text-emerald-300">
                      <Check className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>
                        Live review sync is active. New Google reviews are fetched daily,
                        AI replies are auto-posted for 4-5 star reviews, and drafts are
                        created for 1-3 star reviews.
                      </span>
                    </div>
                  ) : null}

                  <div className="flex flex-wrap items-center gap-3">
                    {!client.googleConnected ? (
                      <Button
                        onClick={handleConnectGoogle}
                        disabled={connectingGoogle}
                      >
                        {connectingGoogle ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Chrome className="h-4 w-4" />
                        )}
                        {connectingGoogle ? "Connecting..." : "Connect Google Business"}
                      </Button>
                    ) : (
                      <Button
                        variant="ghost"
                        onClick={() => disconnectGoogleMutation.mutate()}
                        disabled={disconnectGoogleMutation.isPending}
                        className="text-rose-600 hover:bg-rose-500/10 hover:text-rose-700 dark:text-rose-400"
                      >
                        {disconnectGoogleMutation.isPending ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Ban className="h-4 w-4" />
                        )}
                        Disconnect
                      </Button>
                    )}
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="rounded-lg border border-border p-3">
                      <p className="text-xs text-muted-foreground">Business Profile ID</p>
                      <p className="mt-1 truncate font-mono text-sm font-medium">
                        {client.googleBusinessId ?? "Location ID: not set"}
                      </p>
                    </div>
                    <a
                      href={client.googleProfileUrl ?? "#"}
                      target="_blank"
                      rel="noreferrer"
                      className="group flex items-center justify-between gap-2 rounded-lg border border-border p-3 transition hover:border-primary/40"
                    >
                      <div className="min-w-0">
                        <p className="text-xs text-muted-foreground">Google Profile URL</p>
                        <p className="mt-1 truncate text-sm font-medium group-hover:text-primary">
                          {client.googleProfileUrl || "Not set"}
                        </p>
                      </div>
                      <ExternalLink className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-primary" />
                    </a>
                  </div>

                  <details className="group">
                    <summary className="flex w-full cursor-pointer list-none items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-left text-xs font-medium text-muted-foreground transition hover:bg-accent hover:text-foreground [&::-webkit-details-marker]:hidden">
                      <span className="inline-flex items-center gap-2">
                        <Info className="h-3.5 w-3.5" />
                        How it works
                      </span>
                      <ChevronDown className="h-4 w-4 transition-transform duration-200 group-open:rotate-180" />
                    </summary>
                    <ol className="mt-2 space-y-1.5 rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
                      <li>1. Click Connect Google Business.</li>
                      <li>2. You&apos;ll be redirected to Google to sign in with the business owner&apos;s Google account.</li>
                      <li>3. Approve access to their Business Profile.</li>
                      <li>4. We store their refresh token securely (encrypted).</li>
                      <li>5. Our daily cron uses their token to fetch new reviews and auto-post replies. Each client connects their own account - we never use a shared Google account.</li>
                    </ol>
                  </details>
                </CardContent>
              </Card>

              {/* Integrations summary strip */}
              <div className="grid gap-3 sm:grid-cols-3">
                <IntegrationStat
                  icon={Cable}
                  label="CRM Type"
                  value={CRM_LABEL[client.crmType]}
                />
                <IntegrationStat
                  icon={Webhook}
                  label="Webhook"
                  value={client.webhookConnected ? "Connected" : "Not Connected"}
                  tone={client.webhookConnected ? "emerald" : "amber"}
                />
                <IntegrationStat
                  icon={Mail}
                  label="BCC Email"
                  value={client.bccEmail ? "Active" : "Not configured"}
                  tone={client.bccEmail ? "emerald" : "muted"}
                />
              </div>
            </>
          )}
        </TabsContent>
      </Tabs>

      {/* Upload dialog */}
      <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Upload Contacts - {client?.businessName}</DialogTitle>
            <DialogDescription>
              Paste phone numbers separated by commas or new lines. Format:
              <code className="ml-1 rounded bg-muted px-1.5 py-0.5 text-xs">
                +1 (415) 555-0142
              </code>{" "}
              or just <code className="rounded bg-muted px-1.5 py-0.5 text-xs">4155550142</code>.
              Duplicates are skipped automatically.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="phones">Phone numbers</Label>
            <Textarea
              id="phones"
              value={phoneText}
              onChange={(e) => setPhoneText(e.target.value)}
              placeholder={"+1 (415) 555-0142\n+1 (415) 555-0199\nSarah, +1 (628) 555-0102"}
              className="min-h-[160px] font-mono text-sm"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setUploadOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => uploadMutation.mutate(phoneText)}
              disabled={uploadMutation.isPending || !phoneText.trim()}
            >
              {uploadMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              Upload
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function DetailField({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Building2;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start gap-3 rounded-lg border border-border p-3">
      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="truncate text-sm font-medium">{value}</p>
      </div>
    </div>
  );
}

// CRM display label + colored badge shared by the Integrations tab.
const CRM_LABEL: Record<CrmType, string> = {
  JOBBER: "Jobber",
  HOUSECALL_PRO: "Housecall Pro",
  GHL: "GoHighLevel",
  OTHER: "your CRM",
};

const CRM_BADGE_CLS: Record<CrmType, string> = {
  JOBBER:
    "bg-teal-500/12 text-teal-700 dark:text-teal-400 border-teal-500/25",
  HOUSECALL_PRO:
    "bg-violet-500/12 text-violet-700 dark:text-violet-400 border-violet-500/25",
  GHL: "bg-amber-500/12 text-amber-700 dark:text-amber-400 border-amber-500/25",
  OTHER: "bg-muted text-muted-foreground border-border",
};

// Resolve window.location.origin on the client only. Returns "" during SSR
// and the first client render so there is no hydration mismatch, then the
// real origin on subsequent renders. Origin never changes for a session so
// the subscribe function is a no-op.
function useClientOrigin(): string {
  return useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => ""
  );
}

function CrmBadge({ crmType }: { crmType: CrmType }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium",
        CRM_BADGE_CLS[crmType]
      )}
    >
      {CRM_LABEL[crmType]}
    </span>
  );
}

function IntegrationStat({
  icon: Icon,
  label,
  value,
  tone = "muted",
}: {
  icon: typeof Building2;
  label: string;
  value: string;
  tone?: "emerald" | "amber" | "muted";
}) {
  const toneCls =
    tone === "emerald"
      ? "text-emerald-700 dark:text-emerald-400"
      : tone === "amber"
        ? "text-amber-700 dark:text-amber-400"
        : "text-foreground";
  return (
    <Card className="p-4">
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className={cn("truncate text-sm font-semibold", toneCls)}>{value}</p>
        </div>
      </div>
    </Card>
  );
}
