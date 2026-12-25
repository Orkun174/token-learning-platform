import { useCallback, useEffect, useRef, useState } from "react"
import { listAdminDisputes, resolveAdminDispute } from "../api/adminDisputes"
import { ApiError } from "../api/client"
import type { AuthSession, Dispute, DisputeResolutionDecision, DisputeStatus } from "../types/api"

interface AdminDisputesViewProps {
  session: AuthSession
  onUnauthorized: () => void
}

const DISPUTE_STATUS_OPTIONS: ReadonlyArray<DisputeStatus> = [
  "OPEN",
  "RESOLVED_REFUND",
  "RESOLVED_RELEASE",
]

function formatError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    const base = err.detail ? `${err.message}: ${err.detail}` : err.message
    return err.code ? `${base} (${err.code})` : base
  }
  return err instanceof Error ? err.message : fallback
}

export function AdminDisputesView({ session, onUnauthorized }: AdminDisputesViewProps) {
  const [statusFilter, setStatusFilter] = useState("")
  const [disputes, setDisputes] = useState<Dispute[]>([])
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [resolveError, setResolveError] = useState<string | null>(null)

  const onUnauthorizedRef = useRef(onUnauthorized)
  useEffect(() => {
    onUnauthorizedRef.current = onUnauthorized
  }, [onUnauthorized])

  const load = useCallback(async () => {
    if (session.role !== "ADMIN") {
      setLoading(false)
      return
    }
    setLoading(true)
    setLoadError(null)
    setResolveError(null)
    try {
      const items = await listAdminDisputes(session, { status: statusFilter || undefined, limit: 50 })
      setDisputes(items)
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return onUnauthorizedRef.current()
      setLoadError(formatError(err, "Could not load disputes."))
    } finally {
      setLoading(false)
    }
  }, [session, statusFilter])

  useEffect(() => {
    void load()
  }, [load])

  async function handleResolve(disputeId: string, decision: DisputeResolutionDecision) {
    setBusyId(disputeId)
    setResolveError(null)
    setNotice(null)
    const note = notes[disputeId]?.trim()
    try {
      const updated = await resolveAdminDispute(session, disputeId, note ? { decision, note } : { decision })
      setDisputes((prev) => prev.map((item) => (item.id === disputeId ? updated : item)))
      setNotice(`Dispute #${disputeId} resolved (${updated.status}).`)
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return onUnauthorizedRef.current()
      setResolveError(formatError(err, "Failed to resolve dispute."))
    } finally {
      setBusyId(null)
    }
  }

  if (session.role !== "ADMIN") {
    return (
      <section className="card" aria-labelledby="admin-disputes-heading">
        <p className="eyebrow">Moderation</p>
        <h2 id="admin-disputes-heading">Admin Disputes</h2>
        <p className="error-banner" role="alert">
          Admin access is required to view disputes.
        </p>
      </section>
    )
  }

  return (
    <section className="card" aria-labelledby="admin-disputes-heading">
      <div className="section-header">
        <div>
          <p className="eyebrow">Moderation</p>
          <h2 id="admin-disputes-heading">Admin Disputes</h2>
        </div>
        <select
          className="inline-select"
          aria-label="Filter disputes by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">All statuses</option>
          {DISPUTE_STATUS_OPTIONS.map((status) => (
            <option key={status} value={status}>
              {status}
            </option>
          ))}
        </select>
      </div>
      {notice ? (
        <p className="success-banner" role="status">
          {notice}
        </p>
      ) : null}
      {loadError ? (
        <div className="error-banner" role="alert">
          <span>{loadError}</span>
          <button type="button" className="btn-secondary" onClick={() => void load()} disabled={loading}>
            Retry
          </button>
        </div>
      ) : null}
      {resolveError ? (
        <p className="error-banner" role="alert">
          {resolveError}
        </p>
      ) : null}
      {loading ? (
        <p className="loading-state" role="status">
          Loading disputes...
        </p>
      ) : null}
      {!loading && !loadError && disputes.length === 0 ? (
        <p className="empty-state">No disputes found.</p>
      ) : null}
      <ul className="dispute-list">
        {disputes.map((d) => (
          <li key={d.id} className="booking-card">
            <div className="lesson-card-top">
              <strong>Dispute #{d.id}</strong>
              <span className={`status-badge status-${d.status === "OPEN" ? "disputed" : "completed"}`}>
                {d.status}
              </span>
            </div>
            <p className="muted">
              Booking {d.bookingId} · Reason: {d.reason}
              {d.details ? ` — ${d.details}` : ""}
            </p>
            {d.status === "OPEN" ? (
              <div className="stack-form">
                <label className="field" htmlFor={`note-${d.id}`}>
                  <span>Resolution note (optional)</span>
                  <input
                    id={`note-${d.id}`}
                    value={notes[d.id] ?? ""}
                    onChange={(e) => setNotes((prev) => ({ ...prev, [d.id]: e.target.value }))}
                    disabled={busyId === d.id}
                  />
                </label>
                <div className="action-row">
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={busyId === d.id}
                    onClick={() => void handleResolve(d.id, "RESOLVED_REFUND")}
                  >
                    Refund
                  </button>
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={busyId === d.id}
                    onClick={() => void handleResolve(d.id, "RESOLVED_RELEASE")}
                  >
                    Release
                  </button>
                  <button
                    type="button"
                    className="btn-danger"
                    disabled={busyId === d.id}
                    onClick={() => void handleResolve(d.id, "NO_SHOW")}
                  >
                    No-show
                  </button>
                </div>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  )
}