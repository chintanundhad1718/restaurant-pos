/**
 * Thin HTTP client for the Laravel REST API.
 *
 * While NEXT_PUBLIC_API_URL is empty the services fall back to the sample
 * data in src/data, so the UI works without a backend.
 *
 * Login uses Laravel Sanctum SPA cookies: the session cookie is sent with
 * every request, and every request that changes data carries the XSRF-TOKEN
 * cookie value back in the X-XSRF-TOKEN header.
 */

export const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/+$/, "");

export const isApiEnabled = API_BASE_URL.length > 0;

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** Called when the API says the session is gone (401), so the app can show the login page. */
let unauthorizedHandler: (() => void) | null = null;

export function onUnauthorized(handler: (() => void) | null) {
  unauthorizedHandler = handler;
}

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.split("; ").find((part) => part.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
}

/** Asks Laravel for a fresh XSRF-TOKEN cookie. Needed before the first POST. */
export async function ensureCsrfCookie(force = false): Promise<void> {
  if (!force && readCookie("XSRF-TOKEN")) return;
  await fetch(`${API_BASE_URL}/sanctum/csrf-cookie`, { credentials: "include" });
}

interface RequestOptions extends RequestInit {
  /** Do not call the 401 handler. Used by the "who is logged in" check itself. */
  quiet401?: boolean;
}

export async function apiRequest<T>(path: string, init: RequestOptions = {}): Promise<T> {
  const { quiet401, ...fetchInit } = init;
  const method = (fetchInit.method ?? "GET").toUpperCase();
  const changesData = method !== "GET" && method !== "HEAD";

  if (changesData) await ensureCsrfCookie();

  const send = () => {
    const xsrf = changesData ? readCookie("XSRF-TOKEN") : null;
    return fetch(`${API_BASE_URL}${path}`, {
      ...fetchInit,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(xsrf ? { "X-XSRF-TOKEN": xsrf } : {}),
        ...fetchInit.headers,
      },
      credentials: "include",
    });
  };

  let res = await send();

  // 419 means the CSRF token expired (for example after logout). Get a new one and try once more.
  if (res.status === 419 && changesData) {
    await ensureCsrfCookie(true);
    res = await send();
  }

  if (!res.ok) {
    let details: unknown;
    try {
      details = await res.json();
    } catch {
      details = undefined;
    }
    if (res.status === 401 && !quiet401) unauthorizedHandler?.();
    throw new ApiError(errorMessage(res.status, details), res.status, details);
  }

  if (res.status === 204) return undefined as T;

  // Laravel API resources wrap payloads in { data: ... }
  const body = (await res.json()) as { data?: T } | T;
  return body && typeof body === "object" && "data" in body ? (body.data as T) : (body as T);
}

/**
 * A message that can be shown to the user. Laravel sends either
 * { message } or { message, errors: { field: [text] } }.
 */
function errorMessage(status: number, details: unknown): string {
  if (details && typeof details === "object") {
    const { errors, message } = details as { errors?: Record<string, string[]>; message?: string };
    const first = errors ? Object.values(errors)[0]?.[0] : undefined;
    if (first) return first;
    if (message) return message;
  }
  if (status === 0 || status >= 500) return "The server is not responding. Please try again.";
  return `Request failed (${status}).`;
}

/** Simulated network delay for sample data, so loading states are visible. */
export function sampleDelay<T>(value: T, ms = 450): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms));
}

/**
 * Field messages of a 422 answer, one per field ({ email: "..." }), so a form can
 * show each message under its own input. Empty for other errors.
 */
export function fieldErrors(err: unknown): Record<string, string> {
  if (!(err instanceof ApiError) || !err.details || typeof err.details !== "object") return {};
  const errors = (err.details as { errors?: Record<string, string[]> }).errors ?? {};
  return Object.fromEntries(Object.entries(errors).map(([field, messages]) => [field, messages[0] ?? ""]));
}
