import { useState, type FormEvent } from "react"
import { ApiError } from "../api/client"
import { createLesson, getPriceSuggestion } from "../api/lessons"
import type { AuthSession, LessonLevel, LessonListing, PriceSuggestion } from "../types/api"

interface CreateLessonViewProps { session: AuthSession; onCreated: (lesson: LessonListing) => void; onUnauthorized: () => void }

export function CreateLessonView({ session, onCreated, onUnauthorized }: CreateLessonViewProps) {
  const [subject, setSubject] = useState("")
  const [level, setLevel] = useState<LessonLevel>("BEGINNER")
  const [durationMinutes, setDurationMinutes] = useState(60)
  const [price, setPrice] = useState(10)
  const [description, setDescription] = useState("")
  const [suggestion, setSuggestion] = useState<PriceSuggestion | null>(null)
  const [loadingGuide, setLoadingGuide] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleFetchGuidance() {
    if (!subject.trim()) { setError("Enter a subject before requesting price guidance."); return }
    setLoadingGuide(true)
    setError(null)
    try {
      const guide = await getPriceSuggestion(session, subject, level)
      setSuggestion(guide)
      setPrice(guide.suggestedPrice)
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { onUnauthorized(); return }
      setError(err instanceof Error ? err.message : "Could not fetch price suggestion.")
    } finally { setLoadingGuide(false) }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!subject.trim()) { setError("Subject is required."); return }
    setSubmitting(true)
    setError(null)
    try {
      const created = await createLesson(session, { subject: subject.trim(), level, durationMinutes, price, description: description.trim() || undefined })
      onCreated(created)
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { onUnauthorized(); return }
      setError(err instanceof ApiError && err.detail ? `${err.message}: ${err.detail}` : err instanceof Error ? err.message : "Failed to create lesson.")
    } finally { setSubmitting(false) }
  }



