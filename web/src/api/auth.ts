import type { AuthSession, OAuthProvider } from "../types/api"
import { ApiError } from "./client"

export { ApiError }

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/+$/, "")
const SESSION_STORAGE_KEY = "tlp.auth.session"

function buildUrl(path: string): string {
  return API_BASE ? `${API_BASE}${path}` : path
}

export function loadStoredSession(): AuthSession | null {
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY)
    if (!raw) return null
    return JSON.parse(raw) as AuthSession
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

export async function loginWithOAuth(
  payload: { provider: OAuthProvider; token: string },
  fetchImpl: typeof fetch = fetch,
): Promise<AuthSession> {
  const res = await fetchImpl(buildUrl("/api/auth/login"), {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  })
  if (!res.ok) {
    let message = `Sign-in failed (${res.status})`
    let code: string | undefined
    try {
      const body = (await res.json()) as { detail?: string; title?: string; message?: string; code?: string }
      message = body.detail ?? body.message ?? body.title ?? message
      code = body.code
    } catch {
      // Non-JSON error body; keep fallback message.
    }
    throw new ApiError(res.status, message, code)
  }
  return (await res.json()) as AuthSession
}
export interface GitHubStartResponse {
  url: string
}

export async function startGitHubAuth(fetchImpl: typeof fetch = fetch): Promise<GitHubStartResponse> {
  const res = await fetchImpl(buildUrl("/api/auth/github/start"), {
    method: "GET",
    credentials: "include",
  })
  if (!res.ok) {
    throw new ApiError(res.status, `GitHub sign-in failed (${res.status})`)
  }
  return (await res.json()) as GitHubStartResponse
}

export async function exchangeGitHubCallback(
  payload: { code: string; state?: string },
  fetchImpl: typeof fetch = fetch,
): Promise<AuthSession> {
  const res = await fetchImpl(buildUrl("/api/auth/github/callback"), {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  })
  if (!res.ok) {
    throw new ApiError(res.status, `GitHub callback failed (${res.status})`)
  }
  return (await res.json()) as AuthSession
}