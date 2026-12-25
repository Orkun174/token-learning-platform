import type { AuthSession, ProfileUpdateRequest, UserProfile } from '../types/api'
import { apiRequest } from './client'

export function getMyProfile(session: AuthSession, fetchImpl: typeof fetch = fetch): Promise<UserProfile> {
  return apiRequest<UserProfile>('/api/users/me', session, {}, fetchImpl)
}

export function updateMyProfile(
  session: AuthSession,
  payload: ProfileUpdateRequest,
  fetchImpl: typeof fetch = fetch,
): Promise<UserProfile> {
  return apiRequest<UserProfile>('/api/users/me', session, { method: 'PATCH', body: JSON.stringify(payload) }, fetchImpl)
}