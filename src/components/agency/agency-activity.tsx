"use client";
// Agency activity feed: cross-client timeline (merged + sorted by date).
// Default "All clients" fetches each client's activity in parallel and merges.
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Activity as ActivityIcon,
  Send as SendIcon,
  Star as StarIcon,
  CheckCircle2,
  Rocket,
  UserPlus,
  UserX,
  LogIn,
  Webhook,
  Mail,
  Bot,
  AlertTriangle,
  Plug,
  type LucideIcon,
} from "lucide-react";
import { apiGet } from "@/lib/api-client";
import type { Client, Activity, ActivityType } from "@/lib/types";
import { PageHeader, EmptyState } from "@/components/shared";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { relativeTime } from "@/lib/format";

const ACTIVITY_META: Record<
  ActivityType,
  { icon: LucideIcon; color: string }
> = {
  SMS_SENT: { icon: SendIcon, color: "bg-sky-500/12 text-sky-600 dark:text-sky-400" },
  REVIEW_RECEIVED: { icon: StarIcon, color: "bg-amber-500/12 text-amber-600 dark:text-amber-400" },
  REPLY_APPROVED: { icon: CheckCircle2, color: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400" },
  CAMPAIGN_LAUNCHED: { icon: Rocket, color: "bg-primary/12 text-primary" },
  CLIENT_ADDED: { icon: UserPlus, color: "bg-violet-500/12 text-violet-600 dark:text-violet-400" },
  OPT_OUT: { icon: UserX, color: "bg-rose-500/12 text-rose-600 dark:text-rose-400" },
  CLIENT_LOGIN: { icon: LogIn, color: "bg-teal-500/12 text-teal-600 dark:text-teal-400" },
  WEBHOOK_RECEIVED: { icon: Webhook, color: "bg-sky-500/12 text-sky-600 dark:text-sky-400" },
  BCC_RECEIVED: { icon: Mail, color: "bg-violet-500/12 text-violet-600 dark:text-violet-400" },
  AUTO_REPLY_POSTED: { icon: Bot, color: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400" },
  NEGATIVE_DRAFT: { icon: AlertTriangle, color: "bg-rose-500/12 text-rose-600 dark:text-rose-400" },
  WEBHOOK_CONNECTED: { icon: Plug, color: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400" },
};

interface MergedActivity extends Activity {
  clientName?: string;
  industry?: string;
}

export function AgencyActivity() {
  const [clientFilter, setClientFilter] = useState<string>("all");

  const { data: clients, isLoading: clientsLoading } = useQuery<Client[]>({
    queryKey: ["clients"],
    queryFn: () => apiGet<Client[]>("/api/clients"),
  });

  const allClientIds = clients?.map((c) => c.id) ?? [];

  // All-clients view: merge activities from every client.
  const { data: allActivity, isLoading: allLoading } = useQuery<MergedActivity[]>({
    queryKey: ["all-activity", allClientIds.join(",")],
    queryFn: async () => {
      const results = await Promise.all(
        allClientIds.map((id) =>
          apiGet<Activity[]>(
            `/api/activity?clientId=${id}&limit=30`
          ).then((acts) =>
            acts.map<MergedActivity>((a) => ({
              ...a,
              clientName: clients?.find((c) => c.id === id)?.businessName,
              industry: clients?.find((c) => c.id === id)?.industry,
            }))
          )
        )
      );
      return results
        .flat()
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        )
        .slice(0, 50);
    },
    enabled: clientFilter === "all" && allClientIds.length > 0,
    refetchInterval: 15000,
  });

  // Single client view.
  const { data: singleActivity, isLoading: singleLoading } = useQuery<MergedActivity[]>({
    queryKey: ["client-activity", clientFilter],
    queryFn: () =>
      apiGet<Activity[]>(`/api/activity?clientId=${clientFilter}&limit=50`),
    enabled: clientFilter !== "all" && !!clientFilter,
    select: (acts) =>
      acts
        .map<MergedActivity>((a) => ({
          ...a,
          clientName: clients?.find((c) => c.id === clientFilter)?.businessName,
          industry: clients?.find((c) => c.id === clientFilter)?.industry,
        }))
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        ),
    refetchInterval: 15000,
  });

  const loading = clientFilter === "all" ? allLoading : singleLoading;
  const activities = clientFilter === "all" ? allActivity : singleActivity;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Activity Feed"
        description="A live timeline of everything happening across your portfolio."
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid w-full max-w-xs gap-1.5">
          <label className="text-xs text-muted-foreground">Client</label>
          <Select value={clientFilter} onValueChange={setClientFilter}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All clients</SelectItem>
              {(clients ?? []).map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.businessName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <p className="text-xs text-muted-foreground">
          {loading
            ? "Loading..."
            : `${activities?.length ?? 0} of latest 50 events`}
        </p>
      </div>

      <Card>
        <CardContent className="p-4 sm:p-6">
          {clientsLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full rounded-lg" />
              ))}
            </div>
          ) : loading ? (
            <div className="space-y-3">
              {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full rounded-lg" />
              ))}
            </div>
          ) : !activities || activities.length === 0 ? (
            <EmptyState
              icon={ActivityIcon}
              title="No activity yet"
              description="Events from campaigns, reviews, and client logins will appear here as they happen."
            />
          ) : (
            <ol className="scroll-thin relative max-h-[640px] space-y-1 overflow-y-auto pr-2">
              {activities.map((a, idx) => {
                const meta = ACTIVITY_META[a.type] ?? {
                  icon: ActivityIcon,
                  color: "bg-muted text-muted-foreground",
                };
                const Icon = meta.icon;
                const isLast = idx === activities.length - 1;
                return (
                  <li key={a.id} className="relative flex gap-3 pb-4">
                    {/* timeline rail */}
                    {!isLast && (
                      <span
                        className="absolute left-[15px] top-9 h-[calc(100%-1.5rem)] w-px bg-border"
                        aria-hidden
                      />
                    )}
                    <div
                      className={cn(
                        "relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ring-4 ring-card",
                        meta.color
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1 pt-0.5">
                      <p className="text-sm leading-snug text-foreground/90">
                        {a.message}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span>{relativeTime(a.createdAt)}</span>
                        {a.clientName && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-muted/60 px-2 py-0.5 font-medium text-foreground/70">
                            {a.clientName}
                            {a.industry && (
                              <span className="text-muted-foreground">
                                - {a.industry}
                              </span>
                            )}
                          </span>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
