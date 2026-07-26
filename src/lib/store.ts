// Client-side UI store (Zustand). Holds the active role portal, the
// logged-in session, and the currently selected agency view/client.
import { create } from "zustand";
import type { SessionUser, Client } from "@/lib/types";

export type PortalRole = "agency" | "client";

export type AgencyView =
  | "agency-dashboard"
  | "agency-clients"
  | "agency-client-detail"
  | "agency-campaigns"
  | "agency-reviews"
  | "agency-activity"
  | "agency-setup";

export type ClientView =
  | "client-dashboard"
  | "client-reviews"
  | "client-smart-router"
  | "client-settings";

interface AppState {
  // session
  session: SessionUser | null;
  hydrated: boolean;
  setSession: (s: SessionUser | null) => void;
  setHydrated: (b: boolean) => void;

  // portal switching (for the demo, both portals live on /)
  portal: PortalRole;
  setPortal: (p: PortalRole) => void;

  // agency
  agencyView: AgencyView;
  setAgencyView: (v: AgencyView) => void;
  selectedClient: Client | null;
  setSelectedClient: (c: Client | null) => void;

  // client
  clientView: ClientView;
  setClientView: (v: ClientView) => void;

  // mobile sidebar toggle
  sidebarOpen: boolean;
  setSidebarOpen: (b: boolean) => void;
}

export const useAppStore = create<AppState>((set) => ({
  session: null,
  hydrated: false,
  setSession: (s) => set({ session: s }),
  setHydrated: (b) => set({ hydrated: b }),

  portal: "agency",
  setPortal: (p) =>
    set({
      portal: p,
      agencyView: p === "agency" ? "agency-dashboard" : "agency-dashboard",
      clientView: p === "client" ? "client-dashboard" : "client-dashboard",
    }),

  agencyView: "agency-dashboard",
  setAgencyView: (v) => set({ agencyView: v }),
  selectedClient: null,
  setSelectedClient: (c) => set({ selectedClient: c }),

  clientView: "client-dashboard",
  setClientView: (v) => set({ clientView: v }),

  sidebarOpen: false,
  setSidebarOpen: (b) => set({ sidebarOpen: b }),
}));
