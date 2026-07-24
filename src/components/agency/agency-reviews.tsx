"use client";
// Agency reviews feed: cross-client review monitor (read-only for agency).
// Default: All clients - merges reviews across every client sorted by date.
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Star, Info } from "lucide-react";
import { apiGet } from "@/lib/api-client";
import type { Client, Review } from "@/lib/types";
import {
  PageHeader,
  StarRating,
  SentimentBadge,
  StatusPill,
  InitialsAvatar,
  EmptyState,
} from "@/components/shared";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { relativeTime } from "@/lib/format";

type StatusFilter = "ALL" | "PENDING" | "POSTED";

interface ReviewWithClient extends Review {
  clientName?: string;
  industry?: string;
}

export function AgencyReviews() {
  const [clientFilter, setClientFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");

  const { data: clients, isLoading: clientsLoading } = useQuery<Client[]>({
    queryKey: ["clients"],
    queryFn: () => apiGet<Client[]>("/api/clients"),
  });

  // For "all", fetch reviews per client in parallel.
  const allClientIds = clients?.map((c) => c.id) ?? [];
  const { data: allReviews, isLoading: allLoading } = useQuery<ReviewWithClient[]>({
    queryKey: ["all-reviews", allClientIds.join(",")],
    queryFn: async () => {
      const results = await Promise.all(
        allClientIds.map((id) =>
          apiGet<Review[]>(`/api/reviews?clientId=${id}`).then((rs) =>
            rs.map<ReviewWithClient>((r) => ({
              ...r,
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
            new Date(b.reviewDate).getTime() - new Date(a.reviewDate).getTime()
        );
    },
    enabled: clientFilter === "all" && allClientIds.length > 0,
  });

  // For a specific client.
  const { data: singleReviews, isLoading: singleLoading } = useQuery<ReviewWithClient[]>({
    queryKey: ["client-reviews", clientFilter],
    queryFn: () => apiGet<Review[]>(`/api/reviews?clientId=${clientFilter}`),
    enabled: clientFilter !== "all" && !!clientFilter,
    select: (rs) =>
      rs
        .map<ReviewWithClient>((r) => ({
          ...r,
          clientName: clients?.find((c) => c.id === clientFilter)?.businessName,
          industry: clients?.find((c) => c.id === clientFilter)?.industry,
        }))
        .sort(
          (a, b) =>
            new Date(b.reviewDate).getTime() - new Date(a.reviewDate).getTime()
        ),
  });

  const loading = clientFilter === "all" ? allLoading : singleLoading;
  const rawReviews = clientFilter === "all" ? allReviews : singleReviews;

  const reviews = useMemo(() => {
    if (!rawReviews) return [];
    if (statusFilter === "ALL") return rawReviews;
    if (statusFilter === "PENDING")
      return rawReviews.filter((r) => r.replyStatus === "PENDING");
    return rawReviews.filter((r) => r.replyStatus === "POSTED");
  }, [rawReviews, statusFilter]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reviews"
        description="Every review collected across every client - from Google and the Smart Router."
      />

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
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
          <div className="grid w-full max-w-[200px] gap-1.5">
            <label className="text-xs text-muted-foreground">Reply status</label>
            <Select
              value={statusFilter}
              onValueChange={(v) => setStatusFilter(v as StatusFilter)}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All</SelectItem>
                <SelectItem value="PENDING">Pending reply</SelectItem>
                <SelectItem value="POSTED">Posted</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          {loading
            ? "Loading..."
            : `${reviews.length} review${reviews.length === 1 ? "" : "s"}`}
        </p>
      </div>

      {/* Read-only notice */}
      <div className="flex items-start gap-2 rounded-xl border border-primary/20 bg-primary/5 p-3 text-sm">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <p className="text-foreground/80">
          Reviews are read-only here. The client owner approves AI replies from
          their own portal, where they can edit, post, or skip each draft.
        </p>
      </div>

      {/* Reviews list */}
      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-32 w-full rounded-xl" />
          ))}
        </div>
      ) : clientsLoading ? (
        <Skeleton className="h-64 w-full rounded-xl" />
      ) : reviews.length === 0 ? (
        <EmptyState
          icon={Star}
          title="No reviews found"
          description="Try a different filter, or wait for new reviews to roll in from active campaigns."
        />
      ) : (
        <div className="scroll-thin max-h-[760px] space-y-3 overflow-y-auto pr-1">
          {reviews.map((r) => (
            <Card key={r.id} className="p-4">
              <div className="flex items-start gap-3">
                <InitialsAvatar
                  initials={r.authorInitials || r.authorName.slice(0, 2)}
                  name={r.authorName}
                  size="md"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">{r.authorName}</p>
                      <p className="text-xs text-muted-foreground">
                        {relativeTime(r.reviewDate)}
                        {r.clientName && (
                          <>
                            {" - "}
                            <span className="font-medium text-foreground/80">
                              {r.clientName}
                            </span>
                          </>
                        )}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StarRating rating={r.rating} size="sm" />
                      <SentimentBadge sentiment={r.sentiment} />
                    </div>
                  </div>
                  <p className="mt-2 text-sm text-foreground/90">{r.text}</p>
                  {r.aiReply && (
                    <div className="mt-3 rounded-lg border border-primary/20 bg-primary/5 p-3">
                      <p className="flex items-center gap-1.5 text-xs font-medium text-primary">
                        AI Reply
                        <StatusPill status={r.replyStatus} />
                      </p>
                      <p className="mt-1 text-sm text-foreground/80 line-clamp-3">
                        {r.aiReply}
                      </p>
                    </div>
                  )}
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {!r.aiReply && <StatusPill status={r.replyStatus} />}
                    <Badge variant="outline" className="text-xs">
                      {r.source === "GOOGLE" ? "Google" : "Smart Router"}
                    </Badge>
                    {r.clientName && (
                      <span className="rounded-full bg-muted/60 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                        {r.industry}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
