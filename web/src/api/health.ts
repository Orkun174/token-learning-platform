export type ApiState = 'online' | 'offline'

/** Calls GET /api/health and reports whether the API answers. */
export async function checkApiHealth(fetchImpl: typeof fetch = fetch): Promise<ApiState> {
  try {
    const res = await fetchImpl('/api/health')
    if (!res.ok) return 'offline'
    const body = (await res.json()) as { status?: string }
    return body.status === 'ok' ? 'online' : 'offline'
  } catch {
    return 'offline'
  }
}
