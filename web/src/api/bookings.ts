import type { AuthSession, Booking, NewBooking, NewDispute, NewRating } from "../types/api"
import { apiRequest } from "./client"

export function listBookings(session: AuthSession, fetchImpl: typeof fetch = fetch): Promise<Booking[]> {
  return apiRequest<Booking[]>("/api/bookings", session, {}, fetchImpl)
}

export function createBooking(session: AuthSession, payload: NewBooking, fetchImpl: typeof fetch = fetch): Promise<Booking> {
  return apiRequest<Booking>("/api/bookings", session, { method: "POST", body: JSON.stringify(payload) }, fetchImpl)
}

export function getBooking(session: AuthSession, bookingId: string, fetchImpl: typeof fetch = fetch): Promise<Booking> {
  return apiRequest<Booking>(`/api/bookings/${encodeURIComponent(bookingId)}`, session, {}, fetchImpl)
}

export function confirmBooking(session: AuthSession, bookingId: string, fetchImpl: typeof fetch = fetch): Promise<Booking> {
  return apiRequest<Booking>(`/api/bookings/${encodeURIComponent(bookingId)}/confirm`, session, { method: "POST" }, fetchImpl)
}

export function cancelBooking(session: AuthSession, bookingId: string, fetchImpl: typeof fetch = fetch): Promise<Booking> {
  return apiRequest<Booking>(`/api/bookings/${encodeURIComponent(bookingId)}/cancel`, session, { method: "POST" }, fetchImpl)
}

export function openDispute(session: AuthSession, bookingId: string, payload: NewDispute, fetchImpl: typeof fetch = fetch): Promise<unknown> {
  return apiRequest<unknown>(`/api/bookings/${encodeURIComponent(bookingId)}/disputes`,  session, { method: "POST", body: JSON.stringify(payload) }, fetchImpl)
}

export function rateBooking(session: AuthSession, bookingId: string, payload: NewRating, fetchImpl: typeof fetch = fetch): Promise<unknown> {
  return apiRequest<unknown>(`/api/bookings/${encodeURIComponent(bookingId)}/ratings`, session, { method: "POST", body: JSON.stringify(payload) }, fetchImpl)
}
