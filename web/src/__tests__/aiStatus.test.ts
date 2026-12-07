import { afterEach, describe, expect, it, vi } from 'vitest'
import { onRequestGet } from '../../functions/api/ai-status'

const ctx = (env: Record<string, string>) =>
  ({ request: new Request('https://example.test/api/ai-status'), env } as never)

describe('/api/ai-status', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('defaults to the DeepRelay endpoint and model', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    const response = await onRequestGet(ctx({ AI_API_KEY: 'sk-test' }))
    const body = (await response.json()) as { ok: boolean }

    expect(body.ok).toBe(true)
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://api.deeprelay.ai/v1/chat/completions')
    expect(JSON.parse(init.body as string).model).toBe('deeprelay/deepseek-v4.1-flash')
  })

  it('accepts the shared LLM_* contract', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    await onRequestGet(ctx({
      LLM_API_KEY: 'shared-key',
      LLM_API_BASE_URL: 'https://shared.example/v1',
      LLM_MODEL: 'shared-model',
    }))

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://shared.example/v1/chat/completions')
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer shared-key')
    expect(JSON.parse(init.body as string).model).toBe('shared-model')
  })

  it('reports not configured without a key', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    const response = await onRequestGet(ctx({}))
    const body = (await response.json()) as { ok: boolean }

    expect(body.ok).toBe(false)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
