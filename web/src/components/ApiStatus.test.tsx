import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ApiStatus } from './ApiStatus'

describe('ApiStatus', () => {
  it('shows checking first, then online', async () => {
    render(<ApiStatus check={() => Promise.resolve('online')} />)
    expect(screen.getByRole('status')).toHaveTextContent('Checking API')
    expect(await screen.findByText('API online')).toBeInTheDocument()
  })

  it('shows offline when the API does not answer', async () => {
    render(<ApiStatus check={() => Promise.resolve('offline')} />)
    expect(await screen.findByText('API offline')).toBeInTheDocument()
  })
})
