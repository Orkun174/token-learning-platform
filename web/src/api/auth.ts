import type { AuthSession, OAuthProvider } from "../types/api"
import { ApiError } from "./client"

export { ApiError }

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/+$/, "")
const SESSION_STORAGE_KEY = "tlp.auth.session"

export function buildAuthUrl(path: string): string {
  return API_BASE ? `${API_BASE}${path}` : path
}

export function loadStoredSession(): AuthSession | null {
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<AuthSession>
    if (
      typeof parsed?.accessToken !== "string" ||
      parsed.accessToken.trim() === "" ||
      typeof parsed?.userId !== "string" ||
      parsed.userId.trim() === ""
    ) {
      return null
    }
    return parsed as AuthSession
  } catch {
    return null
  }
}

export function saveStoredSession(session: AuthSession): void {
  try {
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session))
  } catch {
    // Ignore storage quota or restricted-context errors.
  }
}

export function clearStoredSession(): void {
  try {
    window.localStorage.removeItem(SESSION_STORAGE_KEY)
  } catch {
    // Ignore storage errors.
  }
}

async function parseApiError(res: Response, fallbackMessage: string): Promise<ApiError> {
  let message = fallbackMessage
  let code: string | undefined
  try {
    const body = (await res.json()) as {
      detail?: string
      title?: string
      message?: string
      code?: string
    }
    message = body.detail ?? body.message ?? body.title ?? fallbackMessage
    code = body.code
  } catch {
    // Non-JSON error body; keep fallback message.
  }
  return new ApiError(res.status, message, code)
}

export async function loginWithOAuth(
  payload: { provider: OAuthProvider; token: string },
  fetchImpl: typeof fetch = fetch,
): Promise<AuthSession> {
  const res = await fetchImpl(buildAuthUrl("/api/auth/login"), {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  })
  if (!res.ok) {
    throw await parseApiError(res, `Sign-in failed (${res.status})`)
  }
  return (await res.json()) as AuthSession
}

export async function exchangeGitHubCallback(
  payload: { code: string; state?: string },
  fetchImpl: typeof fetch = fetch,
): Promise<AuthSession> {
  const res = await fetchImpl(buildAuthUrl("/api/auth/github/callback"), {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  })
  if (!res.ok) {
    throw await parseApiError(res, `GitHub sign-in failed (${res.status})`)
  }
  return (await res.json()) as AuthSession
}