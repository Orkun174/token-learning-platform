import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import App from './App'

describe('App', () => {
  it('renders the title and the API status', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve({ status: 'ok' }) }))
    render(<App />)
    expect(screen.getByRole('heading', { name: 'Token Learning Platform' })).toBeInTheDocument()
    expect(await screen.findByText('API online')).toBeInTheDocument()
    vi.unstubAllGlobals()
  })
})
