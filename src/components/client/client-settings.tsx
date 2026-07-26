"use client";
// Client Settings - business profile (read-only), plan & billing,
// notification preferences, and account / sign out.
import { useState } from "react";
import {
  Building2,
  User,
  Globe,
  Phone,
  CreditCard,
  Bell,
  ShieldAlert,
  Check,
  LogOut,
  Info,
  Mail,
  Copy,
  Lock,
  type LucideIcon,
} from "lucide-react";
import { useAppStore } from "@/lib/store";
import { apiPost } from "@/lib/api-client";
import { PageHeader } from "@/components/shared";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency, formatPhone } from "@/lib/format";
import { toast } from "sonner";
import type { ClientPlan } from "@/lib/types";

const PLAN_LABEL: Record<ClientPlan, string> = {
  STARTER: "Starter",
  GROWTH: "Growth",
  SCALE: "Scale",
};

const PLAN_FEATURES: Record<ClientPlan, string[]> = {
  STARTER: [
    "Up to 200 SMS sends per month",
    "Smart Router link + QR code",
    "AI-drafted review replies",
    "Monthly performance email",
  ],
  GROWTH: [
    "Up to 1,000 SMS sends per month",
    "Smart Router link + QR code",
    "AI-drafted review replies",
    "Weekly performance email",
    "Priority email support",
  ],
  SCALE: [
    "Unlimited SMS sends",
    "Smart Router link + QR code",
    "AI-drafted review replies",
    "Daily performance email",
    "Dedicated account manager",
    "Custom review funnels",
  ],
};

export function ClientSettings() {
  const selectedClient = useAppStore((s) => s.selectedClient);
  const setSession = useAppStore((s) => s.setSession);
  const setSelectedClient = useAppStore((s) => s.setSelectedClient);
  const setPortal = useAppStore((s) => s.setPortal);

  const [notifications, setNotifications] = useState({
    newReview: true,
    optOut: false,
    weeklySummary: true,
  });
  const [currentPwd, setCurrentPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [changingPwd, setChangingPwd] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [emailPwd, setEmailPwd] = useState("");
  const [changingEmail, setChangingEmail] = useState(false);

  async function handleChangePassword() {
    setChangingPwd(true);
    try {
      await apiPost("/api/auth/change-password", {
        currentPassword: currentPwd,
        newPassword: newPwd,
      });
      toast.success("Password updated successfully");
      setCurrentPwd("");
      setNewPwd("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to change password");
    } finally {
      setChangingPwd(false);
    }
  }

  async function handleChangeEmail() {
    setChangingEmail(true);
    try {
      const res = await apiPost<{ newEmail: string }>("/api/auth/change-email", {
        password: emailPwd,
        newEmail,
      });
      toast.success(`Email updated to ${res.newEmail}. Please log in again.`);
      setNewEmail("");
      setEmailPwd("");
      setTimeout(() => {
        setSession(null);
        setPortal("agency");
        window.location.reload();
      }, 2000);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to change email");
    } finally {
      setChangingEmail(false);
    }
  }

  const bccEmail = selectedClient?.bccEmail ?? null;

  if (!selectedClient) {
    return <SettingsSkeleton />;
  }

  const plan = selectedClient.plan;
  const monthlyFee = selectedClient.monthlyFee;
  const now = new Date();
  const nextBilling = new Date(now.getFullYear(), now.getMonth() + 1, 1);

  async function signOut() {
    try {
      await apiPost("/api/auth/logout");
    } catch {
      /* ignore */
    }
    setSession(null);
    setSelectedClient(null);
    setPortal("agency");
    toast.success("Signed out");
  }

  async function copyBcc() {
    if (!bccEmail) return;
    try {
      await navigator.clipboard.writeText(bccEmail);
      toast.success("BCC address copied", {
        description: bccEmail,
      });
    } catch {
      toast.error("Couldn't copy", {
        description: "Copy the address manually from the field above.",
      });
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Manage your business profile, plan, and notification preferences."
      />

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Business Profile */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-primary" />
              Business Profile
            </CardTitle>
            <CardDescription>
              Managed by your agency. Contact them to update.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <ProfileRow
              icon={Building2}
              label="Business name"
              value={selectedClient.businessName}
            />
            <ProfileRow
              icon={Globe}
              label="Industry"
              value={selectedClient.industry}
            />
            <ProfileRow
              icon={User}
              label="Contact name"
              value={selectedClient.contactName}
            />
            <ProfileRow
              icon={Globe}
              label="Google profile URL"
              value={
                <a
                  href={selectedClient.googleProfileUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="break-all text-primary underline-offset-4 hover:underline"
                >
                  {selectedClient.googleProfileUrl}
                </a>
              }
            />
            <ProfileRow
              icon={Phone}
              label="Twilio number"
              value={formatPhone(selectedClient.twilioNumber)}
            />
            <div className="flex items-start gap-2 rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <p>
                These details are configured by your account manager. Reach out
                to your agency to update business name, contact, or Google
                profile.
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Plan & Billing */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CreditCard className="h-5 w-5 text-primary" />
              Plan &amp; Billing
            </CardTitle>
            <CardDescription>Your current subscription.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/30 p-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-lg font-bold">{PLAN_LABEL[plan]}</p>
                  <Badge className="bg-primary/15 text-primary">{plan}</Badge>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  {formatCurrency(monthlyFee)} / month
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-xs text-muted-foreground">Next billing</p>
                <p className="text-sm font-medium">
                  {nextBilling.toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </p>
              </div>
            </div>

            <div>
              <p className="mb-2 text-sm font-medium">Plan includes:</p>
              <ul className="space-y-1.5">
                {PLAN_FEATURES[plan].map((f) => (
                  <li key={f} className="flex items-start gap-2 text-sm">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <span className="text-foreground/90">{f}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex items-start gap-2 rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <p>
                To upgrade, downgrade, or change billing details, contact your
                agency. They handle all plan changes on your behalf.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* BCC Email - invoice automation hook */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Mail className="h-5 w-5 text-primary" />
            BCC Email for Invoices
          </CardTitle>
          <CardDescription>
            BCC this address when sending a final invoice to automatically ask
            for a review.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {bccEmail ? (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <Input
                value={bccEmail}
                readOnly
                className="font-mono text-sm"
                aria-label="BCC email address"
              />
              <Button
                variant="outline"
                onClick={copyBcc}
                className="shrink-0 sm:w-auto"
              >
                <Copy className="h-4 w-4" />
                Copy to Clipboard
              </Button>
            </div>
          ) : (
            <div className="flex items-start gap-2 rounded-lg bg-muted/60 p-3 text-sm text-muted-foreground">
              <Info className="mt-0.5 h-4 w-4 shrink-0" />
              <p>
                Your agency is setting up your BCC email. Check back soon, or
                reach out to your account manager.
              </p>
            </div>
          )}
          <div className="flex items-start gap-2 rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <p>
              When you BCC this address on a final invoice, RepEngine
              automatically texts that customer a polite review request. No
              extra steps on your end.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Notification Preferences */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Bell className="h-5 w-5 text-primary" />
            Notification Preferences
          </CardTitle>
          <CardDescription>
            Choose when RepEngine should email you.
          </CardDescription>
        </CardHeader>
        <CardContent className="divide-y divide-border">
          <NotificationRow
            title="New review arrives"
            description="Get an email the moment a customer posts a new review."
            checked={notifications.newReview}
            onChecked={(v) =>
              setNotifications((n) => ({ ...n, newReview: v }))
            }
          />
          <NotificationRow
            title="Customer opts out"
            description="Be notified when a contact replies STOP to opt out of SMS."
            checked={notifications.optOut}
            onChecked={(v) => setNotifications((n) => ({ ...n, optOut: v }))}
          />
          <NotificationRow
            title="Weekly performance summary"
            description="A Monday morning email with your reviews, rating, and pending replies."
            checked={notifications.weeklySummary}
            onChecked={(v) =>
              setNotifications((n) => ({ ...n, weeklySummary: v }))
            }
          />
        </CardContent>
      </Card>

      {/* Change Email */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Mail className="h-5 w-5 text-primary" />
            Change Email
          </CardTitle>
          <CardDescription>Update your login email address.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3 max-w-sm">
            <Input
              type="email"
              placeholder="New email address"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
            />
            <Input
              type="password"
              placeholder="Confirm with your current password"
              value={emailPwd}
              onChange={(e) => setEmailPwd(e.target.value)}
            />
            <Button
              onClick={handleChangeEmail}
              disabled={changingEmail || !newEmail || !emailPwd}
            >
              {changingEmail ? "Updating..." : "Update Email"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Change Password */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Lock className="h-5 w-5 text-primary" />
            Change Password
          </CardTitle>
          <CardDescription>Update your login password.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3 max-w-sm">
            <Input
              type="password"
              placeholder="Current password"
              value={currentPwd}
              onChange={(e) => setCurrentPwd(e.target.value)}
            />
            <Input
              type="password"
              placeholder="New password (min 8 characters)"
              value={newPwd}
              onChange={(e) => setNewPwd(e.target.value)}
            />
            <Button
              onClick={handleChangePassword}
              disabled={changingPwd || !currentPwd || !newPwd}
            >
              {changingPwd ? "Updating..." : "Update Password"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Account */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-primary" />
            Account
          </CardTitle>
          <CardDescription>Session and access.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
            <p className="text-sm text-muted-foreground">
              You can also sign out from your profile menu at the top right.
            </p>
            <Button variant="outline" onClick={signOut}>
              <LogOut className="h-4 w-4" />
              Sign out
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function ProfileRow({
  icon: Icon,
  label,
  value,
}: {
  icon: LucideIcon;
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Icon className="h-4 w-4 shrink-0" />
        {label}
      </div>
      <div className="min-w-0 text-right text-sm font-medium">{value}</div>
    </div>
  );
}

function NotificationRow({
  title,
  description,
  checked,
  onChecked,
}: {
  title: string;
  description: string;
  checked: boolean;
  onChecked: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <p className="text-sm font-medium">{title}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
      </div>
      <Switch checked={checked} onCheckedChange={onChecked} />
    </div>
  );
}

function SettingsSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-16 w-full rounded-xl" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-96 rounded-xl" />
        <Skeleton className="h-96 rounded-xl" />
      </div>
      <Skeleton className="h-64 rounded-xl" />
      <Skeleton className="h-40 rounded-xl" />
    </div>
  );
}
