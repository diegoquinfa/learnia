import { afterEach, describe, expect, it, vi } from 'vitest'
import { aiKeySchema, postAiChat, PROVIDERS, providerLabel } from './index'

describe('AI provider catalog', () => {
  it('exposes the provider options and resolves known, unknown, and absent labels', () => {
    expect(PROVIDERS).toEqual([
      { value: 'openai', label: 'OpenAI' },
      { value: 'anthropic', label: 'Anthropic' },
      { value: 'gemini', label: 'Google Gemini' },
      { value: 'openrouter', label: 'OpenRouter' },
    ])
    for (const { value, label } of PROVIDERS) expect(providerLabel(value)).toBe(label)
    expect(providerLabel('custom')).toBe('custom')
    expect(providerLabel(null)).toBe('')
  })
})

const keyInput = { provider: 'openai', model: ' gpt ', apiKey: '' }
const failedFields = (stored: string | null, patch = {}) =>
  aiKeySchema(stored)
    .safeParse({ ...keyInput, ...patch })
    .error?.issues.map((issue) => issue.path[0])

describe('aiKeySchema', () => {
  it('omits an empty key when the stored key is for the same provider', () => {
    const body = aiKeySchema('openai').parse({ ...keyInput, apiKey: '  ' })
    expect(JSON.parse(JSON.stringify(body))).toEqual({ provider: 'openai', model: 'gpt' })
  })

  it('requires a key with nothing stored or another provider', () => {
    expect(failedFields(null)).toEqual(['apiKey'])
    expect(failedFields('anthropic')).toEqual(['apiKey'])
    expect(failedFields('anthropic', { apiKey: '12345678' })).toBeUndefined()
  })

  it('rejects a short key and reports every wrong field at once', () => {
    expect(failedFields('openai', { apiKey: 'short' })).toEqual(['apiKey'])
    expect(failedFields(null, { model: '' })).toEqual(['model', 'apiKey'])
  })
})

describe('postAiChat', () => {
  const body = { mode: 'author', messages: [{ role: 'user', content: 'Draft' }] } as const
  const { signal } = new AbortController()

  afterEach(() => vi.unstubAllGlobals())

  it('POSTs the flat chat body with cancellation and returns the unread stream', async () => {
    const response = new Response('data: event\n\n', {
      headers: { 'content-type': 'text/event-stream' },
    })
    const fetch = vi.fn().mockResolvedValue(response)
    vi.stubGlobal('fetch', fetch)

    expect(await postAiChat(body, signal)).toBe(response)
    expect(response.bodyUsed).toBe(false)
    expect(fetch).toHaveBeenCalledExactlyOnceWith('/api/ai/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    })
  })

  it.each(['author', 'tutor'] as const)('throws the API error code for %s chat', async (mode) => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          Response.json(
            { error: { code: 'AUTH_UNAUTHORIZED', message: 'ignored' } },
            { status: 401 },
          ),
        ),
    )

    await expect(postAiChat({ ...body, mode }, signal)).rejects.toMatchObject({
      message: 'AUTH_UNAUTHORIZED',
    })
  })

  it.each([
    ['author', 'not JSON', 'VALIDATION_ERROR'],
    ['author', '{"error":{"code":7}}', 'VALIDATION_ERROR'],
    ['tutor', 'not JSON', ''],
    ['tutor', '{}', ''],
  ] as const)('preserves the %s fallback for %s', async (mode, payload, message) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(payload, { status: 400 })))

    await expect(postAiChat({ ...body, mode }, signal)).rejects.toMatchObject({ message })
  })
})
