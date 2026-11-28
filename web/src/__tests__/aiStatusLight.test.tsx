import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AiStatusLight } from '../components/AiStatusLight'

const mockStatus = (body: unknown, ok = true) =>
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok, json: async () => body } as Response))

describe('AiStatusLight', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('is green when the AI service responds OK', async () => {
    mockStatus({ ok: true })
    render(<AiStatusLight />)
    const light = await screen.findByRole('img', { name: /ai services available/i })
    expect(light.querySelector('span')).toHaveClass('bg-emerald-500')
  })

  it('is red when the AI service is unavailable', async () => {
    mockStatus({ ok: false }, false)
    render(<AiStatusLight />)
    const light = await screen.findByRole('img', { name: /ai services unavailable/i })
    expect(light.querySelector('span')).toHaveClass('bg-rose-500')
  })
})
