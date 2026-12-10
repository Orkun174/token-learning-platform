import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MyBookingsView } from './MyBookingsView'
import {
  getBooking,
  confirmBooking,
  cancelBooking,
  openDispute,
  rateBooking,
} from '../api/bookings'
import { ApiError } from '../api/client'
import type { AuthSession, Booking } from '../types/api'

vi.mock('../api/bookings', () => ({
  getBooking: vi.fn(),
  confirmBooking: vi.fn(),
  cancelBooking: vi.fn(),
  openDispute: vi.fn(),
  rateBooking: vi.fn(),
}))

const pupil: AuthSession = {
  accessToken: 'test-token',
  userId: 'pupil-1',
  role: 'USER',
}

const educator: AuthSession = {
  ...pupil,
  userId: 'educator-1',
}

const booking: Booking = {
  id: 'booking-1',
  lessonId: 'lesson-1',
  pupilId: pupil.userId,
  educatorId: educator.userId,
  startsAt: '2027-01-10T10:00:00Z',
  endsAt: '2027-01-10T11:00:00Z',
  tokenCost: 10,
  status: 'PENDING',
}

function renderView(
  bookings: Booking[] = [],
  session: AuthSession = pupil,
) {
  const onUpsertBooking = vi.fn()
  const onUnauthorized = vi.fn()

  render(
    <MyBookingsView
      session={session}
      bookings={bookings}
      onUpsertBooking={onUpsertBooking}
      onUnauthorized={onUnauthorized}
    />,
  )

  return { onUpsertBooking, onUnauthorized }
}

function lookup(id: string) {
  fireEvent.change(screen.getByLabelText('Booking ID'), {
    target: { value: id },
  })
  fireEvent.click(
    screen.getByRole('button', { name: 'Load Booking' }),
  )
}

describe('MyBookingsView', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it('displays an empty booking list', () => {
    renderView()

    expect(
      screen.getByText(/No bookings in this view/i),
    ).toBeInTheDocument()
  })

  it('filters bookings by status', () => {
    renderView([
      booking,
      {
        ...booking,
        id: 'booking-2',
        status: 'COMPLETED',
      },
    ])

    expect(
      screen.getByText('Booking booking-1'),
    ).toBeInTheDocument()

    expect(
      screen.getByText('Booking booking-2'),
    ).toBeInTheDocument()

    fireEvent.click(
      screen.getByRole('tab', { name: 'COMPLETED' }),
    )

    expect(
      screen.queryByText('Booking booking-1'),
    ).not.toBeInTheDocument()

    expect(
      screen.getByText('Booking booking-2'),
    ).toBeInTheDocument()
  })

  it('does not request a booking with an empty ID', () => {
    renderView()
    lookup('   ')

    expect(getBooking).not.toHaveBeenCalled()
  })

  it('loads a booking and trims its ID', async () => {
    vi.mocked(getBooking).mockResolvedValue(booking)

    const { onUpsertBooking } = renderView()
    lookup('  booking-1  ')

    await waitFor(() => {
      expect(getBooking).toHaveBeenCalledWith(
        pupil,
        'booking-1',
      )
      expect(onUpsertBooking).toHaveBeenCalledWith(booking)
    })

    expect(
      screen.getByLabelText('Booking ID'),
    ).toHaveValue('')
  })

  it('allows the educator to confirm a pending booking', async () => {
    const confirmed: Booking = {
      ...booking,
      status: 'CONFIRMED',
    }

    vi.mocked(confirmBooking).mockResolvedValue(confirmed)

    const { onUpsertBooking } = renderView(
      [booking],
      educator,
    )

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Confirm Booking',
      }),
    )

    expect(await screen.findByRole('status')).toHaveTextContent(
      /tokens held in escrow/i,
    )

    expect(confirmBooking).toHaveBeenCalledWith(
      educator,
      booking.id,
    )

    expect(onUpsertBooking).toHaveBeenCalledWith(confirmed)
  })

  it('does not allow the pupil to confirm a booking', () => {
    renderView([booking])

    expect(
      screen.queryByRole('button', {
        name: 'Confirm Booking',
      }),
    ).not.toBeInTheDocument()
  })

  it('allows a participant to cancel a booking', async () => {
    const cancelled: Booking = {
      ...booking,
      status: 'CANCELLED',
    }

    vi.mocked(cancelBooking).mockResolvedValue(cancelled)

    const { onUpsertBooking } = renderView([booking])

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Cancel Booking',
      }),
    )

    expect(await screen.findByRole('status')).toHaveTextContent(
      /Booking cancelled/i,
    )

    expect(cancelBooking).toHaveBeenCalledWith(
      pupil,
      booking.id,
    )

    expect(onUpsertBooking).toHaveBeenCalledWith(cancelled)
  })

  it('hides booking actions from unrelated users', () => {
    renderView([booking], {
      ...pupil,
      userId: 'unrelated-user',
    })

    expect(
      screen.queryByRole('button', {
        name: 'Confirm Booking',
      }),
    ).not.toBeInTheDocument()

    expect(
      screen.queryByRole('button', {
        name: 'Cancel Booking',
      }),
    ).not.toBeInTheDocument()
  })

  it('handles unauthorized API responses', async () => {
    vi.mocked(getBooking).mockRejectedValue(
      new ApiError(401, 'Unauthorized', 'UNAUTHORIZED'),
    )

    const { onUnauthorized } = renderView()

    lookup('booking-1')

    await waitFor(() => {
      expect(onUnauthorized).toHaveBeenCalledTimes(1)
    })
  })

  it('displays booking conflict details', async () => {
    vi.mocked(confirmBooking).mockRejectedValue(
      new ApiError(
        409,
        'Invalid booking status',
        'INVALID_STATUS_TRANSITION',
        'Booking is no longer pending.',
      ),
    )

    const { onUpsertBooking } = renderView(
      [booking],
      educator,
    )

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Confirm Booking',
      }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Invalid booking status: Booking is no longer pending.',
    )

    expect(onUpsertBooking).not.toHaveBeenCalled()
  })

  it('disables the lookup button during an API request', async () => {
    let resolveBooking!: (value: Booking) => void

    vi.mocked(getBooking).mockImplementation(
      () =>
        new Promise<Booking>((resolve) => {
          resolveBooking = resolve
        }),
    )

    renderView()
    lookup('booking-1')

    const button = screen.getByRole('button', {
      name: 'Load Booking',
    })

    expect(button).toBeDisabled()

    resolveBooking(booking)

    await waitFor(() => {
      expect(button).not.toBeDisabled()
    })
  })

  it('allows a pupil to submit a dispute', async () => {
    const confirmed: Booking = {
      ...booking,
      status: 'CONFIRMED',
    }

    vi.mocked(openDispute).mockResolvedValue({})

    const { onUpsertBooking } = renderView([confirmed])

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Open Dispute',
      }),
    )

    fireEvent.change(screen.getByLabelText('Dispute Reason'), {
      target: { value: 'LESSON_NOT_DELIVERED' },
    })

    fireEvent.change(screen.getByLabelText('Details'), {
      target: { value: '  Lesson was not delivered.  ' },
    })

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Submit Dispute',
      }),
    )

    expect(await screen.findByRole('status')).toHaveTextContent(
      /Dispute opened/i,
    )

    expect(openDispute).toHaveBeenCalledWith(
      pupil,
      booking.id,
      {
        reason: 'LESSON_NOT_DELIVERED',
        details: 'Lesson was not delivered.',
      },
    )

    expect(onUpsertBooking).toHaveBeenCalledWith({
      ...confirmed,
      status: 'DISPUTED',
    })
  })

  it('allows participants to rate a completed lesson', async () => {
    vi.mocked(rateBooking).mockResolvedValue({})

    renderView([
      {
        ...booking,
        status: 'COMPLETED',
      },
    ])

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Rate Participant',
      }),
    )

    fireEvent.change(screen.getByRole('spinbutton'), {
      target: { value: '4' },
    })

    fireEvent.change(screen.getByLabelText('Comment'), {
      target: { value: '  Good lesson  ' },
    })

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Submit Rating',
      }),
    )

    expect(await screen.findByRole('status')).toHaveTextContent(
      /rating has been recorded/i,
    )

    expect(rateBooking).toHaveBeenCalledWith(
      pupil,
      booking.id,
      {
        score: 4,
        comment: 'Good lesson',
      },
    )
  })
})
