import { useState, type FormEvent } from "react"
import { cancelBooking, confirmBooking, getBooking, openDispute, rateBooking } from "../api/bookings"
import { ApiError } from "../api/client"
import type { AuthSession, Booking, BookingStatus, DisputeReason } from "../types/api"

interface MyBookingsViewProps { session: AuthSession; bookings: Booking[]; onUpsertBooking: (booking: Booking) => void; onUnauthorized: () => void }

const STATUS_TABS: Array<"ALL" | BookingStatus> = ["ALL", "PENDING", "CONFIRMED", "COMPLETED", "CANCELLED", "DISPUTED"]

export function MyBookingsView({ session, bookings, onUpsertBooking, onUnauthorized }: MyBookingsViewProps) {
  const [activeTab, setActiveTab] = useState<"ALL" | BookingStatus>("ALL")
  const [lookupId, setLookupId] = useState("")
  const [busyId, setBusyId] = useState<string | null>(null)
  const [disputeBookingId, setDisputeBookingId] = useState<string | null>(null)
  const [disputeReason, setDisputeReason] = useState<DisputeReason>("EDUCATOR_ABSENT")
  const [disputeDetails, setDisputeDetails] = useState("")
  const [ratingBookingId, setRatingBookingId] = useState<string | null>(null)
  const [ratingScore, setRatingScore] = useState(5)
  const [ratingComment, setRatingComment] = useState("")
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  function handleApiErr(err: unknown, fallback: string) {
    if (err instanceof ApiError && err.status === 401) { onUnauthorized(); return }
    setError(err instanceof ApiError && err.detail ? `${err.message}: ${err.detail}` : err instanceof Error ? err.message : fallback)
  }

  async function handleLookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!lookupId.trim()) return
    setBusyId("lookup")
    setError(null)
    setNotice(null)
    try {
      const found = await getBooking(session, lookupId.trim())
      onUpsertBooking(found)
      setLookupId("")
    } catch (err) { handleApiErr(err, "Booking not found.") } finally { setBusyId(null) }
  }

  async function handleTransition(bookingId: string, action: "confirm" | "cancel") {
    setBusyId(bookingId)
    setError(null)
    setNotice(null)
    try {
      const updated = action === "confirm" ? await confirmBooking(session, bookingId) : await cancelBooking(session, bookingId)
      onUpsertBooking(updated)
      setNotice(action === "confirm" ? "Booking confirmed; tokens held in escrow." : "Booking cancelled; held tokens refunded.")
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
      <p className="eyebrow">Escrow Lifecycle</p>
      <h2 id="bookings-heading">My Bookings</h2>
      <form className="inline-form" onSubmit={handleLookup}>
        <input type="text" value={lookupId} onChange={(e) => setLookupId(e.target.value)} placeholder="Lookup booking by ID (e.g. bkg-9901)" aria-label="Booking ID" />
        <button type="submit" className="btn-secondary" disabled={busyId === "lookup"}>Load Booking</button>
      </form>
      <div className="tab-row" role="tablist">
        {STATUS_TABS.map((tab) => (
          <button key={tab} type="button" role="tab" aria-selected={activeTab === tab} className={activeTab === tab ? "tab-btn active" : "tab-btn"} onClick={() => setActiveTab(tab)}>{tab}</button>
        ))}
      </div>
      {notice ? <p role="status" className="success-banner">{notice}</p> : null}
      {error ? <p role="alert" className="error-banner">{error}</p> : null}
      {filtered.length === 0 ? <p className="muted">No bookings in this view. Book a lesson or load one by ID.</p> : (
        <div className="booking-list">
          {filtered.map((b) => {
            const isEducator = b.educatorId === session.userId
            const isPupil = b.pupilId === session.userId
            return (
              <article key={b.id} className="booking-card">
                <div className="lesson-card-top"><strong>Booking {b.id}</strong><span className="badge">{b.status}</span></div>
                <p className="muted">Lesson {b.lessonId} · {b.tokenCost} tokens · {new Date(b.startsAt).toLocaleString()}</p>
                {b.meetingLink ? <p><a href={b.meetingLink} target="_blank" rel="noreferrer">Join Session Link</a></p> : null}
                {b.status === "CONFIRMED" && b.disputeDeadline ? <p className="muted">Auto-completes after {new Date(b.disputeDeadline).toLocaleString()} unless disputed.</p> : null}
                <div className="action-row">
                  {b.status === "PENDING" && isEducator ? <button type="button" className="btn-primary" disabled={busyId === b.id} onClick={() => void handleTransition(b.id, "confirm")}>Confirm Booking</button> : null}
                  {(b.status === "PENDING" || b.status === "CONFIRMED") && (isPupil || isEducator) ? <button type="button" className="btn-secondary" disabled={busyId === b.id} onClick={() => void handleTransition(b.id, "cancel")}>Cancel Booking</button> : null}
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
