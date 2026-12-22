import { useCallback, useEffect, useRef, useState, type FormEvent } from "react"
import { cancelBooking, confirmBooking, listBookings, openDispute, rateBooking } from "../api/bookings"
import { ApiError } from "../api/client"
import type { AuthSession, Booking, BookingStatus, DisputeReason } from "../types/api"

interface MyBookingsViewProps {
  session: AuthSession
  bookings: Booking[]
  onSetBookings: (bookings: Booking[]) => void
  onUpsertBooking: (booking: Booking) => void
  onBalanceChange?: () => void
  onUnauthorized: () => void
}

const STATUS_TABS: Array<"ALL" | BookingStatus> = ["ALL", "PENDING", "CONFIRMED", "COMPLETED", "CANCELLED", "DISPUTED" ]

export function MyBookingsView({ session, bookings, onSetBookings, onUpsertBooking, onBalanceChange, onUnauthorized }: MyBookingsViewProps) {
  const [activeTab, setActiveTab] = useState<"ALL" | BookingStatus>("ALL")
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [disputeBookingId, setDisputeBookingId] = useState<string | null>(null)
  const [disputeReason, setDisputeReason] = useState<DisputeReason>("EDUCATOR_ABSENT")
  const [disputeDetails, setDisputeDetails] = useState("")
  const [ratingBookingId, setRatingBookingId] = useState<string | null>(null)
  const [ratingScore, setRatingScore] = useState(5)
  const [ratingComment, setRatingComment] = useState("")
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const onSetBookingsRef = useRef(onSetBookings)
  const onUnauthorizedRef = useRef(onUnauthorized)
  useEffect(() => {
    onSetBookingsRef.current = onSetBookings
    onUnauthorizedRef.current = onUnauthorized
  }, [onSetBookings, onUnauthorized])

  const handleApiErr = useCallback((err: unknown, fallback: string) => {
    if (err instanceof ApiError && err.status === 401) { onUnauthorizedRef.current(); return }
    setError(err instanceof ApiError && err.detail ? `${err.message}: ${err.detail}` : err instanceof Error ? err.message : fallback)
  }, [])

  const loadBookings = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const items = await listBookings(session)
      onSetBookingsRef.current(items)
    } catch (err) {
      handleApiErr(err, "Could not load your bookings.")
    } finally {
      setLoading(false)
    }
  }, [session, handleApiErr])

  useEffect(() => {
    void loadBookings()
  }, [loadBookings])

  async function handleTransition(booking: Booking, action: "confirm" | "cancel") {
    setBusyId(booking.id)
    setError(null)
    setNotice(null)
    try {
      const updated = action === "confirm" ? await confirmBooking(session, booking.id) : await cancelBooking(session, booking.id)
      onUpsertBooking(updated)
      onBalanceChange?.()
      if (action === "confirm") {
        setNotice("Booking confirmed; tokens held in escrow.")
      } else if (booking.status === "CONFIRMED") {
        setNotice("Booking cancelled; held tokens refunded.")
      } else {
        setNotice("Booking cancelled. No tokens were held.")
      }
    } catch (err) { handleApiErr(err, "Could not update booking.") } finally { setBusyId(null) }
  }

  async function handleDisputeSubmit(event: FormEvent<HTMLFormElement>, booking: Booking) {
    event.preventDefault()
    setBusyId(booking.id)
    setError(null)
    try {
      await openDispute(session, booking.id, { reason: disputeReason, details: disputeDetails.trim() || undefined })
      onUpsertBooking({ ...booking, status: "DISPUTED" })
      setDisputeBookingId(null)
      setDisputeDetails("")
      setNotice("Dispute opened. Escrow remains held until admin resolution.")
    } catch (err) { handleApiErr(err, "Could not open dispute.") } finally { setBusyId(null) }
  }

  async function handleRatingSubmit(event: FormEvent<HTMLFormElement>, bookingId: string) {
    event.preventDefault()
    setBusyId(bookingId)
    setError(null)
    try {
      await rateBooking(session, bookingId, { score: ratingScore, comment: ratingComment.trim() || undefined })
      setRatingBookingId(null)
      setRatingComment("")
      setNotice("Thank you! Your rating has been recorded.")
    } catch (err) { handleApiErr(err, "Could not submit rating.") } finally { setBusyId(null) }
  }

  const filtered = activeTab === "ALL" ? bookings : bookings.filter((b) => b.status === activeTab)

  return (
    <section className="card" aria-labelledby="bookings-heading">
      <div className="section-header">
        <div>
          <p className="eyebrow">Escrow Lifecycle</p>
          <h2 id="bookings-heading">My Bookings</h2>
        </div>
        <button
          type="button"
          className="btn-secondary"
          onClick={() => {
            onBalanceChange?.()
            void loadBookings()
          }}
          disabled={loading}
        >
          Refresh
        </button>
      </div>
      <div className="tab-row" role="tablist">
        {STATUS_TABS.map((tab) => (
          <button key={tab} type="button" role="tab" aria-selected={activeTab === tab} className={activeTab === tab ? "tab-btn active" : "tab-btn"} onClick={() => setActiveTab(tab)}>{tab}</button>
        ))}
      </div>
      {notice ? <p role="status" className="success-banner">{notice}</p> : null}
      {error ? (
        <div role="alert" className="error-banner">
          <span>{error}</span>
          <button type="button" className="btn-secondary" onClick={() => void loadBookings()} disabled={loading}>Retry</button>
        </div>
      ) : null}
      {loading ? <p className="loading-state" role="status">Loading your bookings...</p> : filtered.length === 0 ? <p className="empty-state">No bookings in this view. Book a lesson from Lesson Search.</p> : (
        <div className="booking-list">
          {filtered.map((b) => {
            const isEducator = b.educatorId === session.userId
            const isPupil = b.pupilId === session.userId
            return (
              <article key={b.id} className="booking-card">
                <div className="lesson-card-top"><strong>Booking {b.id}</strong><span className={`status-badge status-${b.status.toLowerCase()}`}>{b.status}</span></div>
                <p className="muted">Lesson {b.lessonId} · {b.tokenCost} tokens · {new Date(b.startsAt).toLocaleString()}</p>
                {b.status === "CONFIRMED" && b.meetingLink ? (
                  <div className="meeting-row">
                    <a href={b.meetingLink} target="_blank" rel="noreferrer" className="btn-primary">Join lesson</a>
                    <span className="muted">The first person to join must sign in to Jitsi (Google, GitHub or Facebook).</span>
                  </div>
                ) : null}
                {b.status === "CONFIRMED" && b.disputeDeadline ? <p className="muted">Auto-completes after {new Date(b.disputeDeadline).toLocaleString()} unless disputed.</p> : null}
                <div className="action-row">
                  {b.status === "PENDING" && isEducator ? <button type="button" className="btn-primary" disabled={busyId === b.id} onClick={() => void handleTransition(b, "confirm")}>Confirm Booking</button> : null}
                  {(b.status === "PENDING" || b.status === "CONFIRMED") && (isPupil || isEducator) ? <button type="button" className="btn-secondary" disabled={busyId === b.id} onClick={() => void handleTransition(b, "cancel")}>Cancel Booking</button> : null}
                  {b.status === "CONFIRMED" && isPupil ? <button type="button" className="btn-secondary" onClick={() => setDisputeBookingId(disputeBookingId === b.id ? null : b.id)}>Open Dispute</button> : null}
                  {b.status === "COMPLETED" && (isPupil || isEducator) ? <button type="button" className="btn-primary" onClick={() => setRatingBookingId(ratingBookingId === b.id ? null : b.id)}>Rate Participant</button> : null}
                </div>
                {disputeBookingId === b.id ? (
                  <form className="stack-form sub-panel" onSubmit={(e) => void handleDisputeSubmit(e, b)}>
                    <label className="field"><span>Dispute Reason</span><select value={disputeReason} onChange={(e) => setDisputeReason(e.target.value as DisputeReason)}><option value="EDUCATOR_ABSENT">Educator absent</option><option value="LESSON_NOT_DELIVERED">Lesson not delivered</option><option value="OTHER">Other</option></select></label>
                    <label className="field"><span>Details</span><textarea rows={2} value={disputeDetails} onChange={(e) => setDisputeDetails(e.target.value)} /></label>
                    <button type="submit" className="btn-primary" disabled={busyId === b.id}>Submit Dispute</button>
                  </form>
                ) : null}
                {ratingBookingId === b.id ? (
                  <form className="stack-form sub-panel" onSubmit={(e) => void handleRatingSubmit(e, b.id)}>
                    <label className="field"><span>Rating (1–5)</span><input type="number" min={1} max={5} value={ratingScore} onChange={(e) => setRatingScore(Number(e.target.value))} required /></label>
                    <label className="field"><span>Comment</span><textarea rows={2} value={ratingComment} onChange={(e) => setRatingComment(e.target.value)} /></label>
                    <button type="submit" className="btn-primary" disabled={busyId === b.id}>Submit Rating</button>
                  </form>
                ) : null}
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}
