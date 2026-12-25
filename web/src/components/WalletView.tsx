import { useEffect, useState } from "react"
import { ApiError } from "../api/client"
import { getWalletBalance, listWalletTransactions } from "../api/wallet"
import type { AuthSession, LedgerEntry, WalletBalance } from "../types/api"

interface WalletViewProps { session: AuthSession; onUnauthorized: () => void }

const ENTRY_LABELS: Record<LedgerEntry["type"], string> = {
  WELCOME_GRANT: "Welcome Grant",
  ESCROW_HOLD: "Escrow Hold",
  ESCROW_RELEASE: "Escrow Release",
  ESCROW_REFUND: "Escrow Refund",
  CONTENT_REWARD: "Content Reward",
  ADMIN_CORRECTION: "Admin Correction",
}

export function WalletView({ session, onUnauthorized }: WalletViewProps) {
  const [balance, setBalance] = useState<WalletBalance | null>(null)
  const [entries, setEntries] = useState<LedgerEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  async function loadWallet() {
    setLoading(true)
    setError(null)
    try {
      const [bal, txns] = await Promise.all([getWalletBalance(session), listWalletTransactions(session)])
      setBalance(bal)
      setEntries(txns)
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { onUnauthorized(); return }
      setError(err instanceof Error ? err.message : "Failed to load wallet.")
    } finally { setLoading(false) }
  }

  useEffect(() => { void loadWallet() }, [session.accessToken])

  return (
    <section className="card" aria-labelledby="wallet-heading">
      <div className="section-header">
        <div><p className="eyebrow">Token Ledger</p><h2 id="wallet-heading">Wallet &amp; Escrow</h2></div>
        <button type="button" className="btn-secondary" onClick={() => void loadWallet()} disabled={loading}>Refresh</button>
      </div>
      {error ? (
        <div role="alert" className="error-banner">
          <span>{error}</span>
          <button type="button" className="btn-secondary" onClick={() => void loadWallet()} disabled={loading}>Retry</button>
        </div>
      ) : null}
      <div className="balance-grid">
        <div className="stat-card"><span className="stat-label">Available Balance</span><strong data-testid="available-balance">{balance ? `${balance.tokenBalance} tokens` : "—"}</strong></div>
        <div className="stat-card"><span className="stat-label">Held in Escrow</span><strong data-testid="held-tokens">{balance ? `${balance.heldTokens} tokens` : "—"}</strong></div>
      </div>
      <h3>Recent Transactions</h3>
      {loading ? <p className="loading-state" role="status">Loading ledger...</p> : entries.length === 0 ? <p className="empty-state">No token transactions yet.</p> : (
        <ul className="ledger-list">
          {entries.map((entry) => (
            <li key={entry.id} className="ledger-item">
              <div className="ledger-meta"><strong>{ENTRY_LABELS[entry.type]}</strong><span className="muted">{entry.bookingId ? `Booking ${entry.bookingId}` : "Account ledger"} · {new Date(entry.createdAt).toLocaleString()}</span></div>
              <span className={entry.amount >= 0 ? "amount-credit" : "amount-debit"}>{entry.amount >= 0 ? `+${entry.amount}` : entry.amount} tokens</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
