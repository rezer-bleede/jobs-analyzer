interface Env {
  OPENAI_API_KEY?: string
  OPENAI_BASE_URL?: string
  OPENAI_MODEL?: string
}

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
export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  const apiKey = env.OPENAI_API_KEY
  if (!apiKey) return json({ ok: false, reason: 'not configured' })

  const base = (env.OPENAI_BASE_URL ?? 'https://api.openai.com/v1').replace(/\/+$/, '')
  const model = env.OPENAI_MODEL ?? 'gpt-4o-mini'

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
