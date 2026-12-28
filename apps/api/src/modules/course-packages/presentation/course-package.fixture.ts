import { api } from '../../../index'
import {
  call,
  registerThroughInvite,
  signUpAdmin,
  type TestEnv,
  type TestUser,
} from '../../../test-utils/api-client'
import { createTestEnv } from '../../../test-utils/memory-d1'

export const quiz = {
  title: 'Check',
  questions: [
    { prompt: 'p1', options: ['a', 'b'], correctIndex: 1, explanation: 'why' },
    { prompt: 'p2', options: ['c', 'd'], correctIndex: 0, explanation: '' },
  ],
}

export const courseFile = (title = 'Bread', over: object = {}) => ({
  format: 'learnia.course',
  schemaVersion: 1,
  metadata: { credit: 'Ana', license: 'CC-BY-4.0', packageId: 'original' },
  course: {
    title,
    description: 'All about bread',
    coverColor: 'clay',
    brief: 'For beginners',
    modules: [
      {
        key: 'dough',
        title: 'Dough',
        lessons: [
          { key: 'flour', title: 'Flour', objective: 'Pick', contentMarkdown: '# Flour', quiz },
          { key: 'water', title: 'Water' },
        ],
      },
    ],
    ...over,
  },
})

export const programFile = (...titles: string[]) => ({
  format: 'learnia.program',
  schemaVersion: 1,
  program: {
    title: 'Baking',
    description: 'd',
    courses: titles.map((title) => courseFile(title).course),
  },
})

export type Preview = { previewDigest: string; contentDigest: string; duplicate: unknown }
export type Installed = {
  courseId: string
  programId: string
  courseIds: string[]
  existing?: boolean
  error: { code: string; message: string; params?: Record<string, unknown> }
}

const ROLES = { other: 'creator', learner: 'learner' } as const

/** Always has an admin and a creator. Hashing passwords is slow, so other users are on request. */
export async function setup<Name extends keyof typeof ROLES = never>(...names: Name[]) {
  const env = createTestEnv()
  const admin = await signUpAdmin(env)
  const creator = await registerThroughInvite(env, admin, 'creator', { instanceRole: 'creator' })
  const users = {} as Record<Name, TestUser>
  for (const name of names) {
    users[name] = await registerThroughInvite(env, admin, name, { instanceRole: ROLES[name] })
  }
  return { env, admin, creator, ...users, ...client(env) }
}

function client(env: TestEnv) {
  const post = (
    user: TestUser | null,
    path: string,
    body: string,
    headers: Record<string, string> = {},
  ) =>
    api.request(
      `/api${path}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(user && { Cookie: user.cookie }),
          ...headers,
        },
        body,
      },
      env,
    )
  const preview = async (user: TestUser, file: unknown) =>
    (await (await post(user, '/course-packages/preview', JSON.stringify(file))).json()) as Preview

  /** Confirms a preview, as the import screen does. */
  const install = async (
    user: TestUser,
    file: unknown,
    options: { installId?: string; digest?: string; allowDuplicate?: boolean } = {},
  ) => {
    const digest = options.digest ?? (await preview(user, file)).previewDigest
    const res = await post(
      user,
      `/course-packages/install${options.allowDuplicate ? '?allowDuplicate=true' : ''}`,
      JSON.stringify(file),
      {
        'Learnia-Preview-Digest': digest,
        'Learnia-Install-Id': options.installId ?? crypto.randomUUID(),
      },
    )
    return { status: res.status, body: (await res.json()) as Installed }
  }
  const exportFile = async (user: TestUser, path: string, body: object = {}) => {
    const res = await post(user, `${path}/export`, JSON.stringify(body))
    return { status: res.status, headers: res.headers, text: await res.text() }
  }
  const get = <T>(user: TestUser, path: string) => call<T>(env, user, 'GET', path)
  const send = <T>(user: TestUser, method: string, path: string, body?: unknown) =>
    call<T>(env, user, method, path, body)
  const count = async (table: string) =>
    (
      (await (
        env.DB as unknown as {
          prepare(q: string): { first(): Promise<{ n: number }> }
        }
      )
        .prepare(`SELECT count(*) AS n FROM ${table}`)
        .first()) ?? { n: -1 }
    ).n
  const exec = (sql: string) =>
    (env.DB as unknown as { exec(q: string): Promise<unknown> }).exec(sql)
  return { post, preview, install, exportFile, get, send, count, exec }
}
