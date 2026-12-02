import { api } from '../index'
import { createTestEnv } from './memory-d1'

export type TestEnv = ReturnType<typeof createTestEnv>
export type TestUser = { id: string; cookie: string }

const password = 'password-123456'

export async function call<T = Record<string, unknown>>(
  env: TestEnv,
  user: TestUser | null,
  method: string,
  path: string,
  body?: unknown,
): Promise<{ status: number; body: T }> {
  const res = await api.request(
    `/api${path}`,
    {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(user ? { Cookie: user.cookie } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    env,
  )
  return { status: res.status, body: (await res.json()) as T }
}

/** The first sign-up becomes the super admin. */
export async function signUpAdmin(env: TestEnv): Promise<TestUser> {
  const res = await api.request(
    '/api/auth/sign-up/email',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Admin', email: 'admin@learnia.dev', password }),
    },
    env,
  )
  const { user } = (await res.json()) as { user: { id: string } }
  return { id: user.id, cookie: res.headers.get('set-cookie')!.split(';')[0]! }
}

/** Registers a new account through an invite created by `inviter`. */
export async function registerThroughInvite(
  env: TestEnv,
  inviter: TestUser,
  name: string,
  invite: Record<string, unknown> = {},
): Promise<TestUser> {
  const created = await call<{ token: string }>(env, inviter, 'POST', '/invites', invite)
  if (created.status !== 201) throw new Error(`Invite failed: ${created.status}`)
  const res = await api.request(
    `/api/invites/${created.body.token}/accept`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email: `${name}@learnia.dev`, password }),
    },
    env,
  )
  if (res.status !== 201) throw new Error(`Accept failed: ${res.status}`)
  const { userId } = (await res.json()) as { userId: string }
  return { id: userId, cookie: res.headers.get('set-cookie')!.split(';')[0]! }
}
