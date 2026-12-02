import { describe, expect, it } from 'vitest'
import { api } from '../index'
import { createTestEnv } from '../test-utils/memory-d1'

describe('uniform VALIDATION_ERROR envelope across modules', () => {
  it.each([
    {
      name: 'invalid body on /api/ai/chat',
      path: '/api/ai/chat',
      method: 'POST',
      body: JSON.stringify({
        mode: 'tutor',
        tutorStyle: 'lecture',
        messages: [{ role: 'user', content: 'Hi' }],
      }),
    },
    {
      name: 'invalid body on /api/courses',
      path: '/api/courses',
      method: 'POST',
      body: JSON.stringify({ title: 'Test', coverColor: 'neon-pink' }),
    },
    {
      name: 'invalid query on /api/invites',
      path: '/api/invites?courseId=',
      method: 'GET',
      body: undefined,
    },
    {
      name: 'malformed JSON on /api/courses',
      path: '/api/courses',
      method: 'POST',
      body: '{invalid-json',
    },
    {
      name: 'malformed JSON on /api/ai/chat',
      path: '/api/ai/chat',
      method: 'POST',
      body: 'not-json',
    },
  ])(
    'returns DomainError VALIDATION_ERROR envelope for $name',
    async ({ path, method, body }) => {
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

      const res = await api.request(
        path,
        {
          method,
          headers: {
            Cookie: cookie,
            'Accept-Language': 'es',
            ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
          },
          body,
        },
        env,
      )

      expect(res.status).toBe(400)
      const json = (await res.json()) as Record<string, unknown>
      expect(json).toEqual({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'La solicitud contiene datos inválidos.',
        },
      })
    },
  )
})
