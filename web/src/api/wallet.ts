import type { AuthSession, LedgerEntry, WalletBalance } from "../types/api"
import { apiRequest } from "./client"

export function getWalletBalance(session: AuthSession, fetchImpl: typeof fetch = fetch): Promise<WalletBalance> {
  return apiRequest<WalletBalance>("/api/wallet/balance", session, {}, fetchImpl)
}

export function listWalletTransactions(session: AuthSession, limit = 20, fetchImpl: typeof fetch = fetch): Promise<LedgerEntry[]> {
  return apiRequest<LedgerEntry[]>(`/api/wallet/transactions?limit=${limit}`, session, {}, fetchImpl)
}
