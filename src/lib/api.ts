// Small helpers for API route handlers.
// Standardized response shape: { success, data } or { success: false, message }.
import { NextResponse } from "next/server";
import { ZodSchema } from "zod";
import { log } from "@/lib/logger";

/** 200 success: { success: true, data } (or legacy callers pass a raw object) */
export function ok(data: unknown, init?: ResponseInit) {
  if (data && typeof data === "object" && "success" in (data as object)) {
    return NextResponse.json(data, init);
  }
  return NextResponse.json({ success: true, data }, init);
}

/** 400 bad request: { success: false, message } */
export function bad(msg: string, status = 400) {
  return NextResponse.json({ success: false, message: msg }, { status });
}

/** 401: { success: false, message: "Unauthorized" } */
export function unauthorized(msg = "Unauthorized") {
  return NextResponse.json({ success: false, message: msg }, { status: 401 });
}

/** 403: { success: false, message: "Forbidden" } */
export function forbidden(msg = "Forbidden") {
  return NextResponse.json({ success: false, message: msg }, { status: 403 });
}

/** 404: { success: false, message } */
export function notFound(msg = "Not found") {
  return NextResponse.json({ success: false, message: msg }, { status: 404 });
}

/** 500: { success: false, message }. Logs the error with context. */
export function serverError(msg = "Something went wrong", ctx?: Record<string, unknown>, error?: unknown) {
  log.error("server_error", { msg, ...ctx }, error);
  return NextResponse.json({ success: false, message: msg }, { status: 500 });
}

/**
 * Strip sensitive fields (like googleRefreshToken) from a client record.
 */
export function sanitizeClient<T extends { googleRefreshToken?: unknown }>(
  client: T
): Omit<T, "googleRefreshToken"> {
  const { googleRefreshToken: _omit, ...rest } = client;
  return rest;
}

/**
 * Validate a request body against a Zod schema.
 */
export function validateBody<T>(
  schema: ZodSchema<T>,
  body: unknown
):
  | { success: true; data: T }
  | { success: false; response: NextResponse } {
  const result = schema.safeParse(body);
  if (result.success) {
    return { success: true, data: result.data };
  }
  const firstError = result.error.issues[0];
  const message = firstError
    ? `${firstError.path.join(".") || "value"}: ${firstError.message}`
    : "Invalid request body";
  return {
    success: false,
    response: NextResponse.json(
      { success: false, message, errors: result.error.issues },
      { status: 400 }
    ),
  };
}

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

export function parsePhoneList(raw: string): { phone: string; first?: string; last?: string }[] {
  const lines = raw
    .split(/[\n,]+/)
    .map((l) => l.trim())
    .filter(Boolean);
  const seen = new Set<string>();
  const out: { phone: string; first?: string; last?: string }[] = [];
  for (const line of lines) {
    let phone = line;
    let first: string | undefined;
    let last: string | undefined;
    if (line.includes("\t") || line.includes(";")) {
      const parts = line.split(/[\t;]/).map((p) => p.trim());
      phone = parts[parts.length - 1];
      const nameParts = parts.slice(0, -1).join(" ").split(/\s+/).filter(Boolean);
      if (nameParts.length > 0) first = nameParts[0];
      if (nameParts.length > 1) last = nameParts.slice(1).join(" ");
    } else if (/[a-zA-Z]/.test(line)) {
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
