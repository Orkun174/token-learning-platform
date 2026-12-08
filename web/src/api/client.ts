import type { AuthSession, ProblemDetail } from "../types/api"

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

export async function apiRequest<T>(path: string, session?: AuthSession | null, init: RequestInit = {}, fetchImpl: typeof fetch = fetch): Promise<T> {
  const headers = new Headers(init.headers)
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json")
  if (session?.accessToken) headers.set("Authorization", `Bearer ${session.accessToken}`)
  const res = await fetchImpl(path, { ...init, headers })
  if (!res.ok) {
    let problem: Partial<ProblemDetail> = {}
    try { problem = (await res.json()) as Partial<ProblemDetail> } catch { problem = {} }
    throw new ApiError(res.status, problem.title ?? `Request failed (${res.status})`, problem.code, problem.detail)
  }
  return (await res.json()) as T
}
