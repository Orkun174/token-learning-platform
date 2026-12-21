import { useCallback, useEffect, useState } from "react"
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

export function AdminDisputesView({ session, onUnauthorized }: AdminDisputesViewProps) {
  const [statusFilter, setStatusFilter] = useState("")
  const [disputes, setDisputes] = useState<Dispute[]>([])
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (session.role !== "ADMIN") {
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const items = await listAdminDisputes(session, { status: statusFilter || undefined, limit: 50 })
      setDisputes(items)
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return onUnauthorized()
      setError(err instanceof ApiError ? err.message : "Could not load disputes.")
    } finally {
      setLoading(false)
    }
  }, [session, statusFilter, onUnauthorized])

  useEffect(() => {
    void load()
  }, [load])

  async function handleResolve(disputeId: string, decision: DisputeResolutionDecision) {
    setBusyId(disputeId)
    setError(null)
    const note = notes[disputeId]?.trim()
    try {
      const updated = await resolveAdminDispute(session, disputeId, note ? { decision, note } : { decision })
      setDisputes((prev) => prev.map((item) => (item.id === disputeId ? updated : item)))
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return onUnauthorized()
      setError(err instanceof ApiError ? err.message : "Failed to resolve dispute.")
    } finally {
      setBusyId(null)
    }
  }

  if (session.role !== "ADMIN") {
    return (
      <p className="error-banner" role="alert">
        Admin access is required to view disputes.
      </p>
    )
  }

  return (
    <section className="panel" aria-labelledby="admin-disputes-heading">
      <div className="panel-header">
        <h2 id="admin-disputes-heading">Admin Disputes</h2>
        <select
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
      {error ? (
        <div className="error-banner" role="alert">
          <span>{error}</span>{" "}
          <button type="button" className="btn-secondary" onClick={() => void load()} disabled={loading}>
            Retry
          </button>
        </div>
      ) : null}
      {loading ? (
        <p className="muted" role="status">
          Loading disputes...
        </p>
      ) : null}
      {!loading && !error && disputes.length === 0 ? <p className="muted">No disputes found.</p> : null}
      <ul className="stack">
        {disputes.map((d) => (
          <li key={d.id} className="card">
            <div>
              <strong>Dispute #{d.id}</strong> · Booking {d.bookingId} · Status: {d.status}
            </div>
            <div className="muted">
              Reason: {d.reason}
              {d.details ? ` — ${d.details}` : ""}
            </div>
            {d.status === "OPEN" ? (
              <div className="stack">
                <label htmlFor={`note-${d.id}`}>Resolution note (optional)</label>
                <input
                  id={`note-${d.id}`}
                  value={notes[d.id] ?? ""}
                  onChange={(e) => setNotes((prev) => ({ ...prev, [d.id]: e.target.value }))}
                  disabled={busyId === d.id}
                />
                <div className="actions">
                  <button
                    type="button"
                    className="btn"
                    disabled={busyId === d.id}
                    onClick={() => void handleResolve(d.id, "RESOLVED_REFUND")}
                  >
                    Refund
                  </button>
                  <button
                    type="button"
                    className="btn"
                    disabled={busyId === d.id}
                    onClick={() => void handleResolve(d.id, "RESOLVED_RELEASE")}
                  >
                    Release
                  </button>
                  <button
                    type="button"
                    className="btn"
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