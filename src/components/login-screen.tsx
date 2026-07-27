"use client";
// Login screen. Two roles: Agency Admin and Client. Demo credential quick-fill.
import { useState } from "react";
import { useAppStore } from "@/lib/store";
import { apiPost } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Star, MessageSquare, Sparkles, ShieldCheck, Loader2, ArrowRight } from "lucide-react";
import type { SessionUser } from "@/lib/types";
import { toast } from "sonner";

const AGENCY_DEMO_EMAIL = "admin@repengine.com";
const CLIENT_DEMO_EMAIL = "owner@brightsmile.com";

export function LoginScreen() {
  const setSession = useAppStore((s) => s.setSession);
  const setPortal = useAppStore((s) => s.setPortal);
  const [role, setRole] = useState<"agency" | "client">("agency");
  const [email, setEmail] = useState(AGENCY_DEMO_EMAIL);
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  function switchRole(r: "agency" | "client") {
    setRole(r);
    if (r === "agency") {
      setEmail(AGENCY_DEMO_EMAIL);
    } else {
      setEmail(CLIENT_DEMO_EMAIL);
    }
    setPassword("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const session = await apiPost<SessionUser>("/api/auth/login", { email, password });
      setSession(session);
      setPortal(session.role === "ADMIN" ? "agency" : "client");
      toast.success(`Welcome back, ${session.name?.split(" ")[0] || session.email}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Left: brand panel */}
      <div className="relative hidden flex-col justify-between overflow-hidden bg-sidebar p-10 text-sidebar-foreground lg:flex">
        <div className="bg-grid pointer-events-none absolute inset-0 opacity-[0.06]" />
        <div className="relative">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-lg shadow-primary/30">
              <Star className="h-5 w-5 fill-primary-foreground" />
            </div>
            <div>
              <p className="text-lg font-bold tracking-tight">RepEngine</p>
              <p className="text-xs text-sidebar-foreground/60">Review Reputation Engine</p>
            </div>
          </div>
        </div>

        <div className="relative space-y-6">
          <h2 className="max-w-md text-3xl font-bold leading-tight tracking-tight">
            Turn happy customers into a steady stream of 5-star Google reviews.
          </h2>
          <p className="max-w-md text-sidebar-foreground/70">
            The all-in-one reputation engine for agencies. Launch SMS drip campaigns,
            auto-route feedback, and approve AI-written review replies in seconds.
          </p>
          <div className="grid max-w-md gap-3">
            {[
              { icon: MessageSquare, title: "SMS Drip Blaster", desc: "Queue thousands of asks at a safe 25/day throttle." },
              { icon: Sparkles, title: "AI Review Replies", desc: "Every review gets a professional, on-brand reply ready to approve." },
              { icon: ShieldCheck, title: "Smart Sentiment Routing", desc: "Happy customers to Google, unhappy ones to a private path." },
            ].map((f) => (
              <div key={f.title} className="flex items-start gap-3 rounded-xl bg-sidebar-accent/60 p-3.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                  <f.icon className="h-4.5 w-4.5" />
                </div>
                <div>
                  <p className="text-sm font-semibold">{f.title}</p>
                  <p className="text-xs text-sidebar-foreground/60">{f.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="relative text-xs text-sidebar-foreground/50">
          Trusted by agencies managing 500+ local businesses.
        </div>
      </div>

      {/* Right: login form */}
      <div className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          <div className="mb-6 flex items-center gap-2.5 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <Star className="h-4.5 w-4.5 fill-primary-foreground" />
            </div>
            <p className="text-lg font-bold tracking-tight">RepEngine</p>
          </div>

          <h1 className="text-2xl font-bold tracking-tight">Sign in to your dashboard</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Choose your portal and enter your credentials.
          </p>

          <div className="mt-6 grid grid-cols-2 gap-2 rounded-xl bg-muted p-1">
            <button
              type="button"
              onClick={() => switchRole("agency")}
              className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
                role === "agency" ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Agency Admin
            </button>
            <button
              type="button"
              onClick={() => switchRole("client")}
              className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
                role === "client" ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Business Client
            </button>
          </div>

          <Card className="mt-5">
            <CardContent className="pt-6">
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <Input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Your password"
                    required
                  />
                </div>
                <Button type="submit" className="w-full" disabled={loading}>
                  {loading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Signing in...
                    </>
                  ) : (
                    <>
                      Sign in to {role === "agency" ? "Agency" : "Client"} Portal
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </>
                  )}
                </Button>
              </form>

              <div className="mt-5 rounded-lg border border-dashed bg-muted/40 p-3 text-xs">
                <p className="font-semibold text-foreground">Demo access</p>
                {role === "agency" ? (
                  <div className="mt-1.5 space-y-1 text-muted-foreground">
                    <p>Email: <code className="rounded bg-background px-1 py-0.5">admin@repengine.com</code></p>
                    <p className="italic">Demo password: see prisma/seed.ts</p>
                  </div>
                ) : (
                  <div className="mt-1.5 space-y-1 text-muted-foreground">
                    <p>Email: <code className="rounded bg-background px-1 py-0.5">owner@brightsmile.com</code></p>
                    <p className="italic">Demo password: see prisma/seed.ts</p>
                    <p className="pt-1">Also: owner@emberoak.com, owner@northwind.com, owner@lumiere.com, owner@apexauto.com</p>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
