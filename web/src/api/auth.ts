import type { AuthSession, LoginRequest } from "../types/api"
import { ApiError, apiRequest } from "./client"

export { ApiError }
const SESSION_STORAGE_KEY = "tlp.auth.session"

export function loginWithOAuth(request: LoginRequest, fetchImpl: typeof fetch = fetch): Promise<AuthSession> {
  return apiRequest<AuthSession>("/api/auth/login", null, { method: "POST", body: JSON.stringify(request) }, fetchImpl)
}

export function loadStoredSession(): AuthSession | null {
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<AuthSession>
    return typeof parsed.accessToken === "string" && typeof parsed.userId === "string" ? (parsed as AuthSession) : null
  } catch { return null }
}

export function saveStoredSession(session: AuthSession): void {
  try { window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session)) } catch { /* ignore */ }
}

export function clearStoredSession(): void {
  try { window.localStorage.removeItem(SESSION_STORAGE_KEY) } catch { /* ignore */ }
}
