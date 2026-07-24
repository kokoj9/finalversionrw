// Small helpers for API route handlers.
import { NextResponse } from "next/server";

export function ok(data: unknown, init?: ResponseInit) {
  return NextResponse.json(data, init);
}

export function bad(msg: string, status = 400) {
  return NextResponse.json({ error: msg }, { status });
}

export function unauthorized() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

/**
 * Strip sensitive fields (like googleRefreshToken) from a client record before
 * returning it to the frontend. The refresh token NEVER leaves the server.
 */
export function sanitizeClient<T extends { googleRefreshToken?: unknown }>(
  client: T
): Omit<T, "googleRefreshToken"> {
  const { googleRefreshToken: _omit, ...rest } = client;
  return rest;
}

export function notFound(msg = "Not found") {
  return NextResponse.json({ error: msg }, { status: 404 });
}

export function serverError(msg = "Internal server error") {
  return NextResponse.json({ error: msg }, { status: 500 });
}

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

// Parse a comma/newline separated list of phones (or CSV pasted as text).
// Returns deduped E.164-ish phone strings.
export function parsePhoneList(raw: string): { phone: string; first?: string; last?: string }[] {
  const lines = raw
    .split(/[\n,]+/)
    .map((l) => l.trim())
    .filter(Boolean);
  const seen = new Set<string>();
  const out: { phone: string; first?: string; last?: string }[] = [];
  for (const line of lines) {
    // Support "First Last, +15551234567" or "+15551234567" or "Name;Phone"
    let phone = line;
    let first: string | undefined;
    let last: string | undefined;
    if (line.includes("\t") || line.includes(";")) {
      const parts = line.split(/[\t;]/).map((p) => p.trim());
      // assume last field is phone
      phone = parts[parts.length - 1];
      const nameParts = parts.slice(0, -1).join(" ").split(/\s+/).filter(Boolean);
      if (nameParts.length > 0) first = nameParts[0];
      if (nameParts.length > 1) last = nameParts.slice(1).join(" ");
    } else if (/[a-zA-Z]/.test(line)) {
      // "First Last +15551234567"
      const m = line.match(/^(.*?)\s+([+()\d\s-]+)$/);
      if (m) {
        const nameParts = m[1].trim().split(/\s+/);
        first = nameParts[0];
        last = nameParts.slice(1).join(" ") || undefined;
        phone = m[2].trim();
      }
    }
    const digits = phone.replace(/[^\d+]/g, "");
    if (digits.length < 10) continue;
    const norm = digits.startsWith("+") ? digits : "+" + digits.replace(/^\+/, "");
    if (seen.has(norm)) continue;
    seen.add(norm);
    out.push({ phone: norm, first, last });
  }
  return out;
}
