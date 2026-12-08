import { describe, expect, it, vi } from 'vitest'
import {
  createBooking,
  getBooking,
  confirmBooking,
  cancelBooking,
  openDispute,
  rateBooking,
} from './bookings'
import { ApiError } from './client'
import type {
  AuthSession,
  Booking,
  NewBooking,
  NewDispute,
  NewRating,
} from '../types/api'

const session: AuthSession = {
  accessToken: 'test-token',
  userId: 'pupil-1',
  role: 'USER',
}

const booking: Booking = {
  id: 'booking-1',
  lessonId: 'lesson-1',
  pupilId: 'pupil-1',
  educatorId: 'educator-1',
  startsAt: '2027-01-10T10:00:00Z',
  endsAt: '2027-01-10T11:00:00Z',
  tokenCost: 10,
  status: 'PENDING',
}

function mockResponse(data: unknown, status = 200) {
  return vi.fn<typeof fetch>().mockResolvedValue(
    new Response(JSON.stringify(data), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  )
}

describe('Booking API', () => {
  it('creates a booking with the correct payload and token', async () => {
    const payload: NewBooking = {
      lessonId: booking.lessonId,
      startsAt: booking.startsAt,
    }

    const fetchMock = mockResponse(booking, 201)

    const result = await createBooking(
      session, payload, fetchMock,
    )

    expect(result).toEqual(booking)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/bookings',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    )

    const headers = new Headers(
      fetchMock.mock.calls[0][1]?.headers,
    )

    expect(headers.get('Authorization')).toBe(
      'Bearer test-token',
    )
    expect(headers.get('Content-Type')).toBe(
      'application/json',
    )
  })

  it('retrieves a booking by its ID', async () => {
    const fetchMock = mockResponse(booking)

    const result = await getBooking(
      session, booking.id, fetchMock,
    )

    expect(result).toEqual(booking)
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/bookings/booking-1',
      expect.any(Object),
    )
  })

  it('encodes special characters in booking IDs', async () => {
    const fetchMock = mockResponse(booking)

    await getBooking(session, 'booking/1', fetchMock)

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/bookings/booking%2F1',
      expect.any(Object),
    )
  })

  it('confirms a pending booking', async () => {
    const confirmed = {
      ...booking,
      status: 'CONFIRMED',
    }

    const fetchMock = mockResponse(confirmed)

    const result = await confirmBooking(
      session, booking.id, fetchMock,
    )

    expect(result.status).toBe('CONFIRMED')
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/bookings/booking-1/confirm',
      expect.objectContaining({ method: 'POST' }),
    )
  })

  it('cancels a booking using the correct endpoint', async () => {
    const fetchMock = mockResponse({
      ...booking,
      status: 'CANCELLED',
    })

    const result = await cancelBooking(
      session, booking.id, fetchMock,
    )

    expect(result.status).toBe('CANCELLED')
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/bookings/booking-1/cancel',
      expect.objectContaining({ method: 'POST' }),
    )
  })

  it('sends the correct dispute payload', async () => {
    const payload: NewDispute = {
      reason: 'EDUCATOR_ABSENT',
      details: 'The educator did not attend.',
    }

    const response = { id: 'dispute-1' }
    const fetchMock = mockResponse(response, 201)

    expect(
      await openDispute(
        session, booking.id, payload, fetchMock,
      ),
    ).toEqual(response)

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/bookings/booking-1/disputes',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    )
  })

  it('sends the correct rating payload', async () => {
    const payload: NewRating = {
      score: 5,
      comment: 'Great lesson',
    }

    const response = { id: 'rating-1' }
    const fetchMock = mockResponse(response, 201)

    expect(
      await rateBooking(
        session, booking.id, payload, fetchMock,
      ),
    ).toEqual(response)

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/bookings/booking-1/ratings',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    )
  })

  it.each([
    [401, 'UNAUTHORIZED'],
    [403, 'SELF_BOOKING_NOT_ALLOWED'],
    [403, 'REPEAT_LIMIT_REACHED'],
    [409, 'SLOT_UNAVAILABLE'],
    [409, 'INSUFFICIENT_TOKENS'],
  ])('preserves API error %i with code %s', async (status, code) => {
    const fetchMock = mockResponse(
      { title: 'Booking failed', status, code },
      status,
    )

    const request = createBooking(
      session,
      {
        lessonId: booking.lessonId,
        startsAt: booking.startsAt,
      },
      fetchMock,
    )

    await expect(request).rejects.toBeInstanceOf(ApiError)
    await expect(request).rejects.toMatchObject({
      status,
      code,
    })
  })

  it('preserves invalid status transition errors', async () => {
    const fetchMock = mockResponse(
      {
        title: 'Invalid booking status',
        status: 409,
        code: 'INVALID_STATUS_TRANSITION',
      },
      409,
    )

    await expect(
      confirmBooking(session, booking.id, fetchMock),
    ).rejects.toMatchObject({
      status: 409,
      code: 'INVALID_STATUS_TRANSITION',
    })
  })

  it('handles non-JSON error responses', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response('Service unavailable', { status: 503 }),
    )

    await expect(
      getBooking(session, booking.id, fetchMock),
    ).rejects.toMatchObject({
      status: 503,
      message: 'Request failed (503)',
    })
  })

  it('propagates network failures', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockRejectedValue(
      new Error('Network error'),
    )

    await expect(
      getBooking(session, booking.id, fetchMock),
    ).rejects.toThrow('Network error')
  })
})
