import { createDb, eq, schema } from '@learnia/db'
import { describe, expect, it } from 'vitest'
import { api } from '../../../index'
import { createTestEnv } from '../../../test-utils/memory-d1'
import { resolveAiProviderConfig } from '../application/resolve-ai-provider'

describe('AI config integration (AES-GCM at rest + BYOK -> Instance fallback)', () => {
  it('encrypts API keys in D1, resolves User BYOK over Instance Key, updates /api/me, and guards /api/admin/ai-config', async () => {
    const env = createTestEnv()

    // 1. Bootstrap super_admin
    const adminSignUp = await api.request(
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
    const adminCookie = adminSignUp.headers.get('set-cookie')!.split(';')[0]!

    // 2. Invite a learner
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

    const learnerSignUp = await api.request(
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
    const learnerCookie = learnerSignUp.headers.get('set-cookie')!.split(';')[0]!
    const learnerBody = (await learnerSignUp.json()) as { userId: string }

    // 3. Learner cannot touch /api/admin/ai-config (403)
    const forbiddenAdmin = await api.request(
      '/api/admin/ai-config',
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: learnerCookie },
        body: JSON.stringify({
          provider: 'openai',
          model: 'gpt-4o-mini',
          apiKey: 'sk-unauthorized-1234',
        }),
      },
      env,
    )
    expect(forbiddenAdmin.status).toBe(403)

    // 4. Super admin configures instance AI key -> stored encrypted in D1
    const instRes = await api.request(
      '/api/admin/ai-config',
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({
          provider: 'gemini',
          model: 'gemini-2.5-flash',
          apiKey: 'AIza-instance-secret-key',
        }),
      },
      env,
    )
    expect(instRes.status).toBe(200)
    const instJson = await instRes.json()
    expect(instJson).toMatchObject({
      configured: true,
      provider: 'gemini',
      model: 'gemini-2.5-flash',
    })
    expect(JSON.stringify(instJson)).not.toContain('AIza-instance-secret-key')

    const db = createDb(env.DB)
    const [settingsRow] = await db
      .select()
      .from(schema.instanceSettings)
      .where(eq(schema.instanceSettings.id, 'default'))
    expect(settingsRow?.encryptedAiApiKey?.startsWith('v1:')).toBe(true)
    expect(settingsRow?.encryptedAiApiKey).not.toContain(
      'AIza-instance-secret-key',
    )

    // 5. Learner inherits instance config and /api/me shows hasInAppAi: true
    expect(await resolveAiProviderConfig(env, learnerBody.userId)).toEqual({
      source: 'instance',
      provider: 'gemini',
      model: 'gemini-2.5-flash',
      apiKey: 'AIza-instance-secret-key',
    })

    const meWithInstance = await api.request(
      '/api/me',
      { headers: { Cookie: learnerCookie } },
      env,
    )
    expect(await meWithInstance.json()).toMatchObject({
      capabilities: { hasInAppAi: true },
    })

    // 6. Learner sets personal BYOK -> takes priority over instance key
    const byokRes = await api.request(
      '/api/ai/config',
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: learnerCookie },
        body: JSON.stringify({
          provider: 'anthropic',
          model: 'claude-sonnet-4-5',
          apiKey: 'sk-ant-user-byok-key',
        }),
      },
      env,
    )
    expect(byokRes.status).toBe(200)
    expect(await byokRes.json()).toEqual({
      configured: true,
      source: 'user',
      provider: 'anthropic',
      model: 'claude-sonnet-4-5',
      hasUserConfig: true,
      hasInstanceConfig: true,
    })
    expect(await resolveAiProviderConfig(env, learnerBody.userId)).toEqual({
      source: 'user',
      provider: 'anthropic',
      model: 'claude-sonnet-4-5',
      apiKey: 'sk-ant-user-byok-key',
    })

    // 7. Deleting user BYOK falls back to instance config
    const delUser = await api.request(
      '/api/ai/config',
      { method: 'DELETE', headers: { Cookie: learnerCookie } },
      env,
    )
    expect(delUser.status).toBe(200)
    expect(await delUser.json()).toMatchObject({
      configured: true,
      source: 'instance',
      hasUserConfig: false,
      hasInstanceConfig: true,
    })
  })
})
