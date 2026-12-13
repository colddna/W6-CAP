// Talks to the Express API (W6-CAP/api).
export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000").replace(/\/$/, "");

export class ApiError extends Error {
  /** HTTP status, or 0 when the server couldn't be reached at all. */
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

type Options = {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
  token?: string | null;
  signal?: AbortSignal;
  /** Send this file's raw bytes as the body (with its own Content-Type) instead of JSON. */
  file?: Blob;
  /** Read the answer as a file (Blob) instead of JSON. */
  asBlob?: boolean;
};

// Give up after 10 seconds instead of spinning forever.
const TIMEOUT_MS = 10_000;

export async function apiFetch<T>(
  path: string,
  { method = "GET", body, token, signal, file, asBlob }: Options = {}
): Promise<T> {
  const headers: Record<string, string> = {};
  if (file) headers["Content-Type"] = file.type;
  else if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;

  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: file ?? (body === undefined ? undefined : JSON.stringify(body)),
      signal: combined,
    });
  } catch (err) {
    // A search the user replaced with a newer one: let the caller ignore it.
    if (signal?.aborted) throw err;
    throw new ApiError("Can't reach the server. Check your connection and try again.", 0);
  }

  if (asBlob && res.ok) return (await res.blob()) as T;

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(data.error ?? `Request failed (${res.status})`, res.status);
  }
  return data as T;
}
