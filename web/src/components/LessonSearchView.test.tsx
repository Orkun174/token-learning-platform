import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LessonSearchView } from './LessonSearchView'
import { searchLessons } from '../api/lessons'
import { ApiError } from '../api/client'
import type { AuthSession } from '../types/api'

vi.mock('../api/lessons', () => ({
  searchLessons: vi.fn(),
}))

const session: AuthSession = {
  accessToken: 'test-token',
  userId: 'pupil-1',
  role: 'USER',
}

function renderView() {
  const onSelectLesson = vi.fn()
  const onCreateNew = vi.fn()
  const onUnauthorized = vi.fn()

  render(
    <LessonSearchView
      session={session}
      onSelectLesson={onSelectLesson}
      onCreateNew={onCreateNew}
      onUnauthorized={onUnauthorized}
    />,
  )

  return {
    onSelectLesson,
    onCreateNew,
    onUnauthorized,
  }
}

async function waitForSearch() {
  await waitFor(() => {
    expect(
      screen.getByRole('button', { name: 'Search' }),
    ).toBeEnabled()
  })
}

describe('LessonSearchView', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(searchLessons).mockResolvedValue([])
  })

  it('loads lessons when the view opens', async () => {
    renderView()
    await waitForSearch()

    expect(searchLessons).toHaveBeenCalledTimes(1)

    expect(searchLessons).toHaveBeenCalledWith(
      session,
      {
        subject: '',
        level: '',
        maxPrice: undefined,
        minRating: undefined,
        from: undefined,
        to: undefined,
      },
    )
  })

  it('displays a message when no lessons match', async () => {
    renderView()

    expect(
      await screen.findByText(
        'No lessons match your filters.',
      ),
    ).toBeInTheDocument()
  })

  it('submits subject and level filters', async () => {
    renderView()
    await waitForSearch()

    fireEvent.change(
      screen.getByLabelText('Subject'),
      {
        target: { value: 'Programming' },
      },
    )

    fireEvent.change(
      screen.getByLabelText('Level'),
      {
        target: { value: 'BEGINNER' },
      },
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'Search' }),
    )

    await waitFor(() => {
      expect(searchLessons).toHaveBeenLastCalledWith(
        session,
        expect.objectContaining({
          subject: 'Programming',
          level: 'BEGINNER',
        }),
      )
    })

    await waitForSearch()
  })

  it('converts price and rating filters to numbers', async () => {
    renderView()
    await waitForSearch()

    fireEvent.change(
      screen.getByLabelText('Max Price (tokens)'),
      {
        target: { value: '20' },
      },
    )

    fireEvent.change(
      screen.getByLabelText('Min Rating'),
      {
        target: { value: '4.5' },
      },
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'Search' }),
    )

    await waitFor(() => {
      expect(searchLessons).toHaveBeenLastCalledWith(
        session,
        expect.objectContaining({
          maxPrice: 20,
          minRating: 4.5,
        }),
      )
    })

    await waitForSearch()
  })

  it('submits the selected availability dates', async () => {
    renderView()
    await waitForSearch()

    fireEvent.change(
      screen.getByLabelText('Available From'),
      {
        target: { value: '2027-01-10T09:00' },
      },
    )

    fireEvent.change(
      screen.getByLabelText('Available To'),
      {
        target: { value: '2027-01-10T18:00' },
      },
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'Search' }),
    )

    await waitFor(() => {
      expect(searchLessons).toHaveBeenLastCalledWith(
        session,
        expect.objectContaining({
          from: '2027-01-10T09:00',
          to: '2027-01-10T18:00',
        }),
      )
    })

    await waitForSearch()
  })

  it('clears filters when reset is clicked', async () => {
    renderView()
    await waitForSearch()

    fireEvent.change(
      screen.getByLabelText('Subject'),
      {
        target: { value: 'Mathematics' },
      },
    )

    fireEvent.change(
      screen.getByLabelText('Level'),
      {
        target: { value: 'ADVANCED' },
      },
    )

    fireEvent.change(
      screen.getByLabelText('Max Price (tokens)'),
      {
        target: { value: '15' },
      },
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'Reset' }),
    )

    expect(
      screen.getByLabelText('Subject'),
    ).toHaveValue('')

    expect(
      screen.getByLabelText('Level'),
    ).toHaveValue('')

    expect(
      screen.getByLabelText('Max Price (tokens)'),
    ).toHaveValue(null)

    await waitFor(() => {
      expect(searchLessons).toHaveBeenLastCalledWith(
        session,
        {},
      )
    })

    await waitForSearch()
  })

  it('handles unauthorized API responses', async () => {
    vi.mocked(searchLessons).mockRejectedValue(
      new ApiError(401, 'Unauthorized'),
    )

    const { onUnauthorized } = renderView()

    await waitFor(() => {
      expect(onUnauthorized).toHaveBeenCalledTimes(1)
    })

    await waitForSearch()
  })

  it('displays API error messages', async () => {
    vi.mocked(searchLessons).mockRejectedValue(
      new ApiError(400, 'Invalid search filters'),
    )

    renderView()

    expect(
      await screen.findByRole('alert'),
    ).toHaveTextContent('Invalid search filters')
  })

  it('displays network error messages', async () => {
    vi.mocked(searchLessons).mockRejectedValue(
      new Error('Network error'),
    )

    renderView()

    expect(
      await screen.findByRole('alert'),
    ).toHaveTextContent('Network error')
  })

  it('handles unexpected errors and retries', async () => {
    vi.mocked(searchLessons)
      .mockRejectedValueOnce('Unexpected failure')
      .mockResolvedValueOnce([])

    renderView()

    expect(
      await screen.findByRole('alert'),
    ).toHaveTextContent('Failed to load lessons.')

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByText('No lessons match your filters.')).toBeInTheDocument()
  })

  it('opens the lesson creation view', async () => {
    const { onCreateNew } = renderView()
    await waitForSearch()

    fireEvent.click(
      screen.getByRole('button', {
        name: /Offer a Lesson/i,
      }),
    )

    expect(onCreateNew).toHaveBeenCalledTimes(1)
  })

  it('shows educatorName when available and falls back to educatorId', async () => {
    vi.mocked(searchLessons).mockResolvedValue([
      {
        id: 'lsn-1',
        educatorId: 'edu-1',
        educatorName: 'Ayşe Kaya',
        subject: 'Physics',
        level: 'BEGINNER',
        durationMinutes: 60,
        price: 10,
        suggestedPrice: 10,
        priceIndicator: 'AROUND_AVERAGE',
      },
      {
        id: 'lsn-2',
        educatorId: 'edu-2',
        subject: 'Chemistry',
        level: 'INTERMEDIATE',
        durationMinutes: 45,
        price: 12,
        suggestedPrice: 12,
        priceIndicator: 'AROUND_AVERAGE',
      },
    ])

    renderView()

    expect(await screen.findByText(/Educator Ayşe Kaya/)).toBeInTheDocument()
    expect(screen.getByText(/Educator edu-2/)).toBeInTheDocument()
  })
})
