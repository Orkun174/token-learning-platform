import { describe, expect, it, vi } from 'vitest'
import { checkApiHealth } from './health'

const response = (ok: boolean, body: unknown) =>
  ({ ok, json: () => Promise.resolve(body) }) as Response

describe('checkApiHealth', () => {
  it('is online when the API reports ok', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(response(true, { status: 'ok' }))
    await expect(checkApiHealth(fetchImpl)).resolves.toBe('online')
    expect(fetchImpl).toHaveBeenCalledWith('/api/health')
  })

  it('is offline when the API returns an error status', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(response(false, {}))
    await expect(checkApiHealth(fetchImpl)).resolves.toBe('offline')
  })

  it('is offline when the body is not ok', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(response(true, { status: 'down' }))
    await expect(checkApiHealth(fetchImpl)).resolves.toBe('offline')
  })

  it('is offline when the request fails', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error('network'))
    await expect(checkApiHealth(fetchImpl)).resolves.toBe('offline')
  })
})
