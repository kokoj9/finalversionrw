"use client";
// Client Smart Router view.
// Explains the concept and gives the owner their shareable link + QR code.
// Includes an interactive "Test the flow" dialog that simulates the
// customer experience: 1-3 stars go to a private form, 4-5 go to Google.
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import {
  Link2,
  Copy,
  QrCode,
  MousePointerClick,
  Star,
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
  MessageSquareWarning,
  ArrowRight,
  type LucideIcon,
} from "lucide-react";
import { useAppStore } from "@/lib/store";
import { apiGet } from "@/lib/api-client";
import type { Review } from "@/lib/types";
import { PageHeader, EmptyState } from "@/components/shared";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface SmartRouterInfo {
  businessName: string;
  industry: string;
  googleProfileUrl: string;
  smartRouterSlug: string;
}

export function ClientSmartRouter() {
  const clientId = useAppStore((s) => s.session)?.clientId;
  const slug = useAppStore((s) => s.selectedClient)?.smartRouterSlug;

  const { data: info, isLoading } = useQuery({
    queryKey: ["smart-router", slug],
    queryFn: () => apiGet<SmartRouterInfo>(`/api/smart-router/${slug}`),
    enabled: !!slug,
  });

  const { data: reviews = [] } = useQuery({
    queryKey: ["reviews", clientId],
    queryFn: () => apiGet<Review[]>(`/api/reviews?clientId=${clientId}`),
    enabled: !!clientId,
  });

  if (isLoading || !info) {
    return <SmartRouterSkeleton />;
  }

  const smartRouterUrl = `https://r.eview.co/${info.smartRouterSlug}`;
  const smartRouterReviews = reviews.filter((r) => r.source === "SMART_ROUTER");
  const routedToGoogle = smartRouterReviews.filter((r) => r.rating >= 4).length;
  const routedToPrivate = smartRouterReviews.filter(
    (r) => r.rating <= 3
  ).length;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(smartRouterUrl);
      toast.success("Link copied", {
        description: "Paste it anywhere your customers will see it.",
      });
    } catch {
      toast.error("Couldn't copy", {
        description: "Copy it manually from the field above.",
      });
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Smart Router"
        description="One link that routes happy customers to Google and unhappy ones to a private form."
      />

      <div className="grid gap-4 lg:grid-cols-2">
        {/* How it works */}
        <Card>
          <CardHeader>
            <CardTitle>How it works</CardTitle>
            <CardDescription>The honest way to ask for reviews.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Step
              n={1}
              icon={Link2}
              title="Customer clicks your link"
              description="Text it, email it, print it on a receipt. One short link works everywhere."
            />
            <Step
              n={2}
              icon={Star}
              title="They rate you 1 to 5"
              description="A single honest question, asked the same way every time."
            />
            <Step
              n={3}
              icon={ArrowRight}
              title="4-5 stars go to Google, 1-3 go to a private form"
              description="Happy customers boost your public reputation. Unhappy ones get a private path so you can fix it first."
            />
            <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm text-foreground/80">
              <p>
                <span className="font-semibold text-primary">
                  The honest framing:
                </span>{" "}
                You ask everyone. You suppress nothing. Unhappy customers get a
                private path so you can fix it first.
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Smart Router Link */}
        <Card>
          <CardHeader>
            <CardTitle>Your Smart Router Link</CardTitle>
            <CardDescription>Share this one link everywhere.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                readOnly
                value={smartRouterUrl}
                className="font-mono text-sm"
                onClick={(e) => e.currentTarget.select()}
              />
              <Button onClick={copyLink} className="shrink-0">
                <Copy className="h-4 w-4" />
                Copy Link
              </Button>
            </div>

            {/* QR code */}
            <div className="flex flex-col items-center gap-3 rounded-xl border border-border bg-muted/30 p-5">
              <div className="rounded-xl bg-white p-4 shadow-sm">
                <QRCodeSVG value={smartRouterUrl} size={180} level="M" />
              </div>
              <p className="text-center text-xs text-muted-foreground">
                Print this on table tents, receipts, or window stickers.
              </p>
            </div>

            <TestFlowDialog info={info} />
          </CardContent>
        </Card>
      </div>

      {/* Smart Router Performance */}
      <Card>
        <CardHeader>
          <CardTitle>Smart Router Performance</CardTitle>
          <CardDescription>How your link is routing customers.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-3">
            <PerformanceStat
              icon={MousePointerClick}
              label="Total routed"
              value={smartRouterReviews.length}
              tone="default"
            />
            <PerformanceStat
              icon={Star}
              label="Routed to Google"
              value={routedToGoogle}
              tone="emerald"
            />
            <PerformanceStat
              icon={MessageSquareWarning}
              label="Routed to private form"
              value={routedToPrivate}
              tone="amber"
            />
          </div>
          {smartRouterReviews.length === 0 && (
            <div className="mt-4">
              <EmptyState
                icon={QrCode}
                title="No Smart Router traffic yet"
                description="Share your link with customers to start collecting reviews."
              />
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function Step({
  n,
  icon: Icon,
  title,
  description,
}: {
  n: number;
  icon: LucideIcon;
  title: string;
  description: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
        <Icon className="h-5 w-5" />
        <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
          {n}
        </span>
      </div>
      <div className="min-w-0 flex-1 pt-0.5">
        <p className="font-semibold leading-tight">{title}</p>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>
    </div>
  );
}

function PerformanceStat({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: LucideIcon;
  label: string;
  value: number;
  tone: "default" | "emerald" | "amber";
}) {
  const toneCls =
    tone === "emerald"
      ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
      : tone === "amber"
      ? "bg-amber-500/12 text-amber-600 dark:text-amber-400"
      : "bg-primary/10 text-primary";
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-center gap-2">
        <div
          className={cn(
            "flex h-8 w-8 items-center justify-center rounded-lg",
            toneCls
          )}
        >
          <Icon className="h-4 w-4" />
        </div>
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
      </div>
      <p className="mt-3 text-3xl font-bold tabular-nums">{value}</p>
    </div>
  );
}

function TestFlowDialog({ info }: { info: SmartRouterInfo }) {
  const [rating, setRating] = useState<number | null>(null);
  const [feedback, setFeedback] = useState("");
  const [submitted, setSubmitted] = useState(false);

  function reset() {
    setRating(null);
    setFeedback("");
    setSubmitted(false);
  }

  const isPositive = rating !== null && rating >= 4;

  return (
    <AlertDialog
      onOpenChange={(open) => {
        if (!open) setTimeout(reset, 200);
      }}
    >
      <AlertDialogTrigger asChild>
        <Button variant="outline" className="w-full">
          <MousePointerClick className="h-4 w-4" />
          Test the flow
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent className="max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <QrCode className="h-5 w-5 text-primary" />
            {info.businessName}
          </AlertDialogTitle>
          <AlertDialogDescription>
            This is what your customers see when they scan your QR code or
            click your link.
          </AlertDialogDescription>
        </AlertDialogHeader>

        {rating === null ? (
          <div className="space-y-3">
            <p className="text-center text-sm font-medium">
              How was your experience?
            </p>
            <div className="flex justify-center gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  onClick={() => setRating(n)}
                  className="group rounded-lg p-1 transition hover:scale-110"
                  title={`${n} star${n > 1 ? "s" : ""}`}
                >
                  <Star className="h-9 w-9 text-muted-foreground/40 transition group-hover:fill-amber-400 group-hover:text-amber-400" />
                </button>
              ))}
            </div>
            <p className="text-center text-xs text-muted-foreground">
              Tap a star to rate 1 to 5
            </p>
          </div>
        ) : !submitted ? (
          isPositive ? (
            <div className="space-y-4">
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/8 p-4 text-center">
                <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-600 dark:text-emerald-400" />
                <p className="mt-2 font-semibold text-emerald-700 dark:text-emerald-400">
                  Thanks for the {rating}-star rating!
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  We&apos;d love it if you shared that on Google.
                </p>
              </div>
              <Button asChild className="w-full">
                <a
                  href={info.googleProfileUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  <ExternalLink className="h-4 w-4" />
                  Leave a Google review
                </a>
              </Button>
              <AlertDialogCancel className="w-full">Close</AlertDialogCancel>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/8 p-4 text-center">
                <ShieldCheck className="mx-auto h-8 w-8 text-amber-600 dark:text-amber-400" />
                <p className="mt-2 font-semibold text-amber-700 dark:text-amber-400">
                  We&apos;re sorry to hear that.
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Tell us what went wrong. This goes straight to the owner, not
                  the public.
                </p>
              </div>
              <Textarea
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                rows={4}
                placeholder="What could we have done better?"
              />
              <Button
                className="w-full"
                onClick={() => setSubmitted(true)}
                disabled={!feedback.trim()}
              >
                Send to owner
              </Button>
            </div>
          )
        ) : (
          <div className="space-y-4 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600 dark:text-emerald-400" />
            <div>
              <p className="font-semibold">Thanks for your feedback.</p>
              <p className="mt-1 text-sm text-muted-foreground">
                The owner has been notified privately. No public review was
                posted.
              </p>
            </div>
            <AlertDialogFooter>
              <AlertDialogAction className="w-full">Done</AlertDialogAction>
            </AlertDialogFooter>
          </div>
        )}
      </AlertDialogContent>
    </AlertDialog>
  );
}

function SmartRouterSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-16 w-full rounded-xl" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-96 rounded-xl" />
        <Skeleton className="h-96 rounded-xl" />
      </div>
      <Skeleton className="h-48 rounded-xl" />
    </div>
  );
}
