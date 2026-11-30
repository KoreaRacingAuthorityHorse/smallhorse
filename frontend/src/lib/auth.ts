export interface AuthUser {
  id: number;
  provider: string;
  email: string;
  name: string | null;
  nickname: string | null;
  profileImageUrl: string | null;
  role: string;
  status: string;
  pointBalance: number;
}

const apiBase = (process.env.NEXT_PUBLIC_API_BASE_URL ?? process.env.NEXT_PUBLIC_RACE_API_BASE_URL ?? "http://localhost:8080").replace(/\/$/, "");

function csrfToken(): string | null {
  if (typeof document === "undefined") return null;
  const value = document.cookie.split("; ").find((part) => part.startsWith("XSRF-TOKEN="))?.slice("XSRF-TOKEN=".length);
  return value ? decodeURIComponent(value) : null;
}

export async function authRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  const method = (init.method ?? "GET").toUpperCase();
  if (!["GET", "HEAD", "OPTIONS", "TRACE"].includes(method)) {
    let token = csrfToken();
    if (!token) {
      await fetch(`${apiBase}/api/csrf`, { credentials: "include", cache: "no-store" });
      token = csrfToken();
    }
    headers.set("X-XSRF-TOKEN", token ?? "");
    if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  }
  const response = await fetch(`${apiBase}${path}`, { ...init, headers, credentials: "include", cache: "no-store" });
  if (response.status === 401) throw new Error("로그인이 만료되었습니다. 다시 로그인해 주세요.");
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { detail?: string; message?: string } | null;
    throw new Error(body?.detail ?? body?.message ?? "요청을 처리하지 못했습니다.");
  }
  return response.json() as Promise<T>;
}

export function startGoogleLogin() {
  window.location.assign(`${apiBase}/oauth2/authorization/google`);
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  try { return await authRequest<AuthUser>("/api/me"); }
  catch (error) {
    if (error instanceof Error && error.message.startsWith("로그인이 만료")) return null;
    if (error instanceof TypeError) return null;
    throw error;
  }
}
