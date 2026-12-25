import { describe, expect, it } from 'vitest'
import { api } from '../../../index'
import { createTestEnv } from '../../../test-utils/memory-d1'
import { createAuth } from '../../auth/infrastructure/better-auth.factory'
import { createLearniaMcpServer } from './mcp.routes'

async function mcpJsonRpc(
  server: ReturnType<typeof createLearniaMcpServer>,
  method: string,
  params: Record<string, unknown> = {},
  id = 1,
) {
  const res = await server.handle(
    new Request('http://localhost:3000/api/mcp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
    }),
  )
  const text = await res.text()
  const contentType = res.headers.get('content-type') ?? ''
  if (contentType.includes('text/event-stream')) {
    const dataLine = text
      .split('\n')
      .find((line) => line.startsWith('data: '))
    return {
      status: res.status,
      body: dataLine ? JSON.parse(dataLine.slice(6)) : null,
    }
  }
  return { status: res.status, body: JSON.parse(text) }
}

describe('MCP server & @better-auth/mcp OAuth 2.1 protection', () => {
  it('rejects unauthenticated /api/mcp with 401 and RFC 9728 WWW-Authenticate header', async () => {
    const env = createTestEnv()
    const res = await api.request(
      '/api/mcp',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
      },
      env,
    )

    expect(res.status).toBe(401)
    const wwwAuth = res.headers.get('www-authenticate') ?? ''
    expect(wwwAuth).toContain('Bearer')
    expect(wwwAuth).toContain('resource_metadata=')
  })

  it('lists all 15 Learnia tools and executes authoring + learning tools against D1 with RBAC', async () => {
    const env = createTestEnv()
    const creatorServer = createLearniaMcpServer(env.DB, {
      id: 'creator-1',
      instanceRole: 'creator',
    })

    // 1. tools/list exposes all 15 tools
    const listRes = await mcpJsonRpc(creatorServer, 'tools/list')
    expect(listRes.status).toBe(200)
    const toolNames = (
      listRes.body.result.tools as Array<{ name: string }>
    ).map((t) => t.name)
    expect(toolNames).toHaveLength(15)
    expect(toolNames).toEqual(
      expect.arrayContaining([
        'list_my_courses',
        'get_course_outline',
        'get_next_lesson',
        'get_lesson_content',
        'get_my_progress',
        'submit_quiz_attempt',
        'mark_lesson_completed',
        'save_lesson_note',
        'create_course',
        'upsert_module',
        'upsert_lesson',
        'upsert_quiz',
        'list_my_programs',
        'upsert_program',
        'add_course_to_program',
      ]),
    )

    // 2. Creator authors a course -> module -> lesson -> quiz via MCP tools
    const createCourseRes = await mcpJsonRpc(creatorServer, 'tools/call', {
      name: 'create_course',
      arguments: { title: 'MCP Mastery', description: 'Built over MCP' },
    })
    const course = JSON.parse(createCourseRes.body.result.content[0].text) as {
      id: string
    }

    const modRes = await mcpJsonRpc(creatorServer, 'tools/call', {
      name: 'upsert_module',
      arguments: { courseId: course.id, title: 'Intro', position: 0 },
    })
    const mod = JSON.parse(modRes.body.result.content[0].text) as { id: string }

    const lessonRes = await mcpJsonRpc(creatorServer, 'tools/call', {
      name: 'upsert_lesson',
      arguments: {
        courseId: course.id,
        moduleId: mod.id,
        title: 'Lesson 1',
        contentMarkdown: '# Hello MCP',
        position: 0,
      },
    })
    const lesson = JSON.parse(lessonRes.body.result.content[0].text) as {
      id: string
    }

    await mcpJsonRpc(creatorServer, 'tools/call', {
      name: 'upsert_quiz',
      arguments: {
        courseId: course.id,
        lessonId: lesson.id,
        title: 'Quick Check',
        questions: [
          {
            prompt: 'Is MCP stateless here?',
            options: ['No', 'Yes'],
            correctIndex: 1,
          },
        ],
      },
    })

    // 3. Submit quiz attempt + mark completed + verify progress
    const attemptRes = await mcpJsonRpc(creatorServer, 'tools/call', {
      name: 'submit_quiz_attempt',
      arguments: { courseId: course.id, lessonId: lesson.id, answers: [1] },
    })
    const attempt = JSON.parse(attemptRes.body.result.content[0].text) as {
      score: number
      percentage: number
    }
    expect(attempt.score).toBe(1)
    expect(attempt.percentage).toBe(100)

    await mcpJsonRpc(creatorServer, 'tools/call', {
      name: 'mark_lesson_completed',
      arguments: { courseId: course.id, lessonId: lesson.id, completed: true },
    })

    const progRes = await mcpJsonRpc(creatorServer, 'tools/call', {
      name: 'get_my_progress',
      arguments: { courseId: course.id },
    })
    const progress = JSON.parse(progRes.body.result.content[0].text) as {
      percentage: number
      nextLessonId: string | null
    }
    expect(progress.percentage).toBe(100)
    expect(progress.nextLessonId).toBeNull()

    // 4. Learner cannot call create_course (returns MCP tool error)
    const learnerServer = createLearniaMcpServer(env.DB, {
      id: 'learner-1',
      instanceRole: 'learner',
    })
    const deniedRes = await mcpJsonRpc(learnerServer, 'tools/call', {
      name: 'create_course',
      arguments: { title: 'Blocked' },
    })
    expect(deniedRes.body.result.isError).toBe(true)
  })

  it('rejects banned users on /api/mcp with a still-valid token and on sign-in, and restores both on unban', async () => {
    const env = createTestEnv()

    // Bootstrap super_admin and invite a learner
    const adminRes = await api.request(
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
    expect(adminRes.status).toBe(200)
    const adminCookie = adminRes.headers.get('set-cookie')!.split(';')[0]!

    const invRes = await api.request(
      '/api/invites',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ instanceRole: 'learner' }),
      },
      env,
    )
    const { token: inviteToken } = (await invRes.json()) as { token: string }

    const acceptRes = await api.request(
      `/api/invites/${inviteToken}/accept`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Learner',
          email: 'learner@learnia.dev',
          password: 'password-123456',
        }),
      },
      env,
    )
    expect(acceptRes.status).toBe(201)
    const acceptBody = (await acceptRes.json()) as { userId: string }

    // Mint a valid OAuth/MCP JWT for the learner using Better Auth's JWKS
    const auth = createAuth(env)
    const { token: accessToken } = await auth.api.signJWT({
      body: {
        payload: {
          sub: acceptBody.userId,
          iss: `${env.BETTER_AUTH_URL}/api/auth`,
          aud: `${env.BETTER_AUTH_URL}/api/mcp`,
          azp: 'mcp-test-client',
        },
      },
    })

    const callMcp = () =>
      api.request(
        '/api/mcp',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json, text/event-stream',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
        },
        env,
      )

    const signInLearner = () =>
      api.request(
        '/api/auth/sign-in/email',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: 'learner@learnia.dev',
            password: 'password-123456',
          }),
        },
        env,
      )

    // Active user succeeds on /api/mcp
    expect((await callMcp()).status).toBe(200)

    // Ban the learner
    const banRes = await api.request(
      `/api/admin/users/${acceptBody.userId}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ banned: true }),
      },
      env,
    )
    expect(banRes.status).toBe(200)

    // Banned user gets 401 on /api/mcp even with still-valid token, and cannot sign in
    expect((await callMcp()).status).toBe(401)
    expect((await signInLearner()).status).toBe(403)

    // Unban restores sign-in and /api/mcp access
    const unbanRes = await api.request(
      `/api/admin/users/${acceptBody.userId}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ banned: false }),
      },
      env,
    )
    expect(unbanRes.status).toBe(200)

    expect((await signInLearner()).status).toBe(200)
    expect((await callMcp()).status).toBe(200)
  })
})
