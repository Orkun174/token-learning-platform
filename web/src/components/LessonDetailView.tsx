import { useState, type FormEvent } from "react"
import { createBooking } from "../api/bookings"
import { ApiError } from "../api/client"
import type { AuthSession, Booking, LessonListing } from "../types/api"

interface LessonDetailViewProps { session: AuthSession; lesson: LessonListing; onBack: () => void; onBooked: (booking: Booking) => void; onUnauthorized: () => void }

export function LessonDetailView({ session, lesson, onBack, onBooked, onUnauthorized }: LessonDetailViewProps) {
  const [startsAt, setStartsAt] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const isOwnListing = lesson.educatorId === session.userId

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!startsAt) { setError("Select a preferred start date and time."); return }
    setSubmitting(true)
    setError(null)
    try {
      const booking = await createBooking(session, { lessonId: lesson.id, startsAt: new Date(startsAt).toISOString() })
      onBooked(booking)
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { onUnauthorized(); return }
      setError(err instanceof ApiError && err.detail ? `${err.message}: ${err.detail}` : err instanceof Error ? err.message : "Booking request failed.")
    } finally { setSubmitting(false) }
  }

  return (
    <section className="card" aria-labelledby="lesson-detail-heading">
      <button type="button" className="btn-secondary" onClick={onBack}>← Back to Search</button>
      <div className="detail-header"><span className="badge">{lesson.level}</span><h2 id="lesson-detail-heading">{lesson.subject}</h2></div>
      <p className="muted">Educator {lesson.educatorName?.trim() || lesson.educatorId}{lesson.educatorRating != null ? ` · ★ ${lesson.educatorRating.toFixed(1)}` : ""} · {lesson.durationMinutes} minutes</p>
      <p>{lesson.description ?? "One-on-one peer tutoring session."}</p>
      <div className="guidance-box"><div><strong>{lesson.price} tokens</strong><p className="muted">Suggested price: {lesson.suggestedPrice} tokens · Tokens are held in escrow when the educator confirms.</p></div></div>
      <form className="stack-form" onSubmit={handleSubmit}>
        <label className="field"><span>Preferred Start Time</span><input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} required /></label>
        {isOwnListing ? <p className="muted">You cannot book your own lesson listing.</p> : null}
        {error ? <p role="alert" className="error-banner">{error}</p> : null}
        <button type="submit" className="btn-primary" disabled={submitting || isOwnListing}>{submitting ? "Requesting..." : "Request Booking"}</button>
      </form>
    </section>
  )
}
