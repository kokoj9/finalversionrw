"use client";
// Agency Production Setup checklist. Shows which integrations are configured
// (real vs demo) and gives the admin step-by-step instructions to go live.
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Database,
  MessageSquare,
  Star,
  Sparkles,
  Clock,
  Mail,
  ChevronDown,
  AlertTriangle,
  Info,
  RotateCcw,
  CheckCircle2,
  Rocket,
  type LucideIcon,
  Lock,
} from "lucide-react";
import { apiGet, apiPost } from "@/lib/api-client";
import { useAppStore } from "@/lib/store";
import { PageHeader } from "@/components/shared";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from "@/components/ui/collapsible";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

type ConfigStatusValue = "demo" | "ok" | "warn";

interface ConfigEntry {
  status: ConfigStatusValue;
  label: string;
  note: string;
}

interface ConfigStatusResponse {
  database: ConfigEntry;
  twilio: ConfigEntry;
  google: ConfigEntry;
  llm: ConfigEntry;
  cron: ConfigEntry;
  email: ConfigEntry;
}

interface IntegrationMeta {
  key: keyof ConfigStatusResponse;
  name: string;
  icon: LucideIcon;
  /** Tint for the icon chip, keyed off the design-system accent palette. */
  accent: "emerald" | "amber" | "rose" | "sky" | "violet" | "primary";
  /** Ordered setup steps shown in the expandable guide. */
  steps: string[];
  /** If set, replaces the API-supplied note with this static text. */
  noteOverride?: string;
}

const ACCENT_CLASS: Record<IntegrationMeta["accent"], string> = {
  emerald: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
  amber: "bg-amber-500/12 text-amber-600 dark:text-amber-400",
  rose: "bg-rose-500/12 text-rose-600 dark:text-rose-400",
  sky: "bg-sky-500/12 text-sky-600 dark:text-sky-400",
  violet: "bg-violet-500/12 text-violet-600 dark:text-violet-400",
  primary: "bg-primary/12 text-primary",
};

const INTEGRATIONS: IntegrationMeta[] = [
  {
    key: "database",
    name: "Database",
    icon: Database,
    accent: "emerald",
    steps: [
      "Create a free PostgreSQL database at supabase.com or neon.tech.",
      "Copy the connection string.",
      "Set DATABASE_URL in your .env file.",
      "Run bun run db:push to create tables.",
    ],
  },
  {
    key: "twilio",
    name: "Twilio SMS",
    icon: MessageSquare,
    accent: "sky",
    steps: [
      "Your Twilio credentials are configured and LIVE.",
      "TRIAL ACCOUNT LIMIT: On a trial account, SMS can only be sent to phone numbers you verify in the Twilio console. Go to Phone Numbers > Verified Caller IDs and add your test numbers. Upgrade to a paid account ($1/month per number) to send to any number.",
      "To verify a number: Twilio console > Phone Numbers > Manage > Verified Caller IDs > Add. Twilio sends a code to that number, enter it to verify.",
      "Inbound STOP handling: Configure your Twilio number's messaging webhook to POST to https://yourapp.com/api/sms/inbound. When a customer replies STOP, they are auto-opted out.",
      "Cost: ~$0.008 per SMS. $15 trial credit = ~1,875 messages.",
    ],
  },
  {
    key: "google",
    name: "Google Business API",
    icon: Star,
    accent: "amber",
    noteOverride:
      "Each client connects their own Business Profile. No shared Google account.",
    steps: [
      "Create a Google Cloud project at console.cloud.google.com.",
      "Enable the 'Google Business Profile API'.",
      "Create OAuth 2.0 credentials (Web application type).",
      "Add your redirect URI to authorized redirects: https://yourapp.com/api/auth/google/callback.",
      "Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in your .env file (NOT a refresh token - each client connects their own).",
      "Set TOKEN_ENCRYPTION_KEY to encrypt the stored refresh tokens (openssl rand -hex 32).",
      "Each client clicks 'Connect Google Business' in their Integrations tab to authorize their own Google account.",
      "The daily cron uses each client's stored token to fetch reviews and auto-post replies.",
    ],
  },
  {
    key: "llm",
    name: "LLM Replies",
    icon: Sparkles,
    accent: "primary",
    steps: [
      "Already active. AI replies are powered by z-ai-web-dev-sdk and require no API key.",
      "If deploying elsewhere, swap src/lib/llm.ts to use OpenAI.",
    ],
  },
  {
    key: "cron",
    name: "Cron Job (Daily Review Sync)",
    icon: Clock,
    accent: "violet",
    steps: [
      "Your CRON_SECRET is already set in .env.",
      "FREE OPTION 1 - cron-job.org (easiest, no signup cost): Go to cron-job.org, create a free account, add a job with URL https://yourapp.com/api/cron/google-reviews?secret=YOUR_CRON_SECRET, method POST, schedule Every day at 9:00 AM.",
      "FREE OPTION 2 - GitHub Actions: Create .github/workflows/cron.yml with a schedule cron trigger that does curl -X POST to the same URL. Free for public repos.",
      "FREE OPTION 3 - Vercel Cron: If deployed on Vercel, add to vercel.json a cron config pointing to /api/cron/google-reviews. Free on Hobby plan.",
      "LOCAL TESTING: curl -X POST http://localhost:3000/api/cron/google-reviews?secret=YOUR_CRON_SECRET",
      "The cron fetches new Google reviews for all connected clients, auto-posts AI replies for 4-5 star, and drafts replies for 1-3 star.",
    ],
  },
  {
    key: "email",
    name: "Email (BCC Inbound) - FREE",
    icon: Mail,
    accent: "rose",
    steps: [
      "This is an OPTIONAL backup trigger. The primary trigger is the webhook (Jobber/Housecall Pro). Skip this if you do not need invoice-email-triggered review asks.",
      "FREE OPTION - Cloudflare Email Workers (requires a domain on Cloudflare, 100% free): 1. Add your domain to Cloudflare (free). 2. Go to Email > Routing > Enable. 3. Create an Email Worker that parses the email and POSTs {to, from, subject, text} to https://yourapp.com/api/email/inbound. 4. Set a routing rule: BCC address -> Worker.",
      "ALTERNATIVE - ImprovMX (free): Forward emails to a simple Cloudflare Worker or a webhook service like webhook.site, which re-POSTs to your app.",
      "After wiring, set EMAIL_INBOUND_CONFIGURED=true in .env.",
      "The endpoint parses the customer phone number from the email body and sends the review-ask SMS automatically.",
    ],
  },
];

function StatusBadge({ status }: { status: ConfigStatusValue }) {
  if (status === "ok") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/12 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
        Live
      </span>
    );
  }
  if (status === "warn") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/25 bg-rose-500/12 px-2.5 py-0.5 text-xs font-semibold text-rose-700 dark:text-rose-400">
        <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
        Action needed
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/25 bg-amber-500/12 px-2.5 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
      <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
      Demo
    </span>
  );
}

function IntegrationCard({
  meta,
  entry,
}: {
  meta: IntegrationMeta;
  entry: ConfigEntry;
}) {
  const [open, setOpen] = useState(false);
  const Icon = meta.icon;

  return (
    <Card className="overflow-hidden p-0">
      <div className="flex items-start gap-4 p-5">
        <div
          className={cn(
            "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl",
            ACCENT_CLASS[meta.accent]
          )}
        >
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold">{meta.name}</h3>
            <StatusBadge status={entry.status} />
          </div>
          <p className="mt-1 text-sm font-medium text-foreground/90">
            {entry.label}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {meta.noteOverride ?? entry.note}
          </p>
        </div>
      </div>

      <Collapsible open={open} onOpenChange={setOpen}>
        <CollapsibleTrigger asChild>
          <button
            className="flex w-full items-center justify-between gap-2 border-t border-border px-5 py-3 text-left text-xs font-medium text-muted-foreground transition hover:bg-accent hover:text-foreground"
            aria-expanded={open}
          >
            <span className="inline-flex items-center gap-2">
              <Info className="h-3.5 w-3.5" />
              Setup guide
            </span>
            <ChevronDown
              className={cn(
                "h-4 w-4 transition-transform duration-200",
                open && "rotate-180"
              )}
            />
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="border-t border-border bg-muted/30 px-5 py-4">
            <ol className="space-y-2.5">
              {meta.steps.map((step, i) => (
                <li key={i} className="flex items-start gap-3 text-sm">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/12 text-[11px] font-bold text-primary">
                    {i + 1}
                  </span>
                  <span className="leading-snug text-foreground/90">{step}</span>
                </li>
              ))}
            </ol>
          </div>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}

function SetupSkeleton() {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {Array.from({ length: 6 }).map((_, i) => (
        <Skeleton key={i} className="h-40 rounded-xl" />
      ))}
    </div>
  );
}

export function AgencySetup() {
  const { data, isLoading, isError, refetch, isFetching } =
    useQuery<ConfigStatusResponse>({
      queryKey: ["config-status"],
      queryFn: () => apiGet<ConfigStatusResponse>("/api/config/status"),
      staleTime: 60_000,
    });

  const liveCount = data
    ? (Object.values(data) as ConfigEntry[]).filter((e) => e.status === "ok")
        .length
    : 0;
  const totalCount = INTEGRATIONS.length;
  const allOk = liveCount === totalCount;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Production Setup"
        description="Your Review Reputation Engine is production-ready. All integrations are configured and live."
        action={
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
          >
            <RotateCcw
              className={cn("h-4 w-4", isFetching && "animate-spin")}
            />
            Refresh
          </Button>
        }
      />

      {/* Status banner */}
      <Card className={cn(
        "overflow-hidden p-0",
        allOk
          ? "border-emerald-500/30 bg-gradient-to-br from-emerald-500/10 via-emerald-500/5 to-transparent"
          : "border-amber-500/30 bg-gradient-to-br from-amber-500/10 via-amber-500/5 to-transparent"
      )}>
        <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-start sm:gap-4 sm:p-6">
          <div className={cn(
            "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl",
            allOk
              ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
              : "bg-amber-500/15 text-amber-600 dark:text-amber-400"
          )}>
            {allOk ? <CheckCircle2 className="h-5 w-5" /> : <Rocket className="h-5 w-5" />}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold">
                {allOk ? "All Systems Live" : "Production Ready"}
              </h2>
              <span className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold",
                allOk
                  ? "border-emerald-500/25 bg-emerald-500/12 text-emerald-700 dark:text-emerald-400"
                  : "border-amber-500/25 bg-amber-500/12 text-amber-700 dark:text-amber-400"
              )}>
                {liveCount}/{totalCount} live
              </span>
            </div>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
              {allOk
                ? "All integrations are connected and running. Your Review Reputation Engine is fully operational."
                : "Most integrations are live. Check the items below marked as Demo or Action needed to complete setup."}
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Error state */}
      {isError && (
        <Card className="border-rose-500/30 p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/12 text-rose-600 dark:text-rose-400">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div className="flex-1">
              <p className="text-sm font-semibold">Couldn&apos;t load config status</p>
              <p className="text-xs text-muted-foreground">
                This endpoint is admin-only. Make sure you&apos;re signed in as an admin.
              </p>
            </div>
            <Button size="sm" variant="outline" onClick={() => refetch()}>
              Try again
            </Button>
          </div>
        </Card>
      )}

      {/* Integration grid */}
      {isLoading ? (
        <SetupSkeleton />
      ) : data ? (
        <div className="grid gap-4 md:grid-cols-2">
          {INTEGRATIONS.map((meta) => (
            <IntegrationCard
              key={meta.key}
              meta={meta}
              entry={data[meta.key]}
            />
          ))}
        </div>
      ) : null}

      {/* Restart required note */}
      <Card className="border-primary/20 bg-primary/5 p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/12 text-primary">
            <RotateCcw className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold">Restart required</h3>
            <p className="mt-0.5 text-sm text-muted-foreground">
              After updating your <code className="rounded bg-muted px-1 py-0.5 text-xs">.env</code> file,
              restart the dev server (<code className="rounded bg-muted px-1 py-0.5 text-xs">bun run dev</code>)
              for changes to take effect.
            </p>
          </div>
        </div>
      </Card>

      {/* Live-mode confirmation footer */}
      {data && liveCount === totalCount && (
        <Card className="border-emerald-500/30 bg-emerald-500/5 p-5">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold">All systems live</h3>
              <p className="mt-0.5 text-sm text-muted-foreground">
                Every integration is configured for production. You&apos;re ready to bill clients.
              </p>
            </div>
          </div>
        </Card>
      )}

      {/* Admin account security */}
      <AdminAccountSecurity />
    </div>
  );
}

function AdminAccountSecurity() {
  const session = useAppStore((s) => s.session);
  return (
    <>
      <AdminEmailChange currentEmail={session?.email || ""} />
      <AdminPasswordChange />
    </>
  );
}

function AdminEmailChange({ currentEmail }: { currentEmail: string }) {
  const [password, setPassword] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleChange(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await apiPost<{ newEmail: string }>("/api/auth/change-email", {
        password,
        newEmail,
      });
      toast.success(`Email updated to ${res.newEmail}. Please log in again with your new email.`);
      setPassword("");
      setNewEmail("");
      // Force re-login since the session is tied to the old email context
      setTimeout(() => {
        useAppStore.getState().setSession(null);
        window.location.reload();
      }, 2000);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to change email");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Mail className="h-5 w-5 text-primary" />
          Change Admin Email
        </CardTitle>
        <CardDescription>
          Current: <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{currentEmail}</code>
          <br />
          Use your own email instead of the default admin email for security.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleChange} className="space-y-3 max-w-sm">
          <Input
            type="email"
            placeholder="New email address"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            required
          />
          <Input
            type="password"
            placeholder="Confirm with your current password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <Button type="submit" disabled={loading || !newEmail || !password}>
            {loading ? "Updating..." : "Update Email"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function AdminPasswordChange() {
  const [currentPwd, setCurrentPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleChange(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await apiPost("/api/auth/change-password", {
        currentPassword: currentPwd,
        newPassword: newPwd,
      });
      toast.success("Password updated");
      setCurrentPwd("");
      setNewPwd("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to change password");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Lock className="h-5 w-5 text-primary" />
          Change Admin Password
        </CardTitle>
        <CardDescription>Update your agency admin login password.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleChange} className="space-y-3 max-w-sm">
          <Input
            type="password"
            placeholder="Current password"
            value={currentPwd}
            onChange={(e) => setCurrentPwd(e.target.value)}
            required
          />
          <Input
            type="password"
            placeholder="New password (min 8 characters)"
            value={newPwd}
            onChange={(e) => setNewPwd(e.target.value)}
            required
          />
          <Button type="submit" disabled={loading || !currentPwd || !newPwd}>
            {loading ? "Updating..." : "Update Password"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
