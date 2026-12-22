import { useEffect, useState, type FormEvent } from "react"
import { ApiError } from "../api/client"
import { searchLessons } from "../api/lessons"
import type { AuthSession, LessonLevel, LessonListing, PriceIndicator } from "../types/api"

interface LessonSearchViewProps { session: AuthSession; onSelectLesson: (lesson: LessonListing) => void; onCreateNew: () => void; onUnauthorized: () => void }

const PRICE_LABELS: Record<PriceIndicator, string> = { BELOW_AVERAGE: "Below average", AROUND_AVERAGE: "Around average", ABOVE_AVERAGE: "Above average" }

export function LessonSearchView({ session, onSelectLesson, onCreateNew, onUnauthorized }: LessonSearchViewProps) {
  const [subject, setSubject] = useState("")
  const [level, setLevel] = useState<LessonLevel | "">("")
  const [maxPrice, setMaxPrice] = useState("")
  const [minRating, setMinRating] = useState("")
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")
  const [lessons, setLessons] = useState<LessonListing[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  async function runSearch(overrides?: { reset?: boolean }) {
    setLoading(true)
    setError(null)
    try {
      const filters = overrides?.reset ? {} : { subject, level, maxPrice: maxPrice ? Number(maxPrice) : undefined, minRating: minRating ? Number(minRating) : undefined, from: from || undefined, to: to || undefined }
      setLessons(await searchLessons(session, filters))
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { onUnauthorized(); return }
      setError(err instanceof Error ? err.message : "Failed to load lessons.")
    } finally { setLoading(false) }
  }

  useEffect(() => { void runSearch() }, [session.accessToken])

  function handleSubmit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); void runSearch() }

  function handleReset() { setSubject(""); setLevel(""); setMaxPrice(""); setMinRating(""); setFrom(""); setTo(""); void runSearch({ reset: true }) }

  return (
    <section className="card" aria-labelledby="search-lessons-heading">
      <div className="section-header"><div><p className="eyebrow">Peer Marketplace</p><h2 id="search-lessons-heading">Find a Lesson</h2></div><button type="button" className="btn-secondary" onClick={onCreateNew}>+ Offer a Lesson</button></div>
      <form className="filter-grid" onSubmit={handleSubmit}>
        <label className="field"><span>Subject</span><input type="text" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="e.g. Linear Algebra" /></label>
        <label className="field"><span>Level</span><select value={level} onChange={(e) => setLevel(e.target.value as LessonLevel | "")}><option value="">All levels</option><option value="BEGINNER">Beginner</option><option value="INTERMEDIATE">Intermediate</option><option value="ADVANCED">Advanced</option></select></label>
        <label className="field"><span>Max Price (tokens)</span><input type="number" min={1} value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} placeholder="15" /></label>
        <label className="field"><span>Min Rating</span><input type="number" min={0} max={5} step={0.1} value={minRating} onChange={(e) => setMinRating(e.target.value)} placeholder="4.0" /></label>
        <label className="field"><span>Available From</span><input type="datetime-local" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="field"><span>Available To</span><input type="datetime-local" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <div className="filter-actions"><button type="submit" className="btn-primary" disabled={loading}>Search</button><button type="button" className="btn-secondary" onClick={handleReset} disabled={loading}>Reset</button></div>
      </form>
      {error ? (
        <div role="alert" className="error-banner">
          <span>{error}</span>
          <button type="button" className="btn-secondary" onClick={() => void runSearch()} disabled={loading}>Retry</button>
        </div>
      ) : null}
      {loading ? <p className="loading-state" role="status">Searching lessons...</p> : lessons.length === 0 ? <p className="empty-state">No lessons match your filters.</p> : (
        <div className="lesson-grid">
          {lessons.map((lesson) => (
            <article key={lesson.id} className="lesson-card">
              <div className="lesson-card-top"><span className="badge">{lesson.level}</span><span className="price-pill">{lesson.price} tokens</span></div>
              <h3>{lesson.subject}</h3>
              <p className="muted">{lesson.durationMinutes} min · Educator {lesson.educatorName?.trim() || lesson.educatorId}{lesson.educatorRating != null ? ` · ★ ${lesson.educatorRating.toFixed(1)}` : ""}</p>
              <p className="muted"><span className={`price-tag price-${lesson.priceIndicator.toLowerCase()}`}>{PRICE_LABELS[lesson.priceIndicator]}</span> (suggested: {lesson.suggestedPrice} tokens)</p>
              {lesson.description ? <p>{lesson.description}</p> : null}
              <button type="button" className="btn-primary" onClick={() => onSelectLesson(lesson)}>View &amp; Book</button>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
