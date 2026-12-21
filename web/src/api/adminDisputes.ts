import type { AuthSession, Dispute, ResolveDisputeRequest } from '../types/api'
import { apiRequest } from './client'

export function listAdminDisputes(
  session: AuthSession,
  params?: { status?: string; limit?: number },
  fetchImpl: typeof fetch = fetch,
): Promise<Dispute[]> {
  const query = new URLSearchParams()
  if (params?.status) query.set('status', params.status)
  if (params?.limit !== undefined) query.set('limit', String(params.limit))
  const suffix = query.toString() ? `?${query.toString()}` : ''
  return apiRequest<Dispute[]>(`/api/admin/disputes${suffix}`, session, {}, fetchImpl)
}

export function resolveAdminDispute(
  session: AuthSession,
  disputeId: string,
  payload: ResolveDisputeRequest,
  fetchImpl: typeof fetch = fetch,
): Promise<Dispute> {
  return apiRequest<Dispute>(
    `/api/admin/disputes/${encodeURIComponent(disputeId)}/resolution`,
    session,
    { method: 'POST', body: JSON.stringify(payload) },
    fetchImpl,
  )
}