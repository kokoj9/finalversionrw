"use client";
// Agency clients CRM: searchable table, create dialog with login reveal,
// pause/activate, delete with confirm.
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Plus,
  Search,
  MoreHorizontal,
  Eye,
  Pause,
  Play,
  Trash2,
  Users,
  Copy,
  Check,
} from "lucide-react";
import { apiGet, apiPost, apiPatch, apiDelete, ApiError } from "@/lib/api-client";
import type { Client, ClientPlan, ClientStatus, CrmType } from "@/lib/types";
import { useAppStore } from "@/lib/store";
import {
  PageHeader,
  InitialsAvatar,
  StatusPill,
  StarRating,
  EmptyState,
} from "@/components/shared";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { formatCurrency, formatNumber } from "@/lib/format";

const INDUSTRIES = [
  "Dental",
  "Restaurant",
  "HVAC",
  "MedSpa",
  "Auto",
  "Real Estate",
  "Other",
];
const PLANS: ClientPlan[] = ["STARTER", "GROWTH", "SCALE"];
const PLAN_FEE: Record<ClientPlan, number> = {
  STARTER: 150,
  GROWTH: 300,
  SCALE: 600,
};
const CRM_TYPES: { value: CrmType; label: string }[] = [
  { value: "JOBBER", label: "Jobber" },
  { value: "HOUSECALL_PRO", label: "Housecall Pro" },
  { value: "GHL", label: "GoHighLevel" },
  { value: "OTHER", label: "Other" },
];
const CRM_BADGE: Record<CrmType, { label: string; cls: string }> = {
  JOBBER: {
    label: "Jobber",
    cls: "bg-teal-500/12 text-teal-700 dark:text-teal-400 border-teal-500/25",
  },
  HOUSECALL_PRO: {
    label: "Housecall Pro",
    cls: "bg-violet-500/12 text-violet-700 dark:text-violet-400 border-violet-500/25",
  },
  GHL: {
    label: "GoHighLevel",
    cls: "bg-amber-500/12 text-amber-700 dark:text-amber-400 border-amber-500/25",
  },
  OTHER: {
    label: "Other",
    cls: "bg-muted text-muted-foreground border-border",
  },
};

interface CreatedClient extends Client {
  clientLoginEmail: string;
  clientLoginPassword: string;
}

export function AgencyClients() {
  const setAgencyView = useAppStore((s) => s.setAgencyView);
  const setSelectedClient = useAppStore((s) => s.setSelectedClient);
  const qc = useQueryClient();

  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Client | null>(null);
  const [createdLogin, setCreatedLogin] = useState<{
    email: string;
    password: string;
    name: string;
  } | null>(null);
  const [copied, setCopied] = useState<"email" | "password" | null>(null);

  // Create form state
  const [form, setForm] = useState({
    businessName: "",
    industry: "Dental",
    contactName: "",
    googleProfileUrl: "",
    googleBusinessId: "",
    serviceProvided: "",
    crmType: "OTHER" as CrmType,
    twilioNumber: "",
    plan: "STARTER" as ClientPlan,
    monthlyFee: PLAN_FEE.STARTER,
  });

  const { data: clients, isLoading } = useQuery<Client[]>({
    queryKey: ["clients"],
    queryFn: () => apiGet<Client[]>("/api/clients"),
  });

  const createMutation = useMutation({
    mutationFn: (body: typeof form) =>
      apiPost<CreatedClient>("/api/clients", body),
    onSuccess: (c) => {
      qc.invalidateQueries({ queryKey: ["clients"] });
      qc.invalidateQueries({ queryKey: ["agency-stats"] });
      toast.success(`${c.businessName} added to portfolio`);
      setCreateOpen(false);
      setCreatedLogin({
        email: c.clientLoginEmail,
        password: c.clientLoginPassword,
        name: c.businessName,
      });
      setForm({
        businessName: "",
        industry: "Dental",
        contactName: "",
        googleProfileUrl: "",
        googleBusinessId: "",
        serviceProvided: "",
        crmType: "OTHER",
        twilioNumber: "",
        plan: "STARTER",
        monthlyFee: PLAN_FEE.STARTER,
      });
    },
    onError: (e) => {
      toast.error(e instanceof ApiError ? e.message : "Failed to create client");
    },
  });

  const patchMutation = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Partial<Client> }) =>
      apiPatch<Client>(`/api/clients/${id}`, patch),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["clients"] });
      qc.invalidateQueries({ queryKey: ["agency-stats"] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : "Update failed"),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiDelete(`/api/clients/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["clients"] });
      qc.invalidateQueries({ queryKey: ["agency-stats"] });
      toast.success("Client removed");
      setDeleteTarget(null);
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : "Delete failed"),
  });

  function submitCreate() {
    if (!form.businessName || !form.contactName || !form.googleProfileUrl || !form.twilioNumber) {
      toast.error("Please fill all required fields");
      return;
    }
    createMutation.mutate(form);
  }

  function openDetail(c: Client) {
    setSelectedClient(c);
    setAgencyView("agency-client-detail");
  }

  function copy(text: string, kind: "email" | "password") {
    navigator.clipboard?.writeText(text);
    setCopied(kind);
    setTimeout(() => setCopied(null), 1500);
  }

  const filtered = (clients ?? []).filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      c.businessName.toLowerCase().includes(q) ||
      c.industry.toLowerCase().includes(q) ||
      c.contactName.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Clients"
        description="Every business in your portfolio. Add, manage, and pause accounts."
        action={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            Add Client
          </Button>
        }
      />

      <Card className="p-0">
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, industry, contact..."
              className="pl-9"
            />
          </div>
          <p className="text-xs text-muted-foreground">
            {formatNumber(filtered.length)} of {formatNumber(clients?.length ?? 0)} clients
          </p>
        </div>

        {isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full rounded-lg" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-4">
            <EmptyState
              icon={Users}
              title={search ? "No matches" : "No clients yet"}
              description={
                search
                  ? "Try a different search term, or clear the filter."
                  : "Add your first client to start generating reviews and tracking reputation."
              }
              action={
                !search ? (
                  <Button onClick={() => setCreateOpen(true)}>
                    <Plus className="h-4 w-4" />
                    Add Client
                  </Button>
                ) : undefined
              }
            />
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Business</TableHead>
                <TableHead className="hidden md:table-cell">CRM</TableHead>
                <TableHead className="hidden lg:table-cell">Webhook</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead>Avg Rating</TableHead>
                <TableHead className="hidden sm:table-cell">Reviews / mo</TableHead>
                <TableHead className="hidden md:table-cell">MRR</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="pr-4 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((c) => (
                <TableRow
                  key={c.id}
                  className="cursor-pointer"
                  onClick={() => openDetail(c)}
                >
                  <TableCell className="pl-4">
                    <div className="flex items-center gap-3">
                      <InitialsAvatar
                        initials={c.businessName.slice(0, 2).toUpperCase()}
                        name={c.businessName}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="truncate font-medium">{c.businessName}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {c.industry} - {c.contactName}
                        </p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    <span
                      className={cn(
                        "inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium",
                        CRM_BADGE[c.crmType].cls
                      )}
                    >
                      {CRM_BADGE[c.crmType].label}
                    </span>
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">
                    <span className="inline-flex items-center gap-1.5 text-xs">
                      <span
                        className={cn(
                          "h-2 w-2 rounded-full",
                          c.webhookConnected
                            ? "bg-emerald-500"
                            : "bg-muted-foreground/40"
                        )}
                      />
                      <span
                        className={
                          c.webhookConnected
                            ? "font-medium text-emerald-700 dark:text-emerald-400"
                            : "text-muted-foreground"
                        }
                      >
                        {c.webhookConnected ? "Connected" : "Not connected"}
                      </span>
                    </span>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="font-medium">
                      {c.plan}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <StarRating rating={c.avgRating} size="sm" showNumber />
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <span className="tabular-nums">{c.reviewsThisMonth}</span>
                  </TableCell>
                  <TableCell className="hidden md:table-cell font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {formatCurrency(c.monthlyFee)}
                  </TableCell>
                  <TableCell>
                    <StatusPill status={c.status} />
                  </TableCell>
                  <TableCell className="pr-4 text-right" onClick={(e) => e.stopPropagation()}>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => openDetail(c)}>
                          <Eye className="mr-2 h-4 w-4" />
                          View Details
                        </DropdownMenuItem>
                        {c.status === "ACTIVE" ? (
                          <DropdownMenuItem
                            onClick={() =>
                              patchMutation.mutate({
                                id: c.id,
                                patch: { status: "PAUSED" as ClientStatus },
                              })
                            }
                          >
                            <Pause className="mr-2 h-4 w-4" />
                            Pause Account
                          </DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem
                            onClick={() =>
                              patchMutation.mutate({
                                id: c.id,
                                patch: { status: "ACTIVE" as ClientStatus },
                              })
                            }
                          >
                            <Play className="mr-2 h-4 w-4" />
                            Activate Account
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          className="text-rose-600 focus:text-rose-600"
                          onClick={() => setDeleteTarget(c)}
                        >
                          <Trash2 className="mr-2 h-4 w-4" />
                          Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      {/* Create dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Add New Client</DialogTitle>
            <DialogDescription>
              Onboard a new business. A client login is generated automatically.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="biz">Business Name *</Label>
              <Input
                id="biz"
                value={form.businessName}
                onChange={(e) => setForm({ ...form, businessName: e.target.value })}
                placeholder="BrightSmile Dental"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2">
                <Label htmlFor="industry">Industry *</Label>
                <Select
                  value={form.industry}
                  onValueChange={(v) => setForm({ ...form, industry: v })}
                >
                  <SelectTrigger id="industry" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {INDUSTRIES.map((i) => (
                      <SelectItem key={i} value={i}>
                        {i}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="contact">Contact Name *</Label>
                <Input
                  id="contact"
                  value={form.contactName}
                  onChange={(e) => setForm({ ...form, contactName: e.target.value })}
                  placeholder="Dr. Sarah Lee"
                />
              </div>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="google">Google Business Profile URL *</Label>
              <Input
                id="google"
                value={form.googleProfileUrl}
                onChange={(e) => setForm({ ...form, googleProfileUrl: e.target.value })}
                placeholder="https://g.co/brightsmile"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="googleBid">
                Google Business Profile ID{" "}
                <span className="text-xs text-muted-foreground">(optional)</span>
              </Label>
              <Input
                id="googleBid"
                value={form.googleBusinessId}
                onChange={(e) => setForm({ ...form, googleBusinessId: e.target.value })}
                placeholder="0x8085..."
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="service">Service Provided</Label>
              <Input
                id="service"
                value={form.serviceProvided}
                onChange={(e) => setForm({ ...form, serviceProvided: e.target.value })}
                placeholder="dental cleanings, HVAC repair..."
              />
              <p className="text-xs text-muted-foreground">
                Used to make AI review replies SEO-friendly and specific to what you do.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2">
                <Label htmlFor="crm">CRM Type</Label>
                <Select
                  value={form.crmType}
                  onValueChange={(v) => setForm({ ...form, crmType: v as CrmType })}
                >
                  <SelectTrigger id="crm" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CRM_TYPES.map((t) => (
                      <SelectItem key={t.value} value={t.value}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="twilio">Twilio Number *</Label>
                <Input
                  id="twilio"
                  value={form.twilioNumber}
                  onChange={(e) => setForm({ ...form, twilioNumber: e.target.value })}
                  placeholder="+14155550142"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2">
                <Label htmlFor="plan">Plan</Label>
                <Select
                  value={form.plan}
                  onValueChange={(v) =>
                    setForm({
                      ...form,
                      plan: v as ClientPlan,
                      monthlyFee: PLAN_FEE[v as ClientPlan],
                    })
                  }
                >
                  <SelectTrigger id="plan" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PLANS.map((p) => (
                      <SelectItem key={p} value={p}>
                        {p} - {formatCurrency(PLAN_FEE[p])}/mo
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="fee">Monthly Fee ($)</Label>
                <Input
                  id="fee"
                  type="number"
                  value={form.monthlyFee}
                  onChange={(e) =>
                    setForm({ ...form, monthlyFee: Number(e.target.value) })
                  }
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button onClick={submitCreate} disabled={createMutation.isPending}>
              {createMutation.isPending ? "Creating..." : "Create Client"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Login reveal dialog */}
      <Dialog open={!!createdLogin} onOpenChange={(o) => !o && setCreatedLogin(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Client Login Created</DialogTitle>
            <DialogDescription>
              Share these credentials with {createdLogin?.name}. The password is
              the default for every client account and can be reset later.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="rounded-lg border border-border bg-muted/40 p-3">
              <p className="text-xs font-medium text-muted-foreground">Email</p>
              <div className="mt-1 flex items-center justify-between gap-2">
                <code className="text-sm">{createdLogin?.email}</code>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  onClick={() => copy(createdLogin?.email ?? "", "email")}
                >
                  {copied === "email" ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </Button>
              </div>
            </div>
            <div className="rounded-lg border border-border bg-muted/40 p-3">
              <p className="text-xs font-medium text-muted-foreground">Password</p>
              <div className="mt-1 flex items-center justify-between gap-2">
                <code className="text-sm">{createdLogin?.password}</code>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  onClick={() => copy(createdLogin?.password ?? "", "password")}
                >
                  {copied === "password" ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </Button>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button onClick={() => setCreatedLogin(null)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirm */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {deleteTarget?.businessName}?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the client, their contacts, campaigns, reviews,
              and activity. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
            >
              Delete Client
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
