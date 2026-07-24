"use client";
// Agency campaigns: the SMS blaster + live drip monitor.
// Left: campaign list filtered by client selector. Right: live progress
// panel that polls /progress every 2.5s while a SENDING campaign is selected.
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Plus,
  Send,
  Rocket,
  Loader2,
  MessageSquare,
  Star,
  Ban,
  Phone,
  Activity as ActivityIcon,
  CheckCircle2,
  Zap,
} from "lucide-react";
import { apiGet, apiPost, ApiError } from "@/lib/api-client";
import type { Client, Campaign, CampaignSend } from "@/lib/types";
import {
  PageHeader,
  StatusPill,
  EmptyState,
  ProgressBar,
  InitialsAvatar,
} from "@/components/shared";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  formatNumber,
  formatPhone,
  relativeTime,
} from "@/lib/format";

interface ProgressResponse {
  campaign: Campaign;
  drip: { newReviews: number; newOptOuts: number; completed: boolean } | null;
  recentSends: CampaignSend[];
}

export function AgencyCampaigns() {
  const qc = useQueryClient();
  // selectedClientId is "" until the user explicitly picks one. The actual
  // client we operate on is the user's pick, falling back to the first client
  // in the portfolio once clients load.
  const [userClientId, setUserClientId] = useState<string>("");
  // userCampaignId is null until the user clicks a campaign. We fall back to
  // the first SENDING campaign in the active client's list.
  const [userCampaignId, setUserCampaignId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [launchOpen, setLaunchOpen] = useState(false);

  // Create campaign form (clientId/twilioNumber default lazily from clients[0])
  const [createForm, setCreateForm] = useState({
    clientId: "",
    name: "",
    message: "Hi {first}! Thanks for visiting us. Would you mind sharing your experience? {link}",
    twilioNumber: "",
    dailyLimit: 25,
  });
  // Launch drip form
  const [launchForm, setLaunchForm] = useState({
    clientId: "",
    twilioNumber: "",
    phones: "",
  });

  // Load all clients
  const { data: clients, isLoading: clientsLoading } = useQuery<Client[]>({
    queryKey: ["clients"],
    queryFn: () => apiGet<Client[]>("/api/clients"),
  });

  const firstClientId = clients?.[0]?.id ?? "";
  // Derived: the client we are currently working with.
  const selectedClientId = userClientId || firstClientId;
  const selectedClient = clients?.find((c) => c.id === selectedClientId);

  // Derived defaults for the form (so they prefilled once clients load).
  const createClientId = createForm.clientId || firstClientId;
  const createTwilioNumber =
    createForm.twilioNumber ||
    clients?.find((c) => c.id === createClientId)?.twilioNumber ||
    "";
  const launchClientId = launchForm.clientId || firstClientId;
  const launchTwilioNumber =
    launchForm.twilioNumber ||
    clients?.find((c) => c.id === launchClientId)?.twilioNumber ||
    "";

  // Load campaigns for selected client
  const { data: campaigns, isLoading: campsLoading } = useQuery<Campaign[]>({
    queryKey: ["client-campaigns", selectedClientId],
    queryFn: () =>
      apiGet<Campaign[]>(`/api/campaigns?clientId=${selectedClientId}`),
    enabled: !!selectedClientId,
    refetchInterval: 5000,
  });

  // Derived: auto-pick the first SENDING campaign if the user has not picked one.
  const selectedCampaignId =
    userCampaignId ??
    campaigns?.find((c) => c.status === "SENDING")?.id ??
    campaigns?.[0]?.id ??
    null;

  // Live progress poll
  const { data: progress, isLoading: progressLoading } = useQuery<ProgressResponse>({
    queryKey: ["campaign-progress", selectedCampaignId],
    queryFn: () =>
      apiGet<ProgressResponse>(`/api/campaigns/${selectedCampaignId}/progress`),
    enabled: !!selectedCampaignId,
    refetchInterval: (query) => {
      const status = query.state.data?.campaign?.status;
      return status === "SENDING" ? 2500 : false;
    },
  });

  // Create campaign
  const createMutation = useMutation({
    mutationFn: (body: typeof createForm) =>
      apiPost<Campaign>("/api/campaigns", body),
    onSuccess: (c) => {
      toast.success("Campaign created as draft");
      qc.invalidateQueries({ queryKey: ["client-campaigns", selectedClientId] });
      setCreateOpen(false);
      setCreateForm((f) => ({
        ...f,
        name: "",
        message:
          "Hi {first}! Thanks for visiting us. Would you mind sharing your experience? {link}",
      }));
      setUserCampaignId(c.id);
    },
    onError: (e) =>
      toast.error(e instanceof ApiError ? e.message : "Failed to create campaign"),
  });

  // Launch drip (either launch an existing draft, or create+launch)
  const launchMutation = useMutation({
    mutationFn: async () => {
      // Find an existing DRAFT campaign for the selected client first
      const draft = campaigns?.find(
        (c) =>
          c.clientId === launchClientId &&
          c.status === "DRAFT"
      );
      if (draft) {
        return apiPost<Campaign>(`/api/campaigns/${draft.id}/launch`, {
          phones: launchForm.phones || undefined,
        });
      }
      // Otherwise create a fresh campaign then launch
      const created = await apiPost<Campaign>("/api/campaigns", {
        clientId: launchClientId,
        name: `Drip ${new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" })}`,
        message: "Hi {first}! Thanks for visiting us. Would you mind sharing your experience? {link}",
        twilioNumber: launchTwilioNumber,
        dailyLimit: 25,
      });
      return apiPost<Campaign>(`/api/campaigns/${created.id}/launch`, {
        phones: launchForm.phones || undefined,
      });
    },
    onSuccess: (c) => {
      toast.success("Drip campaign launched - sending at 25/day (demo accelerated)");
      qc.invalidateQueries({ queryKey: ["client-campaigns", selectedClientId] });
      qc.invalidateQueries({ queryKey: ["agency-stats"] });
      setUserClientId(c.clientId);
      setUserCampaignId(c.id);
      setLaunchOpen(false);
      setLaunchForm((f) => ({ ...f, phones: "" }));
    },
    onError: (e) =>
      toast.error(e instanceof ApiError ? e.message : "Launch failed"),
  });

  function onClientChange(v: string) {
    setUserClientId(v);
    setUserCampaignId(null);
    const c = clients?.find((x) => x.id === v);
    setCreateForm((f) => ({ ...f, clientId: v, twilioNumber: c?.twilioNumber ?? "" }));
    setLaunchForm((f) => ({ ...f, clientId: v, twilioNumber: c?.twilioNumber ?? "" }));
  }

  const liveCampaign = progress?.campaign;
  const isLive = liveCampaign?.status === "SENDING";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Campaigns"
        description="Blast review-request SMS to your clients' contacts and watch the drip send live."
        action={
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setLaunchOpen(true)}>
              <Rocket className="h-4 w-4" />
              Launch Drip
            </Button>
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              New Campaign
            </Button>
          </div>
        }
      />

      {/* Client selector */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="grid w-full max-w-xs gap-2">
          <Label className="text-xs text-muted-foreground">Filter by client</Label>
          <Select value={selectedClientId} onValueChange={onClientChange}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Select client" />
            </SelectTrigger>
            <SelectContent>
              {clientsLoading && (
                <SelectItem value="loading" disabled>
                  Loading...
                </SelectItem>
              )}
              {(clients ?? []).map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.businessName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {selectedClient && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Phone className="h-3.5 w-3.5" />
            Sending from:{" "}
            <span className="font-medium text-foreground">
              {formatPhone(selectedClient.twilioNumber)}
            </span>
          </div>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Campaign list (left, 2/3) */}
        <div className="space-y-3 lg:col-span-2">
          <Card className="p-0">
            <CardHeader className="border-b border-border px-4 py-3">
              <CardTitle className="text-base">
                Campaigns - {selectedClient?.businessName ?? "Select a client"}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-3">
              {campsLoading ? (
                <div className="space-y-2">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <Skeleton key={i} className="h-20 w-full rounded-lg" />
                  ))}
                </div>
              ) : !campaigns || campaigns.length === 0 ? (
                <EmptyState
                  icon={Send}
                  title="No campaigns yet"
                  description="Create a campaign or launch a drip to start sending review requests."
                  action={
                    <Button onClick={() => setLaunchOpen(true)}>
                      <Rocket className="h-4 w-4" />
                      Launch Drip Campaign
                    </Button>
                  }
                />
              ) : (
                <ul className="space-y-2">
                  {campaigns.map((c) => {
                    const isActive = c.id === selectedCampaignId;
                    return (
                      <li key={c.id}>
                        <button
                          onClick={() => setUserCampaignId(c.id)}
                          className={`w-full rounded-xl border p-4 text-left transition ${
                            isActive
                              ? "border-primary bg-primary/5 shadow-sm"
                              : "border-border hover:border-primary/40"
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="font-semibold">{c.name}</p>
                                <StatusPill status={c.status} />
                                {c.status === "SENDING" && (
                                  <span className="flex items-center gap-1 text-xs font-medium text-sky-600 dark:text-sky-400">
                                    <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-sky-500" />
                                    Live
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 text-xs text-muted-foreground">
                                {formatPhone(c.twilioNumber)} -{" "}
                                {c.launchedAt
                                  ? `launched ${relativeTime(c.launchedAt)}`
                                  : `draft, ${relativeTime(c.createdAt)}`}
                              </p>
                            </div>
                            <div className="text-right text-xs">
                              <p className="font-semibold tabular-nums">
                                {formatNumber(c.sentCount)} / {formatNumber(c.totalContacts)}
                              </p>
                              <p className="text-muted-foreground">sent</p>
                            </div>
                          </div>
                          <div className="mt-3">
                            <ProgressBar value={c.sentCount} max={c.totalContacts} />
                          </div>
                          <div className="mt-3 flex flex-wrap gap-3 text-xs text-muted-foreground">
                            <span className="flex items-center gap-1">
                              <Send className="h-3 w-3" />
                              {formatNumber(c.sentCount)} sent
                            </span>
                            <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                              <Star className="h-3 w-3" />
                              {formatNumber(c.reviewCount)} reviews
                            </span>
                            <span className="flex items-center gap-1 text-rose-600 dark:text-rose-400">
                              <Ban className="h-3 w-3" />
                              {formatNumber(c.optOutCount)} opt-outs
                            </span>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Live monitor (right, 1/3) */}
        <div>
          <Card className="sticky top-20">
            <CardHeader className="border-b border-border px-4 py-3">
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2 text-base">
                  <ActivityIcon className="h-4 w-4 text-primary" />
                  Live Monitor
                </CardTitle>
                {isLive && (
                  <span className="flex items-center gap-1.5 rounded-full bg-sky-500/15 px-2 py-0.5 text-xs font-medium text-sky-700 dark:text-sky-400">
                    <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-sky-500" />
                    Polling
                  </span>
                )}
              </div>
            </CardHeader>
            <CardContent className="p-4">
              {!selectedCampaignId ? (
                <div className="py-8 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
                    <Zap className="h-6 w-6" />
                  </div>
                  <p className="mt-3 text-sm font-medium">No campaign selected</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Pick a campaign on the left to watch its drip in real time.
                  </p>
                </div>
              ) : progressLoading ? (
                <div className="space-y-3">
                  <Skeleton className="h-8 w-full rounded-lg" />
                  <Skeleton className="h-2 w-full rounded-full" />
                  <Skeleton className="h-32 w-full rounded-lg" />
                </div>
              ) : !liveCampaign ? (
                <p className="text-sm text-muted-foreground">Campaign not found.</p>
              ) : (
                <div className="space-y-4">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-semibold">
                        {liveCampaign.name}
                      </p>
                      <StatusPill status={liveCampaign.status} />
                    </div>
                    {liveCampaign.status === "SENDING" && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        Sending 3 per tick - 25/day throttle (demo accelerated)
                      </p>
                    )}
                    {liveCampaign.status === "COMPLETED" && (
                      <p className="mt-1 text-xs text-emerald-600 dark:text-emerald-400">
                        Campaign complete - all contacts processed.
                      </p>
                    )}
                    {liveCampaign.status === "DRAFT" && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        Draft ready - launch to start sending.
                      </p>
                    )}
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">Progress</span>
                      <span className="font-semibold tabular-nums">
                        {formatNumber(liveCampaign.sentCount)} /{" "}
                        {formatNumber(liveCampaign.totalContacts)}
                      </span>
                    </div>
                    <ProgressBar
                      value={liveCampaign.sentCount}
                      max={liveCampaign.totalContacts}
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg bg-muted/60 p-2">
                      <Send className="mx-auto h-3.5 w-3.5 text-muted-foreground" />
                      <p className="mt-1 text-sm font-bold tabular-nums">
                        {formatNumber(liveCampaign.sentCount)}
                      </p>
                      <p className="text-[10px] text-muted-foreground">Sent</p>
                    </div>
                    <div className="rounded-lg bg-emerald-500/10 p-2">
                      <Star className="mx-auto h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      <p className="mt-1 text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                        {formatNumber(liveCampaign.reviewCount)}
                      </p>
                      <p className="text-[10px] text-muted-foreground">Reviews</p>
                    </div>
                    <div className="rounded-lg bg-rose-500/10 p-2">
                      <Ban className="mx-auto h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
                      <p className="mt-1 text-sm font-bold tabular-nums text-rose-700 dark:text-rose-400">
                        {formatNumber(liveCampaign.optOutCount)}
                      </p>
                      <p className="text-[10px] text-muted-foreground">Opt-outs</p>
                    </div>
                  </div>

                  {/* Drip tick flash */}
                  {progress?.drip && !progress.drip.completed && (
                    <div className="rounded-lg border border-sky-500/30 bg-sky-500/5 p-2.5 text-xs">
                      <p className="font-medium text-sky-700 dark:text-sky-400">
                        Latest tick
                      </p>
                      <p className="mt-0.5 text-muted-foreground">
                        +{progress.drip.newReviews} review
                        {progress.drip.newReviews === 1 ? "" : "s"},{" "}
                        +{progress.drip.newOptOuts} opt-out
                        {progress.drip.newOptOuts === 1 ? "" : "s"}
                      </p>
                    </div>
                  )}

                  {/* Recent sends log */}
                  <div>
                    <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                      <MessageSquare className="h-3 w-3" />
                      Recent Sends
                    </p>
                    {progress?.recentSends && progress.recentSends.length > 0 ? (
                      <ul className="scroll-thin max-h-[260px] space-y-1.5 overflow-y-auto pr-1">
                        {progress.recentSends.map((s) => (
                          <li
                            key={s.id}
                            className="flex items-center justify-between rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <InitialsAvatar
                                initials={s.phone.slice(-2)}
                                size="sm"
                              />
                              <span className="truncate tabular-nums">
                                {formatPhone(s.phone)}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-muted-foreground">
                                {s.sentAt ? relativeTime(s.sentAt) : "queued"}
                              </span>
                              <SendStatusDot status={s.status} />
                            </div>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="rounded-lg border border-dashed border-border p-3 text-center text-xs text-muted-foreground">
                        No sends yet - the drip will start on the next poll.
                      </p>
                    )}
                  </div>

                  {liveCampaign.status === "DRAFT" && (
                    <Button
                      className="w-full"
                      onClick={() => setLaunchOpen(true)}
                    >
                      <Rocket className="h-4 w-4" />
                      Launch This Drip
                    </Button>
                  )}
                  {liveCampaign.status === "COMPLETED" && (
                    <div className="flex items-center justify-center gap-2 rounded-lg bg-emerald-500/10 p-3 text-sm font-medium text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="h-4 w-4" />
                      Campaign complete
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Create campaign dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>New Campaign</DialogTitle>
            <DialogDescription>
              Create a draft campaign. Launch it from the live monitor when ready.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4">
            <div className="grid gap-2">
              <Label>Client</Label>
              <Select
                value={createClientId}
                onValueChange={(v) => {
                  const c = clients?.find((x) => x.id === v);
                  setCreateForm((f) => ({
                    ...f,
                    clientId: v,
                    twilioNumber: c?.twilioNumber ?? "",
                  }));
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select client" />
                </SelectTrigger>
                <SelectContent>
                  {(clients ?? []).map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.businessName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="cname">Campaign Name</Label>
              <Input
                id="cname"
                value={createForm.name}
                onChange={(e) =>
                  setCreateForm({ ...createForm, name: e.target.value })
                }
                placeholder="October Review Push"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="cmsg">Message</Label>
              <Textarea
                id="cmsg"
                value={createForm.message}
                onChange={(e) =>
                  setCreateForm({ ...createForm, message: e.target.value })
                }
                className="min-h-[100px]"
              />
              <p className="text-xs text-muted-foreground">
                Use <code className="rounded bg-muted px-1">{`{first}`}</code> for the
                contact's first name and <code className="rounded bg-muted px-1">{`{link}`}</code>{" "}
                for the smart-router link.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2">
                <Label htmlFor="ctwil">Twilio Number</Label>
                <Input
                  id="ctwil"
                  value={createTwilioNumber}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, twilioNumber: e.target.value })
                  }
                  placeholder="+14155550142"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="climit">Daily Limit</Label>
                <Input
                  id="climit"
                  type="number"
                  value={createForm.dailyLimit}
                  onChange={(e) =>
                    setCreateForm({
                      ...createForm,
                      dailyLimit: Number(e.target.value),
                    })
                  }
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() =>
                createMutation.mutate({
                  ...createForm,
                  clientId: createClientId,
                  twilioNumber: createTwilioNumber,
                })
              }
              disabled={
                createMutation.isPending ||
                !createForm.name ||
                !createClientId ||
                !createTwilioNumber
              }
            >
              {createMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              Create Draft
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Launch drip dialog */}
      <Dialog open={launchOpen} onOpenChange={setLaunchOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Launch Drip Campaign</DialogTitle>
            <DialogDescription>
              Sends a review-request SMS to every active contact for the
              selected client. The drip throttles to 25/day (demo-accelerated
              to 3 per poll).
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4">
            <div className="grid gap-2">
              <Label>Client</Label>
              <Select
                value={launchClientId}
                onValueChange={(v) => {
                  const c = clients?.find((x) => x.id === v);
                  setLaunchForm((f) => ({
                    ...f,
                    clientId: v,
                    twilioNumber: c?.twilioNumber ?? "",
                  }));
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select client" />
                </SelectTrigger>
                <SelectContent>
                  {(clients ?? []).map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.businessName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="ltwil">Send From (Twilio Number)</Label>
              <Input
                id="ltwil"
                value={launchTwilioNumber}
                onChange={(e) =>
                  setLaunchForm({ ...launchForm, twilioNumber: e.target.value })
                }
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="lphones">Phone Numbers (optional)</Label>
              <Textarea
                id="lphones"
                value={launchForm.phones}
                onChange={(e) =>
                  setLaunchForm({ ...launchForm, phones: e.target.value })
                }
                placeholder={"Leave empty to use all active contacts.\nOr paste phones:\n+1 (415) 555-0142\n+1 (415) 555-0199"}
                className="min-h-[120px] font-mono text-sm"
              />
              <p className="text-xs text-muted-foreground">
                If a draft campaign exists for this client it will be launched.
                Otherwise a fresh one is created on the fly.
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setLaunchOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => launchMutation.mutate()}
              disabled={
                launchMutation.isPending ||
                !launchClientId ||
                !launchTwilioNumber
              }
            >
              {launchMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Rocket className="h-4 w-4" />
              )}
              Launch Drip
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function SendStatusDot({ status }: { status: CampaignSend["status"] }) {
  const map: Record<CampaignSend["status"], { color: string; label: string }> = {
    PENDING: { color: "bg-muted-foreground", label: "Queued" },
    SENT: { color: "bg-emerald-500", label: "Sent" },
    FAILED: { color: "bg-rose-500", label: "Failed" },
    OPTED_OUT: { color: "bg-rose-500", label: "Opt-out" },
  };
  const m = map[status];
  return (
    <Badge
      variant="outline"
      className="gap-1 border-transparent bg-muted/60 text-[10px] font-medium"
    >
      <span className={`inline-block h-1.5 w-1.5 rounded-full ${m.color}`} />
      {m.label}
    </Badge>
  );
}
