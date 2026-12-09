import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CreateLessonView } from './CreateLessonView'
import { createLesson, getPriceSuggestion } from '../api/lessons'
import { ApiError } from '../api/client'
import type {
  AuthSession,
  LessonListing,
  PriceSuggestion,
} from '../types/api'

vi.mock('../api/lessons', () => ({
  createLesson: vi.fn(),
  getPriceSuggestion: vi.fn(),
}))

const session: AuthSession = {
  accessToken: 'test-token',
  userId: 'educator-1',
  role: 'USER',
}

const suggestion: PriceSuggestion = {
  subject: 'Programming',
  level: 'BEGINNER',
  suggestedPrice: 20,
  minPrice: 10,
  maxPrice: 30,
}

const lesson: LessonListing = {
  id: 'lesson-1',
  educatorId: session.userId,
  subject: 'Programming',
  level: 'BEGINNER',
  durationMinutes: 60,
  price: 20,
  description: 'Introduction to programming',
  educatorRating: 4.5,
  suggestedPrice: 20,
  priceIndicator: 'AROUND_AVERAGE',
}

function renderView() {
  const onCreated = vi.fn()
  const onUnauthorized = vi.fn()

  render(
    <CreateLessonView
      session={session}
      onCreated={onCreated}
      onUnauthorized={onUnauthorized}
    />,
  )

  return { onCreated, onUnauthorized }
}

function enterSubject(value = 'Programming') {
  fireEvent.change(screen.getByLabelText('Subject'), {
    target: { value },
  })
}

function requestGuidance() {
  fireEvent.click(
    screen.getByRole('button', {
      name: 'Get Suggested Price',
    }),
  )
}

function publishLesson() {
  fireEvent.click(
    screen.getByRole('button', {
      name: 'Publish Lesson',
    }),
  )
}

describe('CreateLessonView', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(getPriceSuggestion).mockResolvedValue(suggestion)
    vi.mocked(createLesson).mockResolvedValue(lesson)
  })

  it('requires a subject before requesting price guidance', () => {
    renderView()
    requestGuidance()

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Enter a subject before requesting price guidance.',
    )

    expect(getPriceSuggestion).not.toHaveBeenCalled()
  })

  it('rejects a whitespace-only subject', () => {
    renderView()
    enterSubject('   ')
    publishLesson()

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Subject is required.',
    )

    expect(createLesson).not.toHaveBeenCalled()
  })

  it('loads and displays the suggested price range', async () => {
    renderView()
    enterSubject()
    requestGuidance()

    expect(
      await screen.findByText(
        'Suggested: 20 tokens (Allowed: 10–30 tokens)',
      ),
    ).toBeInTheDocument()

    expect(getPriceSuggestion).toHaveBeenCalledWith(
      session,
      'Programming',
      'BEGINNER',
    )

    expect(
      screen.getByLabelText('Token Price'),
    ).toHaveValue(20)
  })

  it('applies the allowed price boundaries', async () => {
    renderView()
    enterSubject()
    requestGuidance()

    await screen.findByText(
      'Suggested: 20 tokens (Allowed: 10–30 tokens)',
    )

    const priceInput = screen.getByLabelText(
      'Token Price',
    ) as HTMLInputElement

    expect(priceInput).toHaveAttribute('min', '10')
    expect(priceInput).toHaveAttribute('max', '30')

    fireEvent.change(priceInput, {
      target: { value: '9' },
    })
    expect(priceInput.validity.rangeUnderflow).toBe(true)

    fireEvent.change(priceInput, {
      target: { value: '10' },
    })
    expect(priceInput.validity.valid).toBe(true)

    fireEvent.change(priceInput, {
      target: { value: '30' },
    })
    expect(priceInput.validity.valid).toBe(true)

    fireEvent.change(priceInput, {
      target: { value: '31' },
    })
    expect(priceInput.validity.rangeOverflow).toBe(true)
  })

  it('publishes a lesson with the correct form values', async () => {
    const { onCreated } = renderView()

    enterSubject('  Programming  ')

    fireEvent.change(screen.getByLabelText('Level'), {
      target: { value: 'INTERMEDIATE' },
    })

    fireEvent.change(
      screen.getByLabelText('Duration (minutes)'),
      {
        target: { value: '90' },
      },
    )

    fireEvent.change(
      screen.getByLabelText('Token Price'),
      {
        target: { value: '20' },
      },
    )

    fireEvent.change(
      screen.getByLabelText('Description (optional)'),
      {
        target: {
          value: '  Introduction to programming  ',
        },
      },
    )

    publishLesson()

    await waitFor(() => {
      expect(createLesson).toHaveBeenCalledWith(
        session,
        {
          subject: 'Programming',
          level: 'INTERMEDIATE',
          durationMinutes: 90,
          price: 20,
          description: 'Introduction to programming',
        },
      )

      expect(onCreated).toHaveBeenCalledWith(lesson)
    })
  })

  it('allows publishing without a description', async () => {
    const { onCreated } = renderView()
    enterSubject()
    publishLesson()

    await waitFor(() => {
      expect(createLesson).toHaveBeenCalledWith(
        session,
        {
          subject: 'Programming',
          level: 'BEGINNER',
          durationMinutes: 60,
          price: 10,
          description: undefined,
        },
      )

      expect(onCreated).toHaveBeenCalledWith(lesson)
    })
  })

  it('handles unauthorized price guidance requests', async () => {
    vi.mocked(getPriceSuggestion).mockRejectedValue(
      new ApiError(401, 'Unauthorized'),
    )

    const { onUnauthorized } = renderView()

    enterSubject()
    requestGuidance()

    await waitFor(() => {
      expect(onUnauthorized).toHaveBeenCalledTimes(1)
    })
  })

  it('displays price guidance API errors', async () => {
    vi.mocked(getPriceSuggestion).mockRejectedValue(
      new Error('Price suggestion unavailable'),
    )

    renderView()
    enterSubject()
    requestGuidance()

    expect(
      await screen.findByRole('alert'),
    ).toHaveTextContent('Price suggestion unavailable')
  })

  it('handles unexpected price guidance failures', async () => {
    vi.mocked(getPriceSuggestion).mockRejectedValue(
      'Unexpected failure',
    )

    renderView()
    enterSubject()
    requestGuidance()

    expect(
      await screen.findByRole('alert'),
    ).toHaveTextContent(
      'Could not fetch price suggestion.',
    )
  })

  it('handles unauthorized lesson creation requests', async () => {
    vi.mocked(createLesson).mockRejectedValue(
      new ApiError(401, 'Unauthorized'),
    )

    const { onUnauthorized, onCreated } = renderView()

    enterSubject()
    publishLesson()

    await waitFor(() => {
      expect(onUnauthorized).toHaveBeenCalledTimes(1)
    })

    expect(onCreated).not.toHaveBeenCalled()
  })

  it('displays price out of range error details', async () => {
    vi.mocked(createLesson).mockRejectedValue(
      new ApiError(
        400,
        'Price out of range',
        'PRICE_OUT_OF_RANGE',
        'Use the allowed token range.',
      ),
    )

    const { onCreated } = renderView()

    enterSubject()
    publishLesson()

    expect(
      await screen.findByRole('alert'),
    ).toHaveTextContent(
      'Price out of range: Use the allowed token range.',
    )

    expect(onCreated).not.toHaveBeenCalled()
  })

  it('displays lesson creation network errors', async () => {
    vi.mocked(createLesson).mockRejectedValue(
      new Error('Network error'),
    )

    const { onCreated } = renderView()

    enterSubject()
    publishLesson()

    expect(
      await screen.findByRole('alert'),
    ).toHaveTextContent('Network error')

    expect(onCreated).not.toHaveBeenCalled()
  })

  it('handles unexpected lesson creation failures', async () => {
    vi.mocked(createLesson).mockRejectedValue(
      'Unexpected failure',
    )

    renderView()
    enterSubject()
    publishLesson()

    expect(
      await screen.findByRole('alert'),
    ).toHaveTextContent('Failed to create lesson.')
  })
})
