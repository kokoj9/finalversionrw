// Structured logging. Replaces console.log/error across the codebase.
// In production this would forward to a log aggregator (Sentry, Logtail, etc.).
// For now it writes structured JSON to stdout/stderr with levels + context.

export type LogLevel = "debug" | "info" | "warn" | "error";

interface LogContext {
  [key: string]: unknown;
}

function emit(level: LogLevel, msg: string, ctx: LogContext = {}, error?: unknown) {
  const record = {
    level,
    msg,
    ts: new Date().toISOString(),
    ...ctx,
    ...(error instanceof Error
      ? { error: error.message, stack: error.stack }
      : error && typeof error === "object"
        ? { error: String(error) }
        : error
          ? { error: String(error) }
          : {}),
  };
  const line = JSON.stringify(record);
  if (level === "error") {
    process.stderr.write(line + "\n");
  } else if (level === "warn") {
    process.stderr.write(line + "\n");
  } else {
    process.stdout.write(line + "\n");
  }
}

export const log = {
  debug: (msg: string, ctx?: LogContext) => emit("debug", msg, ctx),
  info: (msg: string, ctx?: LogContext) => emit("info", msg, ctx),
  warn: (msg: string, ctx?: LogContext) => emit("warn", msg, ctx),
  error: (msg: string, ctx?: LogContext, error?: unknown) =>
    emit("error", msg, ctx, error),
};

// Convenience wrappers for common patterns
export function logApiError(
  route: string,
  method: string,
  error: unknown,
  ctx?: LogContext
) {
  log.error("api_error", { route, method, ...ctx }, error);
}

export function logTwilioError(action: string, error: unknown, ctx?: LogContext) {
  log.error("twilio_error", { action, ...ctx }, error);
}

export function logGoogleError(action: string, error: unknown, ctx?: LogContext) {
  log.error("google_error", { action, ...ctx }, error);
}

export function logCronError(job: string, error: unknown, ctx?: LogContext) {
  log.error("cron_error", { job, ...ctx }, error);
}
