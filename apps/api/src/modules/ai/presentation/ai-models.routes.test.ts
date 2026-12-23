import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from '../../../index'
import { createTestEnv } from '../../../test-utils/memory-d1'

type Call = { url: string; headers: Headers; redirect?: RequestRedirect }

function stubProvider(body: unknown, status = 200) {
  const calls: Call[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({
        url: String(input),
        headers: new Headers(init?.headers),
        redirect: init?.redirect,
      })
      return Response.json(body, { status })
    }),
  )
  return calls
}

async function setup() {
  const env = createTestEnv()
  const signUp = await api.request(
    '/api/auth/sign-up/email',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Admin',
        email: 'admin@learnia.dev',
        password: 'password-123456',
      }),
    },
    env,
  )
  const cookie = signUp.headers.get('set-cookie')!.split(';')[0]!
  const send = (method: string, path: string, body: object, as = cookie) =>
    api.request(
      path,
      {
        method,
        headers: { 'Content-Type': 'application/json', Cookie: as },
        body: JSON.stringify(body),
      },
      env,
    )
  return { env, cookie, send }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('AI model listing', () => {
  it('lists the models of each provider live, with the typed key and the right endpoint', async () => {
    const { send } = await setup()
    const cases = [
      {
        body: { provider: 'openai', apiKey: 'sk-openai-key-1234' },
        reply: { data: [{ id: 'gpt-5' }, { id: 'gpt-4o' }] },
        url: 'https://api.openai.com/v1/models',
        header: ['authorization', 'Bearer sk-openai-key-1234'],
        models: ['gpt-4o', 'gpt-5'],
      },
      {
        body: {
          provider: 'openai',
          baseUrl: 'https://llm.example.com/v1/',
          apiKey: 'sk-custom-key-1234',
        },
        reply: { data: [{ id: 'llama3' }] },
        url: 'https://llm.example.com/v1/models',
        header: ['authorization', 'Bearer sk-custom-key-1234'],
        models: ['llama3'],
      },
      {
        body: {
          provider: 'openai',
          baseUrl: 'https://opencode.ai/inference/go/openai/v1/',
          apiKey: 'test-go-key-1234',
        },
        reply: { data: [{ id: 'go-model' }] },
        url: 'https://opencode.ai/inference/go/v1/models',
        header: ['authorization', 'Bearer test-go-key-1234'],
        models: ['go-model'],
        redirect: 'manual',
      },
      {
        body: {
          provider: 'openai',
          baseUrl: 'https://opencode.ai/inference/openai/v1',
          apiKey: 'test-credits-key-1234',
        },
        reply: { data: [{ id: 'credits-model' }] },
        url: 'https://opencode.ai/inference/openai/v1/models',
        header: ['authorization', 'Bearer test-credits-key-1234'],
        models: ['credits-model'],
      },
      {
        body: { provider: 'anthropic', apiKey: 'sk-ant-key-1234' },
        reply: { data: [{ id: 'claude-sonnet-4-5' }] },
        url: 'https://api.anthropic.com/v1/models?limit=1000',
        header: ['x-api-key', 'sk-ant-key-1234'],
        models: ['claude-sonnet-4-5'],
      },
      {
        body: {
          provider: 'anthropic',
          baseUrl: 'https://custom.example.com/anthropic',
          apiKey: 'sk-ant-test-key',
        },
        reply: { data: [{ id: 'custom-claude' }] },
        url: 'https://custom.example.com/anthropic/v1/models?limit=1000',
        header: ['x-api-key', 'sk-ant-test-key'],
        models: ['custom-claude'],
      },
      {
        body: { provider: 'gemini', apiKey: 'AIza-gemini-key' },
        reply: {
          models: [
            { name: 'models/gemini-2.5-flash', supportedGenerationMethods: ['generateContent'] },
            { name: 'models/text-embedding-004', supportedGenerationMethods: ['embedContent'] },
          ],
        },
        url: 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000',
        header: ['x-goog-api-key', 'AIza-gemini-key'],
        models: ['gemini-2.5-flash'],
      },
      {
        body: {
          provider: 'gemini',
          baseUrl: 'https://custom.example.com/gemini',
          apiKey: 'test-gemini-key',
        },
        reply: {
          models: [{ name: 'models/custom-gemini', supportedGenerationMethods: ['generateContent'] }],
        },
        url: 'https://custom.example.com/gemini/v1beta/models?pageSize=1000',
        header: ['x-goog-api-key', 'test-gemini-key'],
        models: ['custom-gemini'],
      },
      {
        body: { provider: 'openrouter', apiKey: 'sk-or-key-1234' },
        reply: { data: [{ id: 'openai/gpt-4o-mini' }] },
        url: 'https://openrouter.ai/api/v1/models',
        header: ['authorization', 'Bearer sk-or-key-1234'],
        models: ['openai/gpt-4o-mini'],
      },
    ]

    for (const item of cases) {
      for (const path of ['/api/ai/models', '/api/admin/ai-models']) {
        const calls = stubProvider(item.reply)
        const res = await send('POST', path, item.body)
        expect(res.status, `${path} ${item.url}`).toBe(200)
        expect(await res.json()).toEqual({ models: item.models })
        expect(calls).toHaveLength(1)
        expect(calls[0]!.url).toBe(item.url)
        expect(calls[0]!.headers.get(item.header[0]!)).toBe(item.header[1])
        expect(calls[0]!.redirect).toBe(item.redirect)
      }
    }
  })

  it('falls back to the stored key only for the same provider and URL', async () => {
    const { send } = await setup()
    const stored = {
      provider: 'openai',
      baseUrl: 'https://llm.example.com/v1',
      model: 'llama3',
      apiKey: 'sk-stored-key-1234',
    }
    for (const [config, models] of [
      ['/api/ai/config', '/api/ai/models'],
      ['/api/admin/ai-config', '/api/admin/ai-models'],
    ] as const) {
      expect((await send('PUT', config, stored)).status).toBe(200)

      const calls = stubProvider({ data: [{ id: 'llama3' }] })
      const same = await send('POST', models, {
        provider: 'openai',
        baseUrl: 'https://llm.example.com/v1',
      })
      expect(same.status, models).toBe(200)
      expect(calls[0]!.headers.get('authorization')).toBe('Bearer sk-stored-key-1234')

      const other = await send('POST', models, {
        provider: 'openai',
        baseUrl: 'https://evil.example.com/v1',
      })
      expect(other.status, models).toBe(400)
      expect(await other.json()).toMatchObject({ error: { code: 'VALIDATION_ERROR' } })
      expect(calls).toHaveLength(1)
    }
  })

  it('reports an unreachable provider and keeps the admin listing for super admins', async () => {
    const { env, send } = await setup()
    stubProvider({ error: 'bad key' }, 401)
    const failed = await send('POST', '/api/ai/models', {
      provider: 'openai',
      apiKey: 'sk-wrong-key-1234',
    })
    expect(failed.status).toBe(502)
    expect(await failed.json()).toMatchObject({
      error: { code: 'AI_PROVIDER_UNREACHABLE' },
    })

    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('offline'))))
    const offline = await send('POST', '/api/ai/models', {
      provider: 'openai',
      apiKey: 'sk-wrong-key-1234',
    })
    expect(offline.status).toBe(502)

    const invite = (await (
      await send('POST', '/api/invites', { instanceRole: 'learner' })
    ).json()) as { token: string }
    const learner = await api.request(
      `/api/invites/${invite.token}/accept`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Learner',
          email: 'learner@learnia.dev',
          password: 'learner-password-123',
        }),
      },
      env,
    )
    const learnerCookie = learner.headers.get('set-cookie')!.split(';')[0]!
    const forbidden = await send(
      'POST',
      '/api/admin/ai-models',
      { provider: 'openai', apiKey: 'sk-learner-key-1234' },
      learnerCookie,
    )
    expect(forbidden.status).toBe(403)
  })
})
