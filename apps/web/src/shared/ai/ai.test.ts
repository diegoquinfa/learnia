import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  aiFormDefaults,
  aiKeySchema,
  CUSTOM_PROVIDER,
  modelListRequest,
  postAiChat,
  PROVIDERS,
  providerLabel,
  type StoredAi,
} from './index'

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

const keyInput = {
  provider: 'openai',
  compatible: 'openai',
  baseUrl: '',
  model: ' gpt ',
  apiKey: '',
}
const builtIn = (provider: string) => ({ provider, baseUrl: null })
const failedFields = (stored: StoredAi | null, patch = {}) =>
  aiKeySchema(stored)
    .safeParse({ ...keyInput, ...patch })
    .error?.issues.map((issue) => issue.path[0])
const custom = {
  provider: CUSTOM_PROVIDER,
  compatible: 'anthropic',
  baseUrl: 'https://llm.example.com/v1/',
}

describe('aiKeySchema', () => {
  it('omits an empty key when the stored key is for the same provider', () => {
    const body = aiKeySchema(builtIn('openai')).parse({ ...keyInput, apiKey: '  ' })
    expect(JSON.parse(JSON.stringify(body))).toEqual({
      provider: 'openai',
      baseUrl: null,
      model: 'gpt',
    })
  })

  it('requires a key with nothing stored or another provider', () => {
    expect(failedFields(null)).toEqual(['apiKey'])
    expect(failedFields(builtIn('anthropic'))).toEqual(['apiKey'])
    expect(failedFields(builtIn('anthropic'), { apiKey: '12345678' })).toBeUndefined()
  })

  it('rejects a short key and reports every wrong field at once', () => {
    expect(failedFields(builtIn('openai'), { apiKey: 'short' })).toEqual(['apiKey'])
    expect(failedFields(null, { model: '' })).toEqual(['model', 'apiKey'])
  })

  it('sends a custom provider as its compatible API plus the base URL', () => {
    const body = aiKeySchema(null).parse({ ...keyInput, ...custom, apiKey: '12345678' })
    expect(body).toEqual({
      provider: 'anthropic',
      baseUrl: 'https://llm.example.com/v1',
      model: 'gpt',
      apiKey: '12345678',
    })
  })

  it('keeps the stored key only for the same compatible API and base URL', () => {
    const stored = { provider: 'anthropic', baseUrl: 'https://llm.example.com/v1' }
    expect(failedFields(stored, custom)).toBeUndefined()
    expect(failedFields(stored, { ...custom, baseUrl: 'https://other.example.com' })).toEqual([
      'apiKey',
    ])
    expect(failedFields(stored, { ...custom, compatible: 'openai' })).toEqual(['apiKey'])
    expect(failedFields(builtIn('anthropic'), custom)).toEqual(['apiKey'])
  })

  it('requires an https base URL (http only on localhost) for a custom provider', () => {
    const withKey = { ...custom, apiKey: '12345678' }
    expect(failedFields(null, { ...withKey, baseUrl: '' })).toEqual(['baseUrl'])
    expect(failedFields(null, { ...withKey, baseUrl: 'http://llm.example.com' })).toEqual([
      'baseUrl',
    ])
    expect(failedFields(null, { ...withKey, baseUrl: 'https://u:p@llm.example.com' })).toEqual([
      'baseUrl',
    ])
    expect(failedFields(null, { ...withKey, baseUrl: 'http://localhost:11434/v1' })).toBeUndefined()
    expect(failedFields(null, { ...withKey, baseUrl: 'http://127.0.0.1:8080/v1' })).toBeUndefined()
    expect(failedFields(null, { ...withKey, baseUrl: 'http://[::1]:8080/v1' })).toBeUndefined()
    const prefix = 'https://llm.example.com/'
    const maxLength = prefix.padEnd(300, 'a')
    expect(failedFields(null, { ...withKey, baseUrl: maxLength })).toBeUndefined()
    expect(failedFields(null, { ...withKey, baseUrl: `${maxLength}a` })).toEqual(['baseUrl'])
    // A built-in provider ignores the hidden base URL field.
    expect(failedFields(null, { baseUrl: 'nonsense', apiKey: '12345678' })).toBeUndefined()
  })
})

describe('aiFormDefaults', () => {
  it('opens a stored custom config as Custom with its compatible API and URL', () => {
    expect(
      aiFormDefaults(
        { provider: 'gemini', baseUrl: 'https://llm.example.com', model: 'm1' },
        'openai',
      ),
    ).toEqual({
      provider: CUSTOM_PROVIDER,
      compatible: 'gemini',
      baseUrl: 'https://llm.example.com',
      model: 'm1',
      apiKey: '',
    })
  })

  it('opens a built-in config as its provider, and nothing stored as the fallback', () => {
    expect(aiFormDefaults({ provider: 'anthropic', baseUrl: null, model: 'c' }, 'openai')).toEqual({
      provider: 'anthropic',
      compatible: 'openai',
      baseUrl: '',
      model: 'c',
      apiKey: '',
    })
    expect(aiFormDefaults(null, 'anthropic')).toMatchObject({ provider: 'anthropic', model: '' })
  })
})

describe('modelListRequest', () => {
  it('lists with the typed key once it is long enough', () => {
    expect(modelListRequest({ ...keyInput, apiKey: 'short' }, null)).toBeNull()
    expect(modelListRequest({ ...keyInput, apiKey: ' 12345678 ' }, null)).toEqual({
      provider: 'openai',
      baseUrl: null,
      apiKey: '12345678',
    })
  })

  it('lists with the stored key only for the same provider and URL', () => {
    const stored = { provider: 'anthropic', baseUrl: 'https://llm.example.com/v1' }
    expect(modelListRequest({ ...keyInput, ...custom }, stored)).toEqual({
      provider: 'anthropic',
      baseUrl: 'https://llm.example.com/v1',
    })
    expect(
      modelListRequest({ ...keyInput, ...custom, baseUrl: 'https://other.example.com' }, stored),
    ).toBeNull()
    expect(modelListRequest({ ...keyInput, ...custom, apiKey: 'short' }, stored)).toBeNull()
  })

  it('waits for a valid base URL on a custom provider', () => {
    expect(
      modelListRequest({ ...keyInput, ...custom, baseUrl: 'https://', apiKey: '12345678' }, null),
    ).toBeNull()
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
