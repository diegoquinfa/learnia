import { describe, expect, it } from 'vitest'
import { api } from '../../../index'
import { createTestEnv } from '../../../test-utils/memory-d1'
import { createAiTextAdapter } from '../infrastructure/ai-adapter.factory'

describe('AI chat integration & adapter factory', () => {
  it('constructs TanStack AI text adapters for all supported providers', () => {
    const cases = [
      { provider: 'openai', model: 'gpt-4o-mini' },
      { provider: 'anthropic', model: 'claude-sonnet-4-5' },
      { provider: 'gemini', model: 'gemini-2.5-flash' },
      { provider: 'openrouter', model: 'openai/gpt-4o-mini' },
    ] as const

    for (const item of cases) {
      const adapter = createAiTextAdapter({
        source: 'user',
        provider: item.provider,
        model: item.model,
        apiKey: 'test-api-key-123456',
      })
      expect(adapter.kind).toBe('text')
      expect(adapter.model).toBe(item.model)
    }
  })

  it('rejects unauthenticated requests, unconfigured AI, and unauthorized courseId context', async () => {
    const env = createTestEnv()

    // 1. Unauthenticated -> 401
    const unauth = await api.request(
      '/api/ai/chat',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [{ role: 'user', content: 'Hello tutor' }],
        }),
      },
      env,
    )
    expect(unauth.status).toBe(401)

    // 2. Bootstrap admin & invite learner
    const adminRes = await api.request(
      '/api/auth/sign-up/email',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Admin',
          email: 'admin@learnia.dev',
          password: 'super-secure-password-123',
        }),
      },
      env,
    )
    const adminCookie = adminRes.headers.get('set-cookie')!.split(';')[0]!

    // 3. Authenticated without AI config -> 400 AI_NOT_CONFIGURED
    const noConfig = await api.request(
      '/api/ai/chat',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({
          messages: [{ role: 'user', content: 'Explain closures' }],
        }),
      },
      env,
    )
    expect(noConfig.status).toBe(400)
    expect(await noConfig.json()).toMatchObject({
      error: { code: 'AI_NOT_CONFIGURED' },
    })

    // 4. Learner passing a courseId they do not belong to -> 403 COURSE_FORBIDDEN
    const inv = (await (
      await api.request(
        '/api/invites',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
          body: JSON.stringify({ instanceRole: 'learner' }),
        },
        env,
      )
    ).json()) as { token: string }

    const learnerRes = await api.request(
      `/api/invites/${inv.token}/accept`,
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
    const learnerCookie = learnerRes.headers.get('set-cookie')!.split(';')[0]!

    const forbiddenCourse = await api.request(
      '/api/ai/chat',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: learnerCookie },
        body: JSON.stringify({
          messages: [{ role: 'user', content: 'Help' }],
          courseId: 'private-course-id',
        }),
      },
      env,
    )
    expect(forbiddenCourse.status).toBe(403)
    expect(await forbiddenCourse.json()).toMatchObject({
      error: { code: 'COURSE_FORBIDDEN' },
    })
  })
})
