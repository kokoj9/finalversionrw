// Frontend API client. Thin fetch wrappers that auto-throw on error and
// parse JSON. Used inside TanStack Query hooks.

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

type ApiEnvelope<T> = {
  success?: boolean;
  data?: T;
  message?: string;
  error?: string;
};

async function handle<T>(res: Response): Promise<T> {
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    if (!res.ok) throw new ApiError(res.statusText, res.status);
    throw new ApiError("Invalid JSON response", res.status);
  }

  const envelope = body as ApiEnvelope<T>;

  if (!res.ok) {
    const msg =
      (typeof envelope?.message === "string" && envelope.message) ||
      (typeof envelope?.error === "string" && envelope.error) ||
      res.statusText;
    throw new ApiError(msg, res.status);
  }

  if (
    envelope &&
    typeof envelope === "object" &&
    "success" in envelope &&
    envelope.success === true &&
    "data" in envelope
  ) {
    return envelope.data as T;
  }

  return body as T;
}

export async function apiGet<T>(path: string): Promise<T> {
  const res = await fetch(path, { credentials: "same-origin" });
  return handle<T>(res);
}

export async function apiPost<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return handle<T>(res);
}

export async function apiPatch<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(path, {
    method: "PATCH",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return handle<T>(res);
}

export async function apiDelete<T>(path: string): Promise<T> {
  const res = await fetch(path, {
    method: "DELETE",
    credentials: "same-origin",
  });
  return handle<T>(res);
}
