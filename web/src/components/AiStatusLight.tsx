import { useEffect, useState } from 'react'

type AiState = 'ok' | 'down' | 'checking'

export function AiStatusLight() {
  const [state, setState] = useState<AiState>('checking')

  useEffect(() => {
    let ignore = false
    const check = async () => {
      try {
        const response = await fetch('/api/ai-status')
        const data = (await response.json()) as { ok?: boolean }
        if (!ignore) setState(response.ok && data.ok === true ? 'ok' : 'down')
      } catch {
        if (!ignore) setState('down')
      }
    }
    void check()
    const timer = window.setInterval(check, 60_000)
    return () => {
      ignore = true
      window.clearInterval(timer)
    }
  }, [])

  const label =
    state === 'ok' ? 'AI services available' : state === 'down' ? 'AI services unavailable' : 'Checking AI services'
  const color = state === 'ok' ? 'bg-emerald-500' : state === 'down' ? 'bg-rose-500' : 'bg-amber-400'

  return (
    <span role="img" aria-label={label} title={label} className="inline-flex items-center px-1">
      <span aria-hidden="true" className={`w-2 h-2 rounded-full ${color} ring-1 ring-black/5 dark:ring-white/10`} />
    </span>
  )
}
