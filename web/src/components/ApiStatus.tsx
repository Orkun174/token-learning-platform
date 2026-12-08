import { useEffect, useState } from 'react'
import { checkApiHealth, type ApiState } from '../api/health'

const LABELS: Record<ApiState | 'checking', string> = {
  checking: 'Checking API…',
  online: 'API online',
  offline: 'API offline',
}

export function ApiStatus({ check = checkApiHealth }: { check?: () => Promise<ApiState> }) {
  const [state, setState] = useState<ApiState | 'checking'>('checking')

  useEffect(() => {
    let active = true
    void check().then((result) => {
      if (active) setState(result)
    })
    return () => {
      active = false
    }
  }, [check])

  return (
    <p role="status" data-state={state}>
      {LABELS[state]}
    </p>
  )
}
