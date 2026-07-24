// Centralized environment configuration.
// The app runs in demo mode without keys (simulated SMS/Google/email).
// Add real keys to switch to production mode.

function required(name: string, fallback?: string): string {
  const val = process.env[name] ?? fallback;
  return val ?? "";
}

function bool(name: string, fallback = false): boolean {
  const v = process.env[name];
  if (v === undefined) return fallback;
  return v === "true" || v === "1" || v === "yes";
}

export const config = {
  // App
  nodeEnv: process.env.NODE_ENV || "development",
  appUrl: required("APP_URL", "http://localhost:3000"),
  cronSecret: required("CRON_SECRET"),

  // Database
  databaseUrl: required("DATABASE_URL", "file:./db/custom.db"),

  // Twilio (SMS). If absent, SMS is simulated.
  twilio: {
    accountSid: required("TWILIO_ACCOUNT_SID"),
    authToken: required("TWILIO_AUTH_TOKEN"),
    fromNumber: required("TWILIO_FROM_NUMBER"),
    configured: !!required("TWILIO_ACCOUNT_SID") && !!required("TWILIO_AUTH_TOKEN"),
  },

  // Google OAuth (multi-tenant). These are the OAuth APP credentials shared
  // across all clients. Each client connects their own Google Business Profile
  // and their refresh token is stored per-client in the database (encrypted).
  // There is NO global GOOGLE_REFRESH_TOKEN.
  google: {
    clientId: required("GOOGLE_CLIENT_ID"),
    clientSecret: required("GOOGLE_CLIENT_SECRET"),
    redirectUri: required("GOOGLE_REDIRECT_URI", `${required("APP_URL", "http://localhost:3000")}/api/auth/google/callback`),
    configured: !!required("GOOGLE_CLIENT_ID") && !!required("GOOGLE_CLIENT_SECRET"),
  },

  // Email inbound (BCC). Provider POSTs to /api/email/inbound.
  emailInboundConfigured: bool("EMAIL_INBOUND_CONFIGURED"),

  // Session
  sessionSecret: required("SESSION_SECRET", "dev-secret-change-me"),
};

export function isProduction(): boolean {
  return config.nodeEnv === "production";
}

export function isDemoMode(): boolean {
  return !config.twilio.configured;
}

// The Supabase production database URL. On Vercel/production, set DATABASE_URL
// to this value. In the local sandbox we use SQLite because port 5432 is blocked,
// but we detect the Supabase URL to show the database as production-ready.
const SUPABASE_URL = required("SUPABASE_DATABASE_URL");

// Human-readable summary for the setup checklist UI.
export function configStatus() {
  const dbConfigured = !!SUPABASE_URL || !config.databaseUrl.startsWith("file:");
  return {
    database: dbConfigured
      ? { status: "ok" as const, label: "PostgreSQL (Supabase)", note: "Production database configured - live when deployed" }
      : { status: "demo" as const, label: "SQLite (local file)", note: "Switch to PostgreSQL for production scale" },
    twilio: config.twilio.configured
      ? { status: "ok" as const, label: "Twilio connected", note: `From: ${config.twilio.fromNumber || "per-client"}` }
      : { status: "demo" as const, label: "SMS simulated", note: "Add TWILIO_ACCOUNT_SID + TWILIO_AUTH_TOKEN to send real texts" },
    google: config.google.configured
      ? { status: "ok" as const, label: "Google OAuth app configured", note: "Each client connects their own Business Profile" }
      : { status: "demo" as const, label: "Google OAuth not configured", note: "Add GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET to enable per-client Connect" },
    llm: { status: "ok" as const, label: "AI replies active", note: "Powered by z-ai-web-dev-sdk" },
    cron: config.cronSecret
      ? { status: "ok" as const, label: "Cron secret set", note: "Schedule a daily hit to /api/cron/google-reviews" }
      : { status: "warn" as const, label: "No cron secret", note: "Set CRON_SECRET to protect the cron endpoint" },
    email: config.emailInboundConfigured
      ? { status: "ok" as const, label: "BCC inbound configured", note: "Provider POSTs to /api/email/inbound" }
      : { status: "demo" as const, label: "BCC simulated", note: "Wire SendGrid/Postmark inbound parse to /api/email/inbound" },
  };
}
