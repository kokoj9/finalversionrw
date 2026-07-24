"use client";
// Single user-facing route. Hydrates the session on mount and renders either
// the login screen or the app shell (agency or client portal by role).
import { useEffect } from "react";
import { useAppStore } from "@/lib/store";
import { apiGet } from "@/lib/api-client";
import { LoginScreen } from "@/components/login-screen";
import { AppShell } from "@/components/app-shell";
import type { SessionUser } from "@/lib/types";

export default function Home() {
  const session = useAppStore((s) => s.session);
  const hydrated = useAppStore((s) => s.hydrated);
  const setSession = useAppStore((s) => s.setSession);
  const setHydrated = useAppStore((s) => s.setHydrated);
  const setPortal = useAppStore((s) => s.setPortal);

  useEffect(() => {
    apiGet<SessionUser>("/api/auth/me")
      .then((s) => {
        setSession(s);
        setPortal(s.role === "ADMIN" ? "agency" : "client");
      })
      .catch(() => setSession(null))
      .finally(() => setHydrated(true));
  }, [setSession, setHydrated, setPortal]);

  if (!hydrated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <div className="flex h-12 w-12 animate-pulse items-center justify-center rounded-2xl bg-primary/10">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
          <p className="text-sm text-muted-foreground">Loading RepEngine...</p>
        </div>
      </div>
    );
  }

  if (!session) return <LoginScreen />;
  return <AppShell />;
}
