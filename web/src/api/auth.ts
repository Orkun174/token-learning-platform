import type { AuthSession, LoginRequest, ProblemDetail } from "../types/api"

const SESSION_STORAGE_KEY = "tlp.auth.session"

export class ApiError extends Error {
  readonly status: number
  readonly code?: string
  readonly detail?: string

  constructor(status: number, title: string, code?: string, detail?: string) {
    super(title)
    this.name = "ApiError"
    this.status = status
    this.code = code
    this.detail = detail
  }
}

export async function loginWithOAuth(request: LoginRequest, fetchImpl: typeof fetch = fetch): Promise<AuthSession> {
  const res = await fetchImpl("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  })
  if (!res.ok) {
    let problem: Partial<ProblemDetail> = {}
    try { problem = (await res.json()) as Partial<ProblemDetail> } catch { problem = {} }
    throw new ApiError(res.status, problem.title ?? "Authentication failed", problem.code, problem.detail)
  }
  return (await res.json()) as AuthSession
}

export function loadStoredSession(): AuthSession | null {
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<AuthSession>
    if (typeof parsed.accessToken === "string" && typeof parsed.userId === "string") return parsed as AuthSession
    return null
  } catch { return null }
}

export function saveStoredSession(session: AuthSession): void {
  try { window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session)) } catch { /* ignore */ }
}

export function clearStoredSession(): void {
  try { window.localStorage.removeItem(SESSION_STORAGE_KEY) } catch { /* ignore */ }
}
