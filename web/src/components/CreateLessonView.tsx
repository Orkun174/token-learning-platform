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
    setLoadingGuide(true); setError(null)
    try { const guide = await getPriceSuggestion(session, subject, level); setSuggestion(guide); setPrice(guide.suggestedPrice) }
    catch (err) { if (err instanceof ApiError && err.status === 401) { onUnauthorized(); return }; setError(err instanceof Error ? err.message : "Could not fetch price suggestion.") }
    finally { setLoadingGuide(false) }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!subject.trim()) { setError("Subject is required."); return }
    setSubmitting(true); setError(null)
    try { const created = await createLesson(session, { subject: subject.trim(), level, durationMinutes, price, description: description.trim() || undefined }); onCreated(created) }
    catch (err) { if (err instanceof ApiError && err.status === 401) { onUnauthorized(); return }; setError(err instanceof ApiError && err.detail ? `${err.message}: ${err.detail}` : err instanceof Error ? err.message : "Failed to create lesson.") }
    finally { setSubmitting(false) }
  }

  return (
    <section className="card" aria-labelledby="create-lesson-heading">
      <p className="eyebrow">Educator Listing</p>
      <h2 id="create-lesson-heading">Create a Lesson Listing</h2>
      <form className="stack-form" onSubmit={handleSubmit}>
        <label className="field"><span>Subject</span><input type="text" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="e.g. Linear Algebra" required /></label>
        <div className="form-row">
          <label className="field"><span>Level</span><select value={level} onChange={(e) => setLevel(e.target.value as LessonLevel)}><option value="BEGINNER">Beginner</option><option value="INTERMEDIATE">Intermediate</option><option value="ADVANCED">Advanced</option></select></label>
          <label className="field"><span>Duration (minutes)</span><input type="number" min={15} max={180} step={15} value={durationMinutes} onChange={(e) => setDurationMinutes(Number(e.target.value))} required /></label>
        </div>
        <div className="guidance-box">
          <div><strong>Price Guidance (±50% rule)</strong><p className="muted">{suggestion ? `Suggested: ${suggestion.suggestedPrice} tokens (Allowed: ${suggestion.minPrice}–${suggestion.maxPrice} tokens)` : "Fetch the suggested token range for this subject and level."}</p></div>
          <button type="button" className="btn-secondary" onClick={() => void handleFetchGuidance()} disabled={loadingGuide}>{loadingGuide ? "Checking..." : "Get Suggested Price"}</button>
        </div>
        <label className="field"><span>Token Price</span><input type="number" min={suggestion?.minPrice ?? 1} max={suggestion?.maxPrice ?? 500} value={price} onChange={(e) => setPrice(Number(e.target.value))} required /></label>
        <label className="field"><span>Description (optional)</span><textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Topics covered, prerequisites, and session format" /></label>
        {error ? <p role="alert" className="error-banner">{error}</p> : null}
        <button type="submit" className="btn-primary" disabled={submitting}>{submitting ? "Publishing..." : "Publish Lesson"}</button>
      </form>
    </section>
  )
}
