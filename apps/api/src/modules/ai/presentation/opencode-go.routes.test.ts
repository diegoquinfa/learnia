import { expect, it, vi } from 'vitest'
import { api } from '../../../index'
import { createTestEnv } from '../../../test-utils/memory-d1'

it('sends an opaque, stable session to Go without forwarding it to other chat endpoints', async () => {
  const env = createTestEnv()
  const send = (path: string, body: unknown, cookie?: string, method = 'POST') =>
    api.request(
      path,
      {
        method,
        headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
        body: JSON.stringify(body),
      },
      env,
    )
  const admin = await send('/api/auth/sign-up/email', {
    name: 'Admin',
    email: 'admin@learnia.dev',
    password: 'super-secure-password-123',
  })
  const adminCookie = admin.headers.get('set-cookie')!.split(';')[0]!
  const invite = await send('/api/invites', { instanceRole: 'learner' }, adminCookie)
  const { token } = (await invite.json()) as { token: string }
  const learner = await send(`/api/invites/${token}/accept`, {
    name: 'Learner',
    email: 'learner@learnia.dev',
    password: 'learner-password-123',
  })
  const learnerCookie = learner.headers.get('set-cookie')!.split(';')[0]!
  const configure = async (baseUrl: string) => {
    const saved = await send(
      '/api/admin/ai-config',
      {
        provider: 'openai',
        baseUrl,
        model: 'go-model',
        apiKey: 'test-secret-1234',
      },
      adminCookie,
      'PUT',
    )
    expect(saved.status).toBe(200)
  }
  const chat = async (threadId?: string, cookie = adminCookie) => {
    const response = await send(
      '/api/ai/chat',
      {
        messages: [{ role: 'user', content: 'Hi' }],
        threadId,
      },
      cookie,
    )
    expect(response.status).toBe(200)
    return response.text()
  }

  const calls: Request[] = []
  let redirectFromGo = false
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init)
    calls.push(request)
    // Node accepts this mode; workerd rejects it before sending the request.
    if (request.redirect === 'error') throw new TypeError('Invalid redirect value')
    if (redirectFromGo) return Response.redirect('https://unrelated.example.com/chat', 307)
    if (
      request.url.startsWith('https://opencode.ai/inference/go/') &&
      !request.headers.has('x-opencode-session')
    ) {
      return Response.json(
        { error: { message: 'Request is missing x-opencode-session' } },
        { status: 400 },
      )
    }
    const chunk = {
      id: 'chunk-1',
      model: 'go-model',
      choices: [{ index: 0, delta: { content: 'Hello!' }, finish_reason: 'stop' }],
    }
    return new Response(`data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`, {
      headers: { 'Content-Type': 'text/event-stream' },
    })
  })
  try {
    await configure('https://opencode.ai/inference/go/openai/v1/')
    expect(await chat('conversation-a')).toContain('Hello!')
    await chat('conversation-a')
    await chat('conversation-b')
    await chat('conversation-a', learnerCookie)
    await chat()
    await chat()
    await configure('https://opencode.ai/inference/openai/v1')
    await chat('conversation-a')
    await configure('https://opencode.example.com/inference/go/openai/v1')
    await chat('conversation-a')
    expect(calls).toHaveLength(8)
    const sessionIds = calls.map(({ headers }) => headers.get('x-opencode-session'))
    expect(sessionIds[0]).toBeTruthy()
    expect(sessionIds[0]).not.toContain('conversation-a')
    expect(sessionIds[1]).toBe(sessionIds[0])
    expect(new Set(sessionIds.slice(1, 6)).size).toBe(5)
    expect(sessionIds.slice(6)).toEqual([null, null])
    for (const call of calls.slice(0, 6)) {
      expect(call.url).toBe('https://opencode.ai/inference/go/openai/v1/chat/completions')
      expect(call.headers.get('user-agent')).toMatch(/^Learnia\//)
      expect(call.redirect).toBe('manual')
    }
    redirectFromGo = true
    await configure('https://opencode.ai/inference/go/openai/v1')
    expect(await chat('conversation-a')).toContain('RUN_ERROR')
    expect(calls).toHaveLength(9)
    expect(calls[8]?.url).toBe('https://opencode.ai/inference/go/openai/v1/chat/completions')
  } finally {
    vi.unstubAllGlobals()
  }
})
