interface Env {
  // Shared platform LLM contract (DeepRelay by default).
  LLM_API_BASE_URL?: string
  LLM_API_KEY?: string
  LLM_MODEL?: string
  // App-specific overrides.
  AI_API_BASE_URL?: string
  AI_API_KEY?: string
  AI_MODEL?: string
  // Legacy names kept as a fallback.
  OPENAI_API_KEY?: string
  OPENAI_BASE_URL?: string
  OPENAI_MODEL?: string
}

const DEFAULT_BASE = 'https://api.deeprelay.ai/v1'
const DEFAULT_MODEL = 'deeprelay/deepseek-v4.1-flash'

// Local shape instead of the PagesFunction global: this file is type-checked
// through the src test import, and the app tsconfig has no Workers types.
type PagesContext = { request: Request; env: Env }

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'access-control-allow-origin': '*',
      'x-content-type-options': 'nosniff',
    },
  })

// ponytail: probes one OpenAI-compatible endpoint; add per-service probes if more providers are configured.
export const onRequestGet = async ({ env }: PagesContext): Promise<Response> => {

  const apiKey = env.AI_API_KEY || env.LLM_API_KEY || env.OPENAI_API_KEY
  if (!apiKey) return json({ ok: false, reason: 'not configured' })

  const base = (env.AI_API_BASE_URL || env.LLM_API_BASE_URL || env.OPENAI_BASE_URL || DEFAULT_BASE).replace(/\/+$/, '')
  const model = env.AI_MODEL || env.LLM_MODEL || env.OPENAI_MODEL || DEFAULT_MODEL

  try {
    const response = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({ model, messages: [{ role: 'user', content: 'ping' }], max_tokens: 1 }),
      signal: AbortSignal.timeout(5000),
    })
    return json({ ok: response.ok, model })
  } catch {
    return json({ ok: false })
  }
}
