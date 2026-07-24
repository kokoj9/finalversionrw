"use client";
// Client Reviews - the DFY review feed.
// 100% view-only with ONE exception: a negative review (1-3 star) gets a
// red-alert draft that the owner approves. The AI auto-posts replies to
// Google for positive reviews in the background; the client never touches them.
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Sparkles,
  CheckCircle2,
  RefreshCw,
  MessageSquare,
  Loader2,
  AlertTriangle,
  Bot,
} from "lucide-react";
import { useAppStore } from "@/lib/store";
import { apiGet, apiPost } from "@/lib/api-client";
import type { Review, ReviewReplyStatus } from "@/lib/types";
import {
  PageHeader,
  StarRating,
  SentimentBadge,
  StatusPill,
  InitialsAvatar,
  EmptyState,
} from "@/components/shared";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { relativeTime, formatDateTime } from "@/lib/format";
import { toast } from "sonner";

type FilterKey = "ALL" | "DRAFT" | "AUTO_POSTED";

// Reviews whose reply is live on Google (or a client-approved variant).
const POSTED_STATUSES: ReviewReplyStatus[] = [
  "AUTO_POSTED",
  "POSTED",
  "EDITED",
];

export function ClientReviews() {
  const clientId = useAppStore((s) => s.session)?.clientId;
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<FilterKey>("ALL");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [generating, setGenerating] = useState<Record<string, boolean>>({});
  const [approving, setApproving] = useState<Record<string, boolean>>({});
  const [openDraftId, setOpenDraftId] = useState<string | null>(null);

  const { data: reviews = [], isLoading } = useQuery({
    queryKey: ["reviews", clientId],
    queryFn: () => apiGet<Review[]>(`/api/reviews?clientId=${clientId}`),
    enabled: !!clientId,
  });

  const generateMutation = useMutation({
    mutationFn: (reviewId: string) =>
      apiPost<{ reply: string; cached: boolean }>(
        `/api/reviews/${reviewId}/reply`
      ),
  });

  const approveMutation = useMutation({
    mutationFn: ({
      reviewId,
      editedReply,
    }: {
      reviewId: string;
      editedReply?: string;
    }) => apiPost<Review>(`/api/reviews/${reviewId}/approve`, { editedReply }),
  });

  // Regenerate the AI draft for a negative review. The /reply endpoint
  // produces a fresh reply and we keep the cache + local draft in sync.
  async function handleRegenerate(review: Review) {
    setGenerating((g) => ({ ...g, [review.id]: true }));
    try {
      const res = await generateMutation.mutateAsync(review.id);
      setDrafts((d) => ({ ...d, [review.id]: res.reply }));
      queryClient.setQueryData<Review[]>(["reviews", clientId], (old) =>
        old?.map((r) =>
          r.id === review.id ? { ...r, aiReply: res.reply } : r
        )
      );
      toast.success("Draft regenerated", {
        description: "AI has written a fresh reply for this review.",
      });
    } catch (e) {
      toast.error("Couldn't regenerate draft", {
        description: e instanceof Error ? e.message : "Please try again.",
      });
    } finally {
      setGenerating((g) => ({ ...g, [review.id]: false }));
    }
  }

  // Approve and post the draft to Google. If the owner edited the text, the
  // API records the reply as EDITED; otherwise POSTED.
  async function handleApprove(review: Review) {
    const edited = drafts[review.id] ?? review.aiReply ?? "";
    const isEdited =
      review.aiReply != null && edited.trim() !== review.aiReply.trim();
    setApproving((a) => ({ ...a, [review.id]: true }));
    try {
      const updated = await approveMutation.mutateAsync({
        reviewId: review.id,
        editedReply: isEdited ? edited : undefined,
      });
      queryClient.setQueryData<Review[]>(["reviews", clientId], (old) =>
        old?.map((r) => (r.id === review.id ? updated : r))
      );
      queryClient.invalidateQueries({ queryKey: ["client-stats", clientId] });
      queryClient.invalidateQueries({
        queryKey: ["client-activity", clientId],
      });
      setOpenDraftId(null);
      toast.success("Reply posted to Google!", {
        description: "Your customer will see your response shortly.",
      });
    } catch (e) {
      toast.error("Couldn't post reply", {
        description: e instanceof Error ? e.message : "Please try again.",
      });
    } finally {
      setApproving((a) => ({ ...a, [review.id]: false }));
    }
  }

  const counts = {
    ALL: reviews.length,
    DRAFT: reviews.filter((r) => r.replyStatus === "DRAFT").length,
    AUTO_POSTED: reviews.filter((r) =>
      POSTED_STATUSES.includes(r.replyStatus)
    ).length,
  };

  const filtered = reviews.filter((r) => {
    if (filter === "ALL") return true;
    if (filter === "DRAFT") return r.replyStatus === "DRAFT";
    return POSTED_STATUSES.includes(r.replyStatus);
  });

  // Sort: drafts first (most urgent), then by reviewDate desc.
  const sorted = [...filtered].sort((a, b) => {
    const aDraft = a.replyStatus === "DRAFT" ? 0 : 1;
    const bDraft = b.replyStatus === "DRAFT" ? 0 : 1;
    if (aDraft !== bDraft) return aDraft - bDraft;
    return (
      new Date(b.reviewDate).getTime() - new Date(a.reviewDate).getTime()
    );
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reviews"
        description="Your AI engine replies to happy customers automatically. Review drafts below need a quick approval."
      />

      {/* Summary strip + filter */}
      <div className="flex flex-wrap items-center gap-2">
        <SummaryChip
          label="All"
          value={counts.ALL}
          active={filter === "ALL"}
          onClick={() => setFilter("ALL")}
        />
        <SummaryChip
          label="Needs Review"
          value={counts.DRAFT}
          active={filter === "DRAFT"}
          onClick={() => setFilter("DRAFT")}
          tone={counts.DRAFT > 0 ? "rose" : "default"}
        />
        <SummaryChip
          label="Auto-Posted"
          value={counts.AUTO_POSTED}
          active={filter === "AUTO_POSTED"}
          onClick={() => setFilter("AUTO_POSTED")}
          tone="emerald"
        />
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-60 rounded-xl" />
          ))}
        </div>
      ) : sorted.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          title={
            filter === "DRAFT"
              ? "No drafts needing review"
              : filter === "AUTO_POSTED"
              ? "No auto-posted replies yet"
              : "No reviews yet"
          }
          description={
            filter === "ALL"
              ? "Reviews from your customers will appear here. Your AI engine handles positive replies automatically."
              : "Try a different filter to see more reviews."
          }
        />
      ) : (
        <div className="scroll-thin max-h-[calc(100vh-300px)] space-y-3 overflow-y-auto pr-1">
          {sorted.map((r) => (
            <ReviewCard
              key={r.id}
              review={r}
              draft={drafts[r.id] ?? r.aiReply ?? ""}
              onDraftChange={(v) =>
                setDrafts((d) => ({ ...d, [r.id]: v }))
              }
              isGenerating={!!generating[r.id]}
              isApproving={!!approving[r.id]}
              onRegenerate={() => handleRegenerate(r)}
              onApprove={() => handleApprove(r)}
              open={openDraftId === r.id}
              onOpenChange={(o) => setOpenDraftId(o ? r.id : null)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function SummaryChip({
  label,
  value,
  active,
  onClick,
  tone = "default",
}: {
  label: string;
  value: number;
  active: boolean;
  onClick: () => void;
  tone?: "default" | "rose" | "emerald";
}) {
  const badgeTone =
    tone === "rose"
      ? "text-rose-600 dark:text-rose-400"
      : tone === "emerald"
      ? "text-emerald-600 dark:text-emerald-400"
      : "text-foreground";
  return (
    <button
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-medium transition",
        active
          ? "border-primary bg-primary/10 text-primary"
          : "border-border bg-card text-muted-foreground hover:bg-muted"
      )}
    >
      <span>{label}</span>
      <span
        className={cn(
          "rounded-full bg-muted px-2 py-0.5 text-xs tabular-nums",
          active ? "bg-primary/15 text-primary" : badgeTone
        )}
      >
        {value}
      </span>
    </button>
  );
}

function SourceBadge({ source }: { source: Review["source"] }) {
  if (source === "GOOGLE") {
    return (
      <Badge
        variant="outline"
        className="gap-1 border-border bg-muted/50 font-normal text-foreground"
      >
        <span className="font-bold text-amber-500">G</span> Google
      </Badge>
    );
  }
  if (source === "WEBHOOK" || source === "BCC") {
    return (
      <Badge
        variant="outline"
        className="gap-1 border-border bg-muted/50 font-normal text-foreground"
      >
        <Sparkles className="h-3 w-3 text-primary" /> Automation
      </Badge>
    );
  }
  return (
    <Badge
      variant="outline"
      className="gap-1 border-border bg-muted/50 font-normal text-foreground"
    >
      <Sparkles className="h-3 w-3 text-primary" /> Smart Router
    </Badge>
  );
}

function ReviewCard({
  review,
  draft,
  onDraftChange,
  isGenerating,
  isApproving,
  onRegenerate,
  onApprove,
  open,
  onOpenChange,
}: {
  review: Review;
  draft: string;
  onDraftChange: (v: string) => void;
  isGenerating: boolean;
  isApproving: boolean;
  onRegenerate: () => void;
  onApprove: () => void;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const isDraft = review.replyStatus === "DRAFT";
  const isOwnerApproved =
    review.replyStatus === "POSTED" || review.replyStatus === "EDITED";
  const isAutoPosted = review.replyStatus === "AUTO_POSTED";
  const hasPostedReply =
    (isAutoPosted || isOwnerApproved) && !!review.aiReply;

  return (
    <Card className="overflow-hidden p-0">
      <div className="flex flex-col gap-4 p-5">
        {/* Red alert banner for drafts - the one human-in-loop touchpoint. */}
        {isDraft && (
          <DraftAlert
            review={review}
            open={open}
            onOpenChange={onOpenChange}
            draft={draft}
            onDraftChange={onDraftChange}
            isGenerating={isGenerating}
            isApproving={isApproving}
            onRegenerate={onRegenerate}
            onApprove={onApprove}
          />
        )}

        {/* Header row */}
        <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
          <InitialsAvatar
            initials={review.authorInitials}
            name={review.authorName}
            size="md"
          />
          <div className="min-w-0 flex-1">
            <p className="font-semibold leading-tight">{review.authorName}</p>
            <p className="text-xs text-muted-foreground">
              {relativeTime(review.reviewDate)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StarRating rating={review.rating} size="sm" showNumber />
            <SentimentBadge sentiment={review.sentiment} />
            <SourceBadge source={review.source} />
            <StatusPill status={review.replyStatus} />
          </div>
        </div>

        {/* Review text */}
        <blockquote className="rounded-lg border-l-2 border-border bg-muted/40 px-4 py-3 text-sm italic text-foreground/90">
          &ldquo;{review.text}&rdquo;
        </blockquote>

        {/* View-only reply for auto-posted positives and approved negatives.
            Drafts only show their reply inside the red-alert dialog. */}
        {hasPostedReply && (
          <PostedReply
            review={review}
            isAutoPosted={isAutoPosted}
            isOwnerApproved={isOwnerApproved}
          />
        )}
      </div>
    </Card>
  );
}

function DraftAlert({
  review,
  open,
  onOpenChange,
  draft,
  onDraftChange,
  isGenerating,
  isApproving,
  onRegenerate,
  onApprove,
}: {
  review: Review;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  draft: string;
  onDraftChange: (v: string) => void;
  isGenerating: boolean;
  isApproving: boolean;
  onRegenerate: () => void;
  onApprove: () => void;
}) {
  return (
    <>
      <div className="flex flex-col items-start gap-3 rounded-lg border border-rose-500/30 bg-rose-500/8 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-rose-700 dark:text-rose-400">
              Negative Review - Review Draft
            </p>
            <p className="text-xs text-muted-foreground">
              A customer left a {review.rating}-star review. AI drafted a reply
              for your approval.
            </p>
          </div>
        </div>
        <Button
          variant="destructive"
          onClick={() => onOpenChange(true)}
          className="shrink-0"
        >
          <AlertTriangle className="h-4 w-4" />
          Review Draft
        </Button>
      </div>

      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-rose-500" />
              Negative review draft
            </DialogTitle>
            <DialogDescription>
              Review the AI-drafted reply, edit if needed, then post it to
              Google. This is the only action RepEngine asks you to take.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div>
              <p className="mb-1 text-xs font-medium text-muted-foreground">
                Customer review ({review.rating} star
                {review.rating === 1 ? "" : "s"})
              </p>
              <blockquote className="rounded-lg border-l-2 border-rose-500/40 bg-rose-500/5 px-3 py-2 text-sm italic text-foreground/90">
                &ldquo;{review.text}&rdquo;
              </blockquote>
              <p className="mt-1 text-xs text-muted-foreground">
                - {review.authorName}
              </p>
            </div>

            <div>
              <div className="mb-1 flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-primary" />
                <p className="text-xs font-medium text-primary">
                  AI-drafted reply
                </p>
              </div>
              <Textarea
                value={draft}
                onChange={(e) => onDraftChange(e.target.value)}
                rows={5}
                className="bg-background"
                placeholder="Your AI reply will appear here."
                disabled={isGenerating}
              />
            </div>
          </div>

          <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-between sm:gap-3">
            <Button
              variant="ghost"
              size="sm"
              onClick={onRegenerate}
              disabled={isGenerating || isApproving}
            >
              <RefreshCw
                className={cn("h-3.5 w-3.5", isGenerating && "animate-spin")}
              />
              {isGenerating ? "Regenerating..." : "Regenerate Draft"}
            </Button>
            <Button
              onClick={onApprove}
              disabled={isApproving || isGenerating || !draft.trim()}
              className="sm:min-w-56"
            >
              {isApproving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Posting...
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  Approve &amp; Post to Google
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function PostedReply({
  review,
  isAutoPosted,
  isOwnerApproved,
}: {
  review: Review;
  isAutoPosted: boolean;
  isOwnerApproved: boolean;
}) {
  return (
    <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/8 p-4">
      <div className="flex items-start gap-3">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                {isAutoPosted
                  ? "Reply auto-posted to Google"
                  : "Reply posted to Google"}
              </p>
              {isAutoPosted ? (
                <Badge className="gap-1 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                  <Bot className="h-3 w-3" />
                  Auto-posted by AI
                </Badge>
              ) : isOwnerApproved ? (
                <Badge className="gap-1 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-3 w-3" />
                  You approved this reply
                </Badge>
              ) : null}
            </div>
            {review.postedAt && (
              <p className="text-xs text-muted-foreground">
                Posted {formatDateTime(review.postedAt)}
              </p>
            )}
          </div>
          <p className="mt-2 whitespace-pre-wrap text-sm text-foreground/90">
            {review.aiReply}
          </p>
        </div>
      </div>
    </div>
  );
}
