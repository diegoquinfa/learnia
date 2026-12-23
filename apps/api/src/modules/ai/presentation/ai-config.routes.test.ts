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
      baseUrl: null,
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
      baseUrl: null,
      model: 'claude-sonnet-4-5',
      hasUserConfig: true,
      hasInstanceConfig: true,
    })
    expect(await resolveAiProviderConfig(env, learnerBody.userId)).toEqual({
      source: 'user',
      provider: 'anthropic',
      baseUrl: null,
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

  it('allows omitting apiKey on PUT /api/ai/config and /api/admin/ai-config only when key exists and provider is unchanged (B13)', async () => {
    const env = createTestEnv()
    const adminSignUp = await api.request(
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
    const adminCookie = adminSignUp.headers.get('set-cookie')!.split(';')[0]!

    for (const endpoint of ['/api/ai/config', '/api/admin/ai-config']) {
      // 1. No key stored yet -> omitting apiKey fails with 400 VALIDATION_ERROR
      const noKeyInitial = await api.request(
        endpoint,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
          body: JSON.stringify({ provider: 'openai', model: 'gpt-4o-mini' }),
        },
        env,
      )
      expect(noKeyInitial.status, endpoint).toBe(400)
      expect(await noKeyInitial.json()).toMatchObject({
        error: { code: 'VALIDATION_ERROR' },
      })

      // 2. Save initial config with apiKey
      const initial = await api.request(
        endpoint,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
          body: JSON.stringify({
            provider: 'openai',
            model: 'gpt-4o-mini',
            apiKey: 'sk-test-keep-this-secret-1234',
          }),
        },
        env,
      )
      expect(initial.status, endpoint).toBe(200)

      // 3. Same provider, updated model, NO apiKey -> 200 and preserves key
      const updateModel = await api.request(
        endpoint,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
          body: JSON.stringify({ provider: 'openai', model: 'gpt-4o' }),
        },
        env,
      )
      expect(updateModel.status, endpoint).toBe(200)
      expect(await updateModel.json()).toMatchObject({
        configured: true,
        provider: 'openai',
        model: 'gpt-4o',
      })

      // 4. Different provider WITHOUT apiKey -> 400 VALIDATION_ERROR
      const switchProvider = await api.request(
        endpoint,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
          body: JSON.stringify({
            provider: 'anthropic',
            model: 'claude-sonnet-4-5',
          }),
        },
        env,
      )
      expect(switchProvider.status, endpoint).toBe(400)
      expect(await switchProvider.json()).toMatchObject({
        error: { code: 'VALIDATION_ERROR' },
      })
    }
  })

  it('stores a custom base URL, reuses the key only for the same provider and URL, and resolves it for chat', async () => {
    const env = createTestEnv()
    const adminSignUp = await api.request(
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
    const adminCookie = adminSignUp.headers.get('set-cookie')!.split(';')[0]!
    const admin = (await adminSignUp.json()) as { user: { id: string } }
    const put = (endpoint: string, body: object) =>
      api.request(
        endpoint,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
          body: JSON.stringify(body),
        },
        env,
      )
    const readConfig = async (endpoint: string) =>
      (await api.request(endpoint, { headers: { Cookie: adminCookie } }, env)).json()

    for (const endpoint of ['/api/ai/config', '/api/admin/ai-config']) {
      // 1. Plain http to a remote host is refused; https and localhost are accepted.
      const insecure = await put(endpoint, {
        provider: 'openai',
        baseUrl: 'http://llm.example.com/v1',
        model: 'llama3',
        apiKey: 'sk-custom-secret-1234',
      })
      expect(insecure.status, endpoint).toBe(400)
      const openRouter = await put(endpoint, {
        provider: 'openrouter',
        baseUrl: 'https://llm.example.com/v1',
        model: 'llama3',
        apiKey: 'sk-custom-secret-1234',
      })
      expect(openRouter.status, endpoint).toBe(400)
      for (const baseUrl of [
        'https://user:token@llm.example.com/v1',
        'ftp://llm.example.com/v1',
        `https://llm.example.com/${'a'.repeat(300)}`,
      ]) {
        const rejected = await put(endpoint, {
          provider: 'openai',
          baseUrl,
          model: 'llama3',
          apiKey: 'sk-custom-secret-1234',
        })
        expect(rejected.status, `${endpoint} ${baseUrl.slice(0, 40)}`).toBe(400)
      }
      const loopback = await put(endpoint, {
        provider: 'openai',
        baseUrl: 'http://127.0.0.1:1234/v1',
        model: 'llama3',
        apiKey: 'sk-custom-secret-1234',
      })
      expect(loopback.status, endpoint).toBe(200)

      const local = await put(endpoint, {
        provider: 'openai',
        baseUrl: 'http://localhost:11434/v1',
        model: 'llama3',
        apiKey: 'sk-custom-secret-1234',
      })
      expect(local.status, endpoint).toBe(200)

      const saved = await put(endpoint, {
        provider: 'anthropic',
        baseUrl: 'https://llm.example.com/anthropic/',
        model: 'custom-model',
        apiKey: 'sk-custom-secret-1234',
      })
      expect(saved.status, endpoint).toBe(200)
      expect(await saved.json(), endpoint).toMatchObject({
        provider: 'anthropic',
        baseUrl: 'https://llm.example.com/anthropic',
        model: 'custom-model',
      })

      // 2. Same provider and URL keeps the stored key.
      const sameUrl = await put(endpoint, {
        provider: 'anthropic',
        baseUrl: 'https://llm.example.com/anthropic',
        model: 'other-model',
      })
      expect(sameUrl.status, endpoint).toBe(200)
      const beforeRejection = await readConfig(endpoint)

      // 3. A new URL (or none) never receives the stored key.
      const newUrl = await put(endpoint, {
        provider: 'anthropic',
        baseUrl: 'https://evil.example.com',
        model: 'other-model',
      })
      expect(newUrl.status, endpoint).toBe(400)
      const noUrl = await put(endpoint, {
        provider: 'anthropic',
        model: 'other-model',
      })
      expect(noUrl.status, endpoint).toBe(400)
      expect(await readConfig(endpoint)).toEqual(beforeRejection)
    }

    // 4. Reads expose the URL and chat resolves it with the decrypted key.
    const effective = await api.request(
      '/api/ai/config',
      { headers: { Cookie: adminCookie } },
      env,
    )
    expect(await effective.json()).toMatchObject({
      source: 'user',
      baseUrl: 'https://llm.example.com/anthropic',
    })
    const instance = await api.request(
      '/api/admin/ai-config',
      { headers: { Cookie: adminCookie } },
      env,
    )
    expect(await instance.json()).toMatchObject({
      baseUrl: 'https://llm.example.com/anthropic',
      model: 'other-model',
    })
    expect(await resolveAiProviderConfig(env, admin.user.id)).toEqual({
      source: 'user',
      provider: 'anthropic',
      baseUrl: 'https://llm.example.com/anthropic',
      model: 'other-model',
      apiKey: 'sk-custom-secret-1234',
    })
  })
})
