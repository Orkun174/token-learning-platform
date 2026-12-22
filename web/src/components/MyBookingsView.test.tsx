import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MyBookingsView } from './MyBookingsView'
import {
  listBookings,
  confirmBooking,
  openDispute,
  rateBooking,
  cancelBooking,
} from '../api/bookings'
import { ApiError } from '../api/client'
import type { AuthSession, Booking } from '../types/api'

vi.mock('../api/bookings', () => ({
  listBookings: vi.fn(),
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
  meetingLink: null,
}

function renderView(
  bookings: Booking[] = [],
  session: AuthSession = pupil,
) {
  const onSetBookings = vi.fn()
  const onUpsertBooking = vi.fn()
  const onUnauthorized = vi.fn()

  render(
    <MyBookingsView
      session={session}
      bookings={bookings}
      onSetBookings={onSetBookings}
      onUpsertBooking={onUpsertBooking}
      onUnauthorized={onUnauthorized}
    />,
  )

  return { onSetBookings, onUpsertBooking, onUnauthorized }
}

describe('MyBookingsView', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(listBookings).mockResolvedValue([])
  })

  it('automatically fetches user bookings on mount without asking for an ID', async () => {
    vi.mocked(listBookings).mockResolvedValue([booking])
    const { onSetBookings } = renderView()
    expect(screen.queryByLabelText('Booking ID')).not.toBeInTheDocument()
    await waitFor(() => {
      expect(listBookings).toHaveBeenCalledWith(pupil)
      expect(onSetBookings).toHaveBeenCalledWith([booking])
    })
  })

  it('displays an empty booking list after loading', async () => {
    renderView()
    expect(await screen.findByText(/No bookings in this view/i)).toBeInTheDocument()
  })

  it('filters bookings by status', async () => {
    renderView([booking, { ...booking, id: 'booking-2', status: 'COMPLETED' }])
    await waitFor(() => expect(listBookings).toHaveBeenCalledTimes(1))
    expect(screen.getByText('Booking booking-1')).toBeInTheDocument()
    expect(screen.getByText('Booking booking-2')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'COMPLETED' }))
    expect(screen.queryByText('Booking booking-1')).not.toBeInTheDocument()
    expect(screen.getByText('Booking booking-2')).toBeInTheDocument()
  })

  it('shows "Join lesson" opening in a new tab only for CONFIRMED bookings', async () => {
    renderView([
      { ...booking, id: 'booking-pending', status: 'PENDING', meetingLink: 'https://meet.tokenlearning.local/booking-pending' },
      { ...booking, id: 'booking-confirmed', status: 'CONFIRMED', meetingLink: 'https://meet.tokenlearning.local/booking-confirmed' },
      { ...booking, id: 'booking-cancelled', status: 'CANCELLED', meetingLink: 'https://meet.tokenlearning.local/booking-cancelled' },
      { ...booking, id: 'booking-completed', status: 'COMPLETED', meetingLink: 'https://meet.tokenlearning.local/booking-completed' },
    ])
    await waitFor(() => expect(listBookings).toHaveBeenCalledTimes(1))
    const joinLinks = screen.getAllByRole('link', { name: 'Join lesson' })
    expect(joinLinks).toHaveLength(1)
    expect(joinLinks[0]).toHaveAttribute('href', 'https://meet.tokenlearning.local/booking-confirmed')
    expect(joinLinks[0]).toHaveAttribute('target', '_blank')
    expect(joinLinks[0]).toHaveAttribute('rel', 'noreferrer')
    expect(screen.getByText('The first person to join must sign in to Jitsi (Google, GitHub or Facebook).')).toBeInTheDocument()
  })

  it('allows the educator to confirm a pending booking', async () => {
    const confirmed: Booking = { ...booking, status: 'CONFIRMED', meetingLink: 'https://meet.tokenlearning.local/booking-1' }
    vi.mocked(confirmBooking).mockResolvedValue(confirmed)
    const { onUpsertBooking } = renderView([booking], educator)
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm Booking' }))
    expect(await screen.findByRole('status')).toHaveTextContent(/tokens held in escrow/i)
    expect(confirmBooking).toHaveBeenCalledWith(educator, booking.id)
    expect(onUpsertBooking).toHaveBeenCalledWith(confirmed)
  })

  it('allows a pupil to submit a dispute', async () => {
    const confirmed: Booking = { ...booking, status: 'CONFIRMED' }
    vi.mocked(openDispute).mockResolvedValue({})
    const { onUpsertBooking } = renderView([confirmed])
    fireEvent.click(await screen.findByRole('button', { name: 'Open Dispute' }))
    fireEvent.change(screen.getByLabelText('Dispute Reason'), { target: { value: 'LESSON_NOT_DELIVERED' } })
    fireEvent.change(screen.getByLabelText('Details'), { target: { value: '  Lesson was not delivered.  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Submit Dispute' }))
    expect(await screen.findByRole('status')).toHaveTextContent(/Dispute opened/i)
    expect(openDispute).toHaveBeenCalledWith(pupil, booking.id, { reason: 'LESSON_NOT_DELIVERED', details: 'Lesson was not delivered.' })
    expect(onUpsertBooking).toHaveBeenCalledWith({ ...confirmed, status: 'DISPUTED' })
  })

  it('allows participants to rate a completed lesson', async () => {
    vi.mocked(rateBooking).mockResolvedValue({})
    renderView([booking, { ...booking, id: 'booking-2', status: 'COMPLETED' }])
    fireEvent.click(await screen.findByRole('button', { name: 'Rate Participant' }))
    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '4' } })
    fireEvent.change(screen.getByLabelText('Comment'), { target: { value: '  Good lesson  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Submit Rating' }))
    expect(await screen.findByRole('status')).toHaveTextContent(/rating has been recorded/i)
    expect(rateBooking).toHaveBeenCalledWith(pupil, 'booking-2', { score: 4, comment: 'Good lesson' })
  })

  it('allows cancelling a pending booking without claiming tokens were refunded', async () => {
    const cancelled: Booking = { ...booking, status: 'CANCELLED' }
    vi.mocked(cancelBooking).mockResolvedValue(cancelled)
    const { onUpsertBooking } = renderView([booking])
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel Booking' }))
    const status = await screen.findByRole('status')
    expect(status).toHaveTextContent('Booking cancelled. No tokens were held.')
    expect(status).not.toHaveTextContent(/held tokens refunded/i)
    expect(cancelBooking).toHaveBeenCalledWith(pupil, booking.id)
    expect(onUpsertBooking).toHaveBeenCalledWith(cancelled)
  })

  it('shows refund message when cancelling a confirmed booking', async () => {
    const confirmed: Booking = { ...booking, status: 'CONFIRMED' }
    const cancelled: Booking = { ...booking, status: 'CANCELLED' }
    vi.mocked(cancelBooking).mockResolvedValue(cancelled)
    renderView([confirmed])
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel Booking' }))
    expect(await screen.findByRole('status')).toHaveTextContent(/held tokens refunded/i)
  })

  it('reloads bookings and refreshes balance when Refresh is clicked', async () => {
    vi.mocked(listBookings).mockResolvedValue([booking])
    const onBalanceChange = vi.fn()
    render(
      <MyBookingsView
        session={pupil}
        bookings={[booking]}
        onSetBookings={vi.fn()}
        onUpsertBooking={vi.fn()}
        onBalanceChange={onBalanceChange}
        onUnauthorized={vi.fn()}
      />,
    )
    await waitFor(() => expect(listBookings).toHaveBeenCalledTimes(1))
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
    await waitFor(() => expect(listBookings).toHaveBeenCalledTimes(2))
    expect(onBalanceChange).toHaveBeenCalledTimes(1)
  })

  it('calls onUnauthorized on 401 and displays API error detail on other errors', async () => {
    vi.mocked(listBookings).mockRejectedValueOnce(new ApiError(401, 'Unauthorized', 'UNAUTHORIZED', 'Expired'))
    const { onUnauthorized } = renderView()
    await waitFor(() => expect(onUnauthorized).toHaveBeenCalledTimes(1))

    vi.mocked(confirmBooking).mockRejectedValueOnce(new ApiError(409, 'Conflict', 'INVALID_STATUS_TRANSITION', 'Already confirmed'))
    renderView([booking], educator)
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm Booking' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/Already confirmed/i)
  })
  it('calls onUnauthorized on 401 and displays detail on 409 conflict', async () => {
    vi.mocked(listBookings).mockRejectedValueOnce(new ApiError(401, 'Unauthorized', 'UNAUTHORIZED', 'Expired'))
    const { onUnauthorized } = renderView()
    await waitFor(() => expect(onUnauthorized).toHaveBeenCalledTimes(1))
    vi.mocked(listBookings).mockResolvedValueOnce([booking])
    vi.mocked(confirmBooking).mockRejectedValueOnce(new ApiError(409, 'Conflict', 'INVALID_STATUS_TRANSITION', 'Already confirmed'))
    renderView([booking], educator)
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm Booking' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/Already confirmed/i)
  })
  it('hides Confirm Booking button for pupils', async () => {
    renderView([booking], pupil)
    await waitFor(() => expect(listBookings).toHaveBeenCalledTimes(1))
    expect(screen.queryByRole('button', { name: 'Confirm Booking' })).not.toBeInTheDocument()
  })

  it('prevents unrelated users from performing booking actions', async () => {
    const outsider: AuthSession = { ...pupil, userId: 'outsider-1' }
    renderView([
      { ...booking, id: 'booking-pending', status: 'PENDING' },
      { ...booking, id: 'booking-confirmed', status: 'CONFIRMED' },
      { ...booking, id: 'booking-completed', status: 'COMPLETED' },
    ], outsider)
    await waitFor(() => expect(listBookings).toHaveBeenCalledTimes(1))
    expect(screen.queryByRole('button', { name: 'Confirm Booking' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancel Booking' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Open Dispute' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Rate Participant' })).not.toBeInTheDocument()
  })

  it('shows retry button when fetching bookings fails', async () => {
    vi.mocked(listBookings)
      .mockRejectedValueOnce(new Error('Bookings service down'))
      .mockResolvedValueOnce([booking])
    const { onSetBookings } = renderView()

    expect(await screen.findByRole('alert')).toHaveTextContent('Bookings service down')
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

    await waitFor(() => expect(onSetBookings).toHaveBeenCalledWith([booking]))
  })
})
