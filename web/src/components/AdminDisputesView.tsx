import { useCallback, useEffect, useState } from "react"
import { listAdminDisputes, resolveAdminDispute } from "../api/adminDisputes"
import { ApiError } from "../api/client"
import type { AuthSession, Dispute, DisputeResolutionAction } from "../types/api"

interface AdminDisputesViewProps {
  session: AuthSession
  onUnauthorized: () => void
}

export function AdminDisputesView({ session, onUnauthorized }: AdminDisputesViewProps) {
  const [statusFilter, setStatusFilter] = useState("")
  const [disputes, setDisputes] = useState<Dispute[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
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

  useEffect(() => { void load() }, [load])

  async function handleResolve(disputeId: string, action: DisputeResolutionAction) {
    setBusyId(disputeId)
    setError(null)
    try {
      const updated = await resolveAdminDispute(session, disputeId, { action })
      setDisputes((prev) => prev.map((item) => (item.id === disputeId ? updated : item)))
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return onUnauthorized()
      setError(err instanceof ApiError ? err.message : "Failed to resolve dispute.")
    } finally {
      setBusyId(null)
    }
  }

  if (session.role !== "ADMIN") {
    return <p className="error-banner" role="alert">Admin access is required to view disputes.</p>
  }

  return (
    <section className="panel" aria-labelledby="admin-disputes-heading">
      <div className="panel-header">
        <h2 id="admin-disputes-heading">Admin Disputes</h2>
        <select aria-label="Filter disputes by status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">All statuses</option>
          <option value="OPEN">OPEN</option>
          <option value="RESOLVED_REFUND">RESOLVED_REFUND</option>
          <option value="RESOLVED_RELEASE">RESOLVED_RELEASE</option>
          <option value="REJECTED">REJECTED</option>
        </select>
      </div>
      {error ? <p className="error-banner" role="alert">{error}</p> : null}
      {loading ? <p className="muted">Loading disputes...</p> : null}
      {!loading && disputes.length === 0 ? <p className="muted">No disputes found.</p> : null}
      <ul className="stack">
        {disputes.map((d) => (
          <li key={d.id} className="card">
            <div><strong>Dispute #{d.id}</strong> · Booking {d.bookingId} · Status: {d.status}</div>
            <div className="muted">Reason: {d.reason}{d.details ? ` — ${d.details}` : ""}</div>
            <div className="actions">
              <button type="button" className="btn" disabled={busyId === d.id} onClick={() => void handleResolve(d.id, "REFUND")}>Refund</button>
              <button type="button" className="btn" disabled={busyId === d.id} onClick={() => void handleResolve(d.id, "RELEASE")}>Release</button>
              <button type="button" className="btn" disabled={busyId === d.id} onClick={() => void handleResolve(d.id, "REJECT")}>Reject</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}