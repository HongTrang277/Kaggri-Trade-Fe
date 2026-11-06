import type { Session } from "./types";

const key = "kaggri.session";
export const API_BASE = (
  import.meta.env.VITE_API_BASE_URL || "/api/v1"
).replace(/\/$/, "");
let session: Session | null = readSession();
let refreshing: Promise<void> | null = null;

function readSession(): Session | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) || "null");
    return value?.accessToken && value?.refreshToken && value?.user
      ? value
      : null;
  } catch {
    return null;
  }
}
export function getSession() {
  return session;
}
export function setSession(value: Session | null) {
  session = value;
  if (value) sessionStorage.setItem(key, JSON.stringify(value));
  else sessionStorage.removeItem(key);
  window.dispatchEvent(new Event("sessionchange"));
}
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
    public requestId?: string,
    public details?: Record<string, unknown>,
  ) {
    super(message);
  }
}
export function query(values: Record<string, string | number | undefined>) {
  const params = new URLSearchParams();
  Object.entries(values).forEach(([k, v]) => {
    if (v !== undefined && v !== "") params.set(k, String(v));
  });
  return params.size ? `?${params}` : "";
}
// Relative image URLs already contain /api/v1. Never append that prefix twice.
export function imageUrl(path?: string) {
  if (!path) return "";
  const base = new URL(API_BASE, window.location.origin);
  const url = new URL(path, base.origin);
  return ["http:", "https:"].includes(url.protocol) ? url.href : "";
}
async function failure(response: Response): Promise<never> {
  const body = await response.json().catch(() => ({}));
  throw new ApiError(
    body.error?.message || `Yêu cầu thất bại (${response.status}).`,
    response.status,
    body.error?.code,
    body.meta?.requestId,
    body.error?.details,
  );
}
async function send(
  path: string,
  method = "GET",
  body?: unknown,
  signal?: AbortSignal,
  retry = true,
): Promise<Response> {
  const multipart = body instanceof FormData;
  const headers: Record<string, string> = {};
  if (body !== undefined && !multipart)
    headers["Content-Type"] = "application/json";
  if (session) headers.Authorization = `Bearer ${session.accessToken}`;
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      signal,
      body:
        body === undefined
          ? undefined
          : multipart
            ? body
            : JSON.stringify(body),
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError(
      "Không kết nối được máy chủ. Kiểm tra backend đang chạy và thử lại.",
      0,
    );
  }
  const anonymousAuth = [
    "/auth/login",
    "/auth/register",
    "/auth/refresh",
  ].includes(path);
  if (response.status === 401 && retry && session && !anonymousAuth) {
    if (!refreshing) {
      const refreshToken = session.refreshToken;
      refreshing = (async () => {
        const refresh = await fetch(`${API_BASE}/auth/refresh`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refreshToken }),
        });
        if (!refresh.ok) {
          if (refresh.status === 401 || refresh.status === 403)
            setSession(null);
          await failure(refresh);
        }
        const data = await refresh.json();
        // Logout during a refresh must not resurrect the session.
        if (session?.refreshToken === refreshToken) setSession(data.data);
      })().finally(() => {
        refreshing = null;
      });
    }
    await refreshing;
    if (session) return send(path, method, body, signal, false);
  }
  if (response.status === 401 && session && !anonymousAuth) setSession(null);
  if (!response.ok) await failure(response);
  return response;
}
export async function api<T>(
  path: string,
  method = "GET",
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const response = await send(path, method, body, signal);
  if (response.status === 204) return undefined as T;
  return (await response.json()).data as T;
}
export async function download(path: string, filename: string) {
  const response = await send(path);
  const url = URL.createObjectURL(await response.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function validateFile(
  file: File | undefined,
  maxMb: number,
  types: string[],
) {
  if (!file?.size) throw new Error("Vui lòng chọn tệp.");
  if (!types.includes(file.type) || file.size > maxMb * 1024 * 1024)
    throw new Error(`Tệp phải đúng định dạng và không vượt quá ${maxMb} MB.`);
  return file;
}
