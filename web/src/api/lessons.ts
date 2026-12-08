import type { AuthSession, LessonLevel, LessonListing, NewLessonListing, PriceSuggestion } from "../types/api"
import { apiRequest } from "./client"

export interface LessonSearchFilters {
  subject?: string
  from?: string
  to?: string
  maxPrice?: number
  minRating?: number
  level?: LessonLevel | ""
}

export function searchLessons(session: AuthSession, filters: LessonSearchFilters = {}, fetchImpl: typeof fetch = fetch): Promise<LessonListing[]> {
  const params = new URLSearchParams()
  if (filters.subject?.trim()) params.set("subject", filters.subject.trim())
  if (filters.from) params.set("from", new Date(filters.from).toISOString())
  if (filters.to) params.set("to", new Date(filters.to).toISOString())
  if (typeof filters.maxPrice === "number" && filters.maxPrice > 0) params.set("maxPrice", String(filters.maxPrice))
  if (typeof filters.minRating === "number" && filters.minRating > 0) params.set("minRating", String(filters.minRating))
  if (filters.level) params.set("level", filters.level)
  const qs = params.toString()
  return apiRequest<LessonListing[]>(qs ? `/api/lessons?${qs}` : "/api/lessons", session, {}, fetchImpl)
}

export function getPriceSuggestion(session: AuthSession, subject: string, level: LessonLevel, fetchImpl: typeof fetch = fetch): Promise<PriceSuggestion> {
  const params = new URLSearchParams({ subject: subject.trim(), level })
  return apiRequest<PriceSuggestion>(`/api/lessons/price-suggestion?${params.toString()}`, session, {}, fetchImpl)
}

export function createLesson(session: AuthSession, payload: NewLessonListing, fetchImpl: typeof fetch = fetch): Promise<LessonListing> {
  return apiRequest<LessonListing>("/api/lessons", session, { method: "POST", body: JSON.stringify(payload) }, fetchImpl)
}
