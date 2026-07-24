"use client";
// Shared presentational components used across both portals.
import { Star, TrendingUp, TrendingDown, Minus, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";

export function StarRating({
  rating,
  size = "sm",
  showNumber = false,
}: {
  rating: number;
  size?: "sm" | "md" | "lg";
  showNumber?: boolean;
}) {
  const sz = size === "lg" ? "h-5 w-5" : size === "md" ? "h-4 w-4" : "h-3.5 w-3.5";
  return (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          className={cn(
            sz,
            i <= Math.round(rating)
              ? "fill-amber-400 text-amber-400"
              : "fill-muted text-muted-foreground/30"
          )}
        />
      ))}
      {showNumber && (
        <span className="ml-1.5 text-sm font-semibold tabular-nums">{rating.toFixed(1)}</span>
      )}
    </div>
  );
}

export function SentimentBadge({
  sentiment,
}: {
  sentiment: "POSITIVE" | "NEUTRAL" | "NEGATIVE" | null;
}) {
  if (!sentiment) return null;
  const map = {
    POSITIVE: { label: "Positive", cls: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 border-emerald-500/20" },
    NEUTRAL: { label: "Neutral", cls: "bg-amber-500/12 text-amber-700 dark:text-amber-400 border-amber-500/20" },
    NEGATIVE: { label: "Needs Care", cls: "bg-rose-500/12 text-rose-700 dark:text-rose-400 border-rose-500/20" },
  }[sentiment];
  return (
    <span className={cn("inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium", map.cls)}>
      {map.label}
    </span>
  );
}

export function StatusPill({ status }: { status: string }) {
  const map: Record<string, string> = {
    ACTIVE: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400",
    COMPLETED: "bg-muted text-muted-foreground",
    SENDING: "bg-sky-500/12 text-sky-700 dark:text-sky-400 animate-pulse",
    DRAFT: "bg-muted text-muted-foreground",
    PAUSED: "bg-amber-500/12 text-amber-700 dark:text-amber-400",
    PENDING: "bg-amber-500/12 text-amber-700 dark:text-amber-400",
    POSTED: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400",
    APPROVED: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400",
    EDITED: "bg-violet-500/12 text-violet-700 dark:text-violet-400",
    OPTED_OUT: "bg-rose-500/12 text-rose-700 dark:text-rose-400",
    REPLIED: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400",
  };
  const label = status
    .toLowerCase()
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize",
        map[status] || "bg-muted text-muted-foreground"
      )}
    >
      {label}
    </span>
  );
}

export function StatCard({
  icon: Icon,
  label,
  value,
  sub,
  trend,
  accent = "default",
}: {
  icon: LucideIcon;
  label: string;
  value: string | number;
  sub?: string;
  trend?: { value: string; up: boolean };
  accent?: "default" | "emerald" | "amber" | "rose";
}) {
  const accentMap = {
    default: "bg-primary/10 text-primary",
    emerald: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
    amber: "bg-amber-500/12 text-amber-600 dark:text-amber-400",
    rose: "bg-rose-500/12 text-rose-600 dark:text-rose-400",
  };
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums">{value}</p>
          {sub && <p className="mt-1 text-xs text-muted-foreground">{sub}</p>}
          {trend && (
            <div
              className={cn(
                "mt-2 inline-flex items-center gap-1 text-xs font-medium",
                trend.up ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
              )}
            >
              {trend.up ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
              {trend.value}
            </div>
          )}
        </div>
        <div className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl", accentMap[accent])}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </Card>
  );
}

export function RatingBars({ breakdown }: { breakdown: { rating: number; count: number }[] }) {
  const total = breakdown.reduce((s, b) => s + b.count, 0) || 1;
  return (
    <div className="space-y-1.5">
      {breakdown.map((b) => (
        <div key={b.rating} className="flex items-center gap-2 text-sm">
          <span className="flex w-10 items-center gap-1 text-muted-foreground">
            {b.rating} <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
          </span>
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-amber-400"
              style={{ width: `${(b.count / total) * 100}%` }}
            />
          </div>
          <span className="w-8 text-right tabular-nums text-muted-foreground">{b.count}</span>
        </div>
      ))}
    </div>
  );
}

export function InitialsAvatar({
  initials,
  name,
  size = "md",
}: {
  initials: string;
  name?: string;
  size?: "sm" | "md" | "lg";
}) {
  const sz = size === "lg" ? "h-12 w-12 text-base" : size === "sm" ? "h-8 w-8 text-xs" : "h-10 w-10 text-sm";
  // deterministic color from initials
  const palette = [
    "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
    "bg-amber-500/15 text-amber-700 dark:text-amber-400",
    "bg-rose-500/15 text-rose-700 dark:text-rose-400",
    "bg-violet-500/15 text-violet-700 dark:text-violet-400",
    "bg-sky-500/15 text-sky-700 dark:text-sky-400",
    "bg-teal-500/15 text-teal-700 dark:text-teal-400",
  ];
  const idx = (initials.charCodeAt(0) || 0) % palette.length;
  return (
    <div
      className={cn("flex shrink-0 items-center justify-center rounded-full font-semibold", sz, palette[idx])}
      title={name}
    >
      {initials.slice(0, 2).toUpperCase()}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed py-14 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <Icon className="h-6 w-6" />
      </div>
      <h3 className="mt-4 font-semibold">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function TrendIcon({ up, neutral }: { up: boolean; neutral?: boolean }) {
  if (neutral) return <Minus className="h-3.5 w-3.5 text-muted-foreground" />;
  return up ? (
    <TrendingUp className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
  ) : (
    <TrendingDown className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
  );
}

export function ProgressBar({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
      <div
        className="h-full rounded-full bg-primary transition-all duration-500"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
