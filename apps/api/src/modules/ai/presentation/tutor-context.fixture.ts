import { projectLesson } from '@learnia/domain'
import { afterEach, beforeEach, expect, vi } from 'vitest'
import { api } from '../../../index'
import { createTestEnv } from '../../../test-utils/memory-d1'

export type ModelRequest = {
  messages: Array<{ role: string; content: unknown }>
  tools?: unknown[]
}

/** Requests the fake provider received in the current test; reset before each one. */
export const modelCalls: ModelRequest[] = []

/** Replace the model provider with a fake streaming reply for every test in the file. */
export function stubModelProvider() {
  beforeEach(() => {
    modelCalls.length = 0
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(input, init)
      modelCalls.push((await request.json()) as ModelRequest)
      const chunk = {
        id: 'chunk-1',
        model: 'fake-model',
        choices: [{ index: 0, delta: { content: 'Tutor reply' }, finish_reason: 'stop' }],
      }
      return new Response(`data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`, {
        headers: { 'Content-Type': 'text/event-stream' },
      })
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })
}

export const LESSON = [
  'Use the verb to be to describe people.',
  '',
  '## Singular forms',
  '',
  'She is a doctor. He is a teacher.',
  '',
  '## Plural forms',
  '',
  'They are doctors.',
].join('\n')

const json = async <T>(response: Response | Promise<Response>) =>
  (await (await response).json()) as T

export async function setup(contentMarkdown = LESSON) {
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
  const course = await json<{ id: string }>(
    send('/api/courses', { title: 'English A1' }, adminCookie),
  )
  const mod = await json<{ id: string }>(
    send(`/api/courses/${course.id}/modules`, { title: 'Basics', position: 0 }, adminCookie),
  )
  const lesson = await json<{ id: string }>(
    send(
      `/api/courses/${course.id}/modules/${mod.id}/lessons`,
      { title: 'The verb to be', contentMarkdown, position: 0 },
      adminCookie,
    ),
  )
  await send(
    `/api/courses/${course.id}/lessons/${lesson.id}/quiz`,
    {
      title: 'Check',
      questions: [
        {
          prompt: 'She ___ a doctor',
          options: ['are', 'HiddenRightOption'],
          correctIndex: 1,
          explanation: 'HiddenExplanation',
        },
      ],
    },
    adminCookie,
    'PUT',
  )
  // A course the student never joins, to prove denial does not leak it.
  const privateCourse = await json<{ id: string }>(
    send('/api/courses', { title: 'Private B' }, adminCookie),
  )
  const privateModule = await json<{ id: string }>(
    send(`/api/courses/${privateCourse.id}/modules`, { title: 'B', position: 0 }, adminCookie),
  )
  const privateLesson = await json<{ id: string }>(
    send(
      `/api/courses/${privateCourse.id}/modules/${privateModule.id}/lessons`,
      { title: 'B lesson', contentMarkdown: 'SECRET-B2', position: 0 },
      adminCookie,
    ),
  )
  const saved = await send(
    '/api/admin/ai-config',
    {
      provider: 'openai',
      baseUrl: 'https://llm.example.com/v1',
      model: 'fake-model',
      apiKey: 'test-secret-1234',
    },
    adminCookie,
    'PUT',
  )
  expect(saved.status).toBe(200)

  const { token } = await json<{ token: string }>(
    send('/api/invites', { courseId: course.id, courseRole: 'student' }, adminCookie),
  )
  const student = await send(`/api/invites/${token}/accept`, {
    name: 'Student',
    email: 'student@learnia.dev',
    password: 'student-password-123',
  })
  const studentCookie = student.headers.get('set-cookie')!.split(';')[0]!
  await send(
    `/api/courses/${course.id}/lessons/${lesson.id}/note`,
    { contentMarkdown: 'PrivateStudentNote' },
    studentCookie,
    'PUT',
  )
  // The model is called while the stream is read, so drain it before inspecting calls.
  const respond = (body: Record<string, unknown>, cookie = studentCookie) =>
    send('/api/ai/chat', { messages: [{ role: 'user', content: 'Why not are?' }], ...body }, cookie)
  const chat = async (body: Record<string, unknown>, cookie = studentCookie) => {
    const response = await respond(body, cookie)
    return { status: response.status, text: await response.text(), headers: response.headers }
  }
  return {
    course,
    lesson,
    privateCourse,
    privateLesson,
    adminCookie,
    studentCookie,
    chat,
    respond,
    send,
    env,
  }
}

export const systemText = (call: ModelRequest | undefined) =>
  (call?.messages ?? [])
    .filter((message) => message.role === 'system')
    .map((message) => String(message.content))
    .join('\n')
export const turns = (call: ModelRequest | undefined) =>
  (call?.messages ?? []).filter((message) => message.role !== 'system')
export const count = (text: string, part: string) => text.split(part).length - 1
export const OPEN = '<lesson_reference>\n'
const CLOSE = '\n</lesson_reference>'
export const evidenceOf = (content: unknown) => {
  const text = String(content)
  return text.slice(text.indexOf(OPEN) + OPEN.length, text.indexOf(CLOSE))
}

export const REVISION = projectLesson(LESSON).revision
export const selection = (fields: Record<string, unknown> = {}) => ({
  kind: 'selection',
  revision: REVISION,
  section: 1,
  block: 0,
  start: 0,
  end: 16,
  ...fields,
})
export const errorCode = (text: string) =>
  (JSON.parse(text) as { error: { code: string } }).error.code

/** Read the SSE body as it arrives, like the browser transport does. */
export async function readStream(response: Response) {
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader()
  let text = ''
  for (let part = await reader.read(); !part.done; part = await reader.read()) text += part.value
  return text
    .split('\n')
    .filter((line) => line.startsWith('data: '))
    .map((line) => JSON.parse(line.slice(6)) as { type: string; delta?: string })
}
