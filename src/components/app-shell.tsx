"use client";
// App shell: responsive sidebar + topbar + active view router.
// Portal (agency vs client) is determined by the session role.
import { useEffect } from "react";
import { useAppStore } from "@/lib/store";
import { apiGet, apiPost } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  Users,
  Send,
  Star,
  Activity as ActivityIcon,
  QrCode,
  Settings,
  Star as StarIcon,
  LogOut,
  Menu,
  Moon,
  Sun,
  Building2,
} from "lucide-react";
import { useTheme } from "next-themes";
import { toast } from "sonner";

import { AgencyDashboard } from "@/components/agency/agency-dashboard";
import { AgencyClients } from "@/components/agency/agency-clients";
import { AgencyClientDetail } from "@/components/agency/agency-client-detail";
import { AgencyCampaigns } from "@/components/agency/agency-campaigns";
import { AgencyReviews } from "@/components/agency/agency-reviews";
import { AgencyActivity } from "@/components/agency/agency-activity";
import { AgencySetup } from "@/components/agency/agency-setup";
import { ClientDashboard } from "@/components/client/client-dashboard";
import { ClientReviews } from "@/components/client/client-reviews";
import { ClientSmartRouter } from "@/components/client/client-smart-router";
import { ClientSettings } from "@/components/client/client-settings";
import type { Client } from "@/lib/types";

interface NavItem {
  id: string;
  label: string;
  icon: LucideIcon;
}

const AGENCY_NAV: NavItem[] = [
  { id: "agency-dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "agency-clients", label: "Clients", icon: Users },
  { id: "agency-campaigns", label: "Campaigns", icon: Send },
  { id: "agency-reviews", label: "Reviews", icon: Star },
  { id: "agency-activity", label: "Activity", icon: ActivityIcon },
  { id: "agency-setup", label: "Setup", icon: Settings },
];

const CLIENT_NAV: NavItem[] = [
  { id: "client-dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "client-reviews", label: "Reviews", icon: Star },
  { id: "client-smart-router", label: "Smart Router", icon: QrCode },
  { id: "client-settings", label: "Settings", icon: Settings },
];

function BrandMark() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-lg shadow-primary/30">
        <StarIcon className="h-4.5 w-4.5 fill-primary-foreground" />
      </div>
      <div className="leading-tight">
        <p className="text-sm font-bold tracking-tight">RepEngine</p>
        <p className="text-[10px] text-sidebar-foreground/50">Reputation Engine</p>
      </div>
    </div>
  );
}

function SidebarContent({
  nav,
  active,
  onSelect,
}: {
  nav: NavItem[];
  active: string;
  onSelect: (id: string) => void;
}) {
  const session = useAppStore((s) => s.session);
  const selectedClient = useAppStore((s) => s.selectedClient);
  return (
    <div className="flex h-full flex-col">
      <div className="px-5 py-5">
        <BrandMark />
      </div>
      <nav className="flex-1 space-y-1 px-3">
        <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-wider text-sidebar-foreground/40">
          {session?.role === "ADMIN" ? "Agency" : "Business"}
        </p>
        {nav.map((item) => {
          const isActive =
            active === item.id ||
            (item.id === "agency-clients" && active === "agency-client-detail");
          return (
            <button
              key={item.id}
              onClick={() => onSelect(item.id)}
              className={cn(
                "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition",
                isActive
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground"
              )}
            >
              <item.icon className="h-4.5 w-4.5" />
              {item.label}
              {item.id === "agency-reviews" && session?.role === "ADMIN" && (
                <span className="ml-auto rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                  Live
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {session?.role === "CLIENT" && selectedClient && (
        <div className="mx-3 mb-3 rounded-xl bg-sidebar-accent/60 p-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/15 text-primary">
              <Building2 className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-sidebar-foreground">
                {selectedClient.businessName}
              </p>
              <p className="truncate text-[11px] text-sidebar-foreground/50">
                {selectedClient.industry}
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="border-t border-sidebar-border p-3">
        <p className="px-3 text-[10px] text-sidebar-foreground/40">
          v1.0 - Production
        </p>
      </div>
    </div>
  );
}

export function AppShell() {
  const session = useAppStore((s) => s.session);
  const portal = useAppStore((s) => s.portal);
  const agencyView = useAppStore((s) => s.agencyView);
  const clientView = useAppStore((s) => s.clientView);
  const setAgencyView = useAppStore((s) => s.setAgencyView);
  const setClientView = useAppStore((s) => s.setClientView);
  const setSession = useAppStore((s) => s.setSession);
  const setPortal = useAppStore((s) => s.setPortal);
  const setSelectedClient = useAppStore((s) => s.setSelectedClient);
  const sidebarOpen = useAppStore((s) => s.sidebarOpen);
  const setSidebarOpen = useAppStore((s) => s.setSidebarOpen);
  const { theme, setTheme } = useTheme();

  const isAgency = portal === "agency";
  const nav = isAgency ? AGENCY_NAV : CLIENT_NAV;
  const activeView = isAgency ? agencyView : clientView;

  // Hydrate the client's business record on first client-portal load.
  useEffect(() => {
    if (session?.role === "CLIENT" && session.clientId) {
      apiGet<Client>(`/api/clients/${session.clientId}`)
        .then((c) => setSelectedClient(c))
        .catch(() => {});
    }
  }, [session, setSelectedClient]);

  function onSelect(id: string) {
    if (isAgency) {
      setAgencyView(id as typeof agencyView);
    } else {
      setClientView(id as typeof clientView);
    }
    setSidebarOpen(false);
  }

  async function logout() {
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

  const initials = session?.name
    ? session.name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase()
    : session?.email
      ? session.email.slice(0, 2).toUpperCase()
      : "??";

  function renderView() {
    if (isAgency) {
      switch (agencyView) {
        case "agency-dashboard":
          return <AgencyDashboard />;
        case "agency-clients":
          return <AgencyClients />;
        case "agency-client-detail":
          return <AgencyClientDetail />;
        case "agency-campaigns":
          return <AgencyCampaigns />;
        case "agency-reviews":
          return <AgencyReviews />;
        case "agency-activity":
          return <AgencyActivity />;
        case "agency-setup":
          return <AgencySetup />;
        default:
          return <AgencyDashboard />;
      }
    }
    switch (clientView) {
      case "client-dashboard":
        return <ClientDashboard />;
      case "client-reviews":
        return <ClientReviews />;
      case "client-smart-router":
        return <ClientSmartRouter />;
      case "client-settings":
        return <ClientSettings />;
      default:
        return <ClientDashboard />;
    }
  }

  const activeLabel = nav.find((n) => n.id === activeView || (n.id === "agency-clients" && activeView === "agency-client-detail"))?.label || "Dashboard";

  return (
    <div className="flex min-h-screen bg-background">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 bg-sidebar text-sidebar-foreground lg:flex lg:flex-col">
        <SidebarContent nav={nav} active={activeView} onSelect={onSelect} />
      </aside>

      {/* Mobile sidebar (sheet) */}
      <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
        <SheetContent side="left" className="w-72 bg-sidebar p-0 text-sidebar-foreground">
          <SheetHeader className="sr-only">
            <SheetTitle>Navigation</SheetTitle>
          </SheetHeader>
          <SidebarContent nav={nav} active={activeView} onSelect={onSelect} />
        </SheetContent>
      </Sheet>

      {/* Main column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar */}
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-background/80 px-4 backdrop-blur-md sm:px-6">
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            onClick={() => setSidebarOpen(true)}
          >
            <Menu className="h-5 w-5" />
          </Button>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold">{activeLabel}</h2>
            <p className="hidden text-xs text-muted-foreground sm:block">
              {isAgency ? "Agency Control Center" : "Business Owner Portal"}
            </p>
          </div>

          <div className="ml-auto flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              title="Toggle theme"
            >
              <Sun className="h-4.5 w-4.5 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
              <Moon className="absolute h-4.5 w-4.5 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 transition hover:bg-muted">
                  <Avatar className="h-8 w-8">
                    <AvatarFallback className="bg-primary/15 text-xs font-semibold text-primary">
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                  <span className="hidden text-sm font-medium sm:block">
                    {session?.name?.split(" ")[0]}
                  </span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>
                  <p className="text-sm font-semibold">{session?.name}</p>
                  <p className="truncate text-xs text-muted-foreground">{session?.email}</p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={logout} className="text-rose-600 focus:text-rose-600">
                  <LogOut className="mr-2 h-4 w-4" />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8">{renderView()}</main>

        {/* Footer (sticky) */}
        <footer className="mt-auto border-t border-border bg-background px-6 py-4">
          <div className="flex flex-col items-center justify-between gap-2 text-xs text-muted-foreground sm:flex-row">
            <p>RepEngine - Review Reputation Engine. Built for agencies.</p>
            <p className="flex items-center gap-1.5">
              <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" />
              All systems operational
            </p>
          </div>
        </footer>
      </div>
    </div>
  );
}
