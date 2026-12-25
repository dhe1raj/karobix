import { API_BASE_URL } from "../config";

export function apiUrl(path: string): string {
  if (!API_BASE_URL || /^https?:\/\//i.test(path) || !path.startsWith("/")) return path;
  return `${API_BASE_URL}${path}`;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
    public details?: any,
    public data?: any,
  ) {
    super(message);
  }
}

export interface ApiOptions {
  method?: string;
  body?: any;
  signal?: AbortSignal;
}

export async function api<T = any>(path: string, opts: ApiOptions = {}): Promise<T> {
  const res = await fetch(apiUrl(path), {
    method: opts.method ?? "GET",
    credentials: "same-origin",
    headers: opts.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    signal: opts.signal,
  });
  const ct = res.headers.get("content-type") ?? "";
  const data: any = ct.includes("json") ? await res.json().catch(() => null) : await res.text().catch(() => "");
  if (!res.ok) {
    const message = (data && typeof data === "object" && data.error) || `Request failed (${res.status})`;
    throw new ApiError(message, res.status, data?.code, data?.details, data);
  }
  return data as T;
}

export async function upload<T = any>(path: string, form: FormData): Promise<T> {
  const res = await fetch(apiUrl(path), { method: "POST", credentials: "same-origin", body: form });
  const ct = res.headers.get("content-type") ?? "";
  const data: any = ct.includes("json") ? await res.json().catch(() => null) : await res.text().catch(() => "");
  if (!res.ok) {
    const message = (data && typeof data === "object" && data.error) || `Request failed (${res.status})`;
    throw new ApiError(message, res.status, data?.code, data?.details, data);
  }
  return data as T;
}

export const get = <T = any>(path: string, signal?: AbortSignal) => api<T>(path, { signal });
export const post = <T = any>(path: string, body: any = {}) => api<T>(path, { method: "POST", body });
export const put = <T = any>(path: string, body: any = {}) => api<T>(path, { method: "PUT", body });
export const patch = <T = any>(path: string, body: any = {}) => api<T>(path, { method: "PATCH", body });
export const del = <T = any>(path: string) => api<T>(path, { method: "DELETE" });

export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) return e.message;
  if (e instanceof TypeError) return "Cannot reach the server. Check your internet connection.";
  if (e instanceof Error) return e.message;
  return "Something went wrong";
}

export function isOfflineError(e: unknown): boolean {
  return e instanceof TypeError;
}
