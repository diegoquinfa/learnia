import { chat } from '@tanstack/ai'
import { describe, expect, it, vi } from 'vitest'
import { api } from '../../../index'
import { createTestEnv } from '../../../test-utils/memory-d1'
import { createLearniaTools } from '../../mcp/presentation/learnia-tools'
import { selectInAppChatTools } from '../domain/ai-prompt.policy'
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
        baseUrl: null,
        model: item.model,
        apiKey: 'test-api-key-123456',
      })
      expect(adapter.kind).toBe('text')
      expect(adapter.model).toBe(item.model)
    }
  })

  it('sends chat requests to the custom base URL of each compatible API', async () => {
    const cases = [
      { provider: 'openai', baseUrl: 'https://llm.example.com/v1' },
      { provider: 'anthropic', baseUrl: 'https://llm.example.com/anthropic' },
      { provider: 'gemini', baseUrl: 'https://llm.example.com/gemini' },
      // Built-in providers keep their default hosts.
      { provider: 'openai', baseUrl: null, host: 'https://api.openai.com/' },
      { provider: 'anthropic', baseUrl: null, host: 'https://api.anthropic.com/' },
      {
        provider: 'gemini',
        baseUrl: null,
        host: 'https://generativelanguage.googleapis.com/',
      },
    ] as const
    const fetchMock = vi.fn(async () => new Response('{}', { status: 418 }))
    vi.stubGlobal('fetch', fetchMock)
    try {
      for (const item of cases) {
        fetchMock.mockClear()
        const adapter = createAiTextAdapter({
          source: 'user',
          provider: item.provider,
          baseUrl: item.baseUrl,
          model: 'custom-model',
          apiKey: 'test-api-key-123456',
        })
        await (async () => {
          for await (const _ of chat({
            adapter,
            threadId: 'thread-1',
            messages: [{ role: 'user', content: 'Hi' }],
          }));
        })().catch(() => undefined)
        const urls = fetchMock.mock.calls.map((call) =>
          String((call as unknown[])[0] instanceof Request
            ? ((call as unknown[])[0] as Request).url
            : (call as unknown[])[0]),
        )
        expect(urls.length, item.provider).toBeGreaterThan(0)
        const expected = item.baseUrl ?? ('host' in item ? item.host : '')
        for (const url of urls) {
          expect(url.startsWith(expected), `${item.provider}: ${url}`).toBe(true)
        }
      }
    } finally {
      vi.unstubAllGlobals()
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

  it('enforces author RBAC before AI key resolution and validates lessonId belongs to courseId (T1c)', async () => {
    const env = createTestEnv()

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
    const adminCookie = adminRes.headers.get('set-cookie')!.split(';')[0]!

    const course1 = (await (
      await api.request(
        '/api/courses',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
          body: JSON.stringify({ title: 'Course 1' }),
        },
        env,
      )
    ).json()) as { id: string }

    const course2 = (await (
      await api.request(
        '/api/courses',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
          body: JSON.stringify({ title: 'Course 2' }),
        },
        env,
      )
    ).json()) as { id: string }

    const mod2 = (await (
      await api.request(
        `/api/courses/${course2.id}/modules`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
          body: JSON.stringify({ title: 'M2', position: 0 }),
        },
        env,
      )
    ).json()) as { id: string }

    const lessonInCourse2 = (await (
      await api.request(
        `/api/courses/${course2.id}/modules/${mod2.id}/lessons`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
          body: JSON.stringify({ title: 'L2', position: 0 }),
        },
        env,
      )
    ).json()) as { id: string }

    async function inviteAndAccept(
      email: string,
      payload: Record<string, unknown>,
    ) {
      const inv = (await (
        await api.request(
          '/api/invites',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
            body: JSON.stringify(payload),
          },
          env,
        )
      ).json()) as { token: string }
      const acc = await api.request(
        `/api/invites/${inv.token}/accept`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: email,
            email,
            password: 'password-123456',
          }),
        },
        env,
      )
      return acc.headers.get('set-cookie')!.split(';')[0]!
    }

    const creatorCookie = await inviteAndAccept('creator@learnia.dev', {
      instanceRole: 'creator',
    })
    const studentCookie = await inviteAndAccept('student@learnia.dev', {
      courseId: course1.id,
      courseRole: 'student',
    })
    const editorCookie = await inviteAndAccept('editor@learnia.dev', {
      courseId: course1.id,
      courseRole: 'editor',
    })

    // No AI key configured anywhere: authz must run BEFORE AI key resolution!
    // 1. Learner (student) cannot use mode=author without courseId -> 403 AUTH_FORBIDDEN
    const learnerAuthorNoCourse = await api.request(
      '/api/ai/chat',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: studentCookie },
        body: JSON.stringify({
          mode: 'author',
          messages: [{ role: 'user', content: 'Draft outline' }],
        }),
      },
      env,
    )
    expect(learnerAuthorNoCourse.status).toBe(403)
    expect(await learnerAuthorNoCourse.json()).toMatchObject({
      error: { code: 'AUTH_FORBIDDEN' },
    })

    // 2. Student cannot use mode=author on a course they cannot edit -> 403 COURSE_FORBIDDEN
    const studentAuthorWithCourse = await api.request(
      '/api/ai/chat',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: studentCookie },
        body: JSON.stringify({
          mode: 'author',
          courseId: course1.id,
          messages: [{ role: 'user', content: 'Draft lesson' }],
        }),
      },
      env,
    )
    expect(studentAuthorWithCourse.status).toBe(403)
    expect(await studentAuthorWithCourse.json()).toMatchObject({
      error: { code: 'COURSE_FORBIDDEN' },
    })

    // 3. Creator without courseId passes author authz -> hits 400 AI_NOT_CONFIGURED
    const creatorAuthorNoCourse = await api.request(
      '/api/ai/chat',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: creatorCookie },
        body: JSON.stringify({
          mode: 'author',
          messages: [{ role: 'user', content: 'Draft outline' }],
        }),
      },
      env,
    )
    expect(creatorAuthorNoCourse.status).toBe(400)
    expect(await creatorAuthorNoCourse.json()).toMatchObject({
      error: { code: 'AI_NOT_CONFIGURED' },
    })

    // 4. Editor with courseId passes author authz -> hits 400 AI_NOT_CONFIGURED
    const editorAuthorWithCourse = await api.request(
      '/api/ai/chat',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: editorCookie },
        body: JSON.stringify({
          mode: 'author',
          courseId: course1.id,
          messages: [{ role: 'user', content: 'Draft lesson' }],
        }),
      },
      env,
    )
    expect(editorAuthorWithCourse.status).toBe(400)
    expect(await editorAuthorWithCourse.json()).toMatchObject({
      error: { code: 'AI_NOT_CONFIGURED' },
    })

    // 5. lessonId belonging to a different course -> 404 LESSON_NOT_FOUND
    const wrongLesson = await api.request(
      '/api/ai/chat',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({
          mode: 'tutor',
          courseId: course1.id,
          lessonId: lessonInCourse2.id,
          messages: [{ role: 'user', content: 'Explain this lesson' }],
        }),
      },
      env,
    )
    expect(wrongLesson.status).toBe(404)
    expect(await wrongLesson.json()).toMatchObject({
      error: { code: 'LESSON_NOT_FOUND' },
    })

    // 6. lessonId without courseId -> 400 VALIDATION_ERROR
    const orphanLesson = await api.request(
      '/api/ai/chat',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({
          mode: 'tutor',
          lessonId: lessonInCourse2.id,
          messages: [{ role: 'user', content: 'Explain this lesson' }],
        }),
      },
      env,
    )
    expect(orphanLesson.status).toBe(400)
    expect(await orphanLesson.json()).toMatchObject({
      error: { code: 'VALIDATION_ERROR' },
    })

    // 7. B10: tutorStyle accepts 'qa' and rejects invalid values
    const qaValid = await api.request(
      '/api/ai/chat',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({
          mode: 'tutor',
          tutorStyle: 'qa',
          messages: [{ role: 'user', content: 'What is a closure?' }],
        }),
      },
      env,
    )
    expect(qaValid.status).toBe(400)
    expect(await qaValid.json()).toMatchObject({
      error: { code: 'AI_NOT_CONFIGURED' },
    })

    const invalidStyle = await api.request(
      '/api/ai/chat',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({
          mode: 'tutor',
          tutorStyle: 'lecture',
          messages: [{ role: 'user', content: 'What is a closure?' }],
        }),
      },
      env,
    )
    expect(invalidStyle.status).toBe(400)
    expect(await invalidStyle.json()).toMatchObject({
      error: { code: 'VALIDATION_ERROR' },
    })
  })

  it('scopes in-app chat tools per mode with zero write tools and never exposes quiz answers to students (T1c)', async () => {
    const env = createTestEnv()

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
    const adminCookie = adminRes.headers.get('set-cookie')!.split(';')[0]!

    const course = (await (
      await api.request(
        '/api/courses',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
          body: JSON.stringify({ title: 'Quiz Privacy Course' }),
        },
        env,
      )
    ).json()) as { id: string }

    const mod = (await (
      await api.request(
        `/api/courses/${course.id}/modules`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
          body: JSON.stringify({ title: 'M1', position: 0 }),
        },
        env,
      )
    ).json()) as { id: string }

    const lesson = (await (
      await api.request(
        `/api/courses/${course.id}/modules/${mod.id}/lessons`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
          body: JSON.stringify({
            title: 'L1',
            contentMarkdown: '# Secret Lesson',
            position: 0,
          }),
        },
        env,
      )
    ).json()) as { id: string }

    await api.request(
      `/api/courses/${course.id}/lessons/${lesson.id}/quiz`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({
          title: 'Secret Quiz',
          questions: [
            {
              prompt: 'Pick the right answer',
              options: ['Wrong', 'SecretRight'],
              correctIndex: 1,
              explanation: 'SecretExplanation',
            },
          ],
        }),
      },
      env,
    )

    const inv = (await (
      await api.request(
        '/api/invites',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
          body: JSON.stringify({ courseId: course.id, courseRole: 'student' }),
        },
        env,
      )
    ).json()) as { token: string }
    const acc = (await (
      await api.request(
        `/api/invites/${inv.token}/accept`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: 'Student',
            email: 'student@learnia.dev',
            password: 'password-123456',
          }),
        },
        env,
      )
    ).json()) as { userId: string }

    const allTools = createLearniaTools({
      binding: env.DB,
      actor: { id: acc.userId, instanceRole: 'learner' },
    })
    expect(allTools).toHaveLength(15)

    const authorTools = selectInAppChatTools(allTools, 'author')
    expect(authorTools.map((t) => t.name).toSorted()).toEqual([
      'get_course_outline',
      'get_lesson_content',
      'list_my_courses',
    ])

    const tutorTools = selectInAppChatTools(allTools, 'tutor')
    expect(tutorTools.map((t) => t.name).toSorted()).toEqual([
      'get_course_outline',
      'get_lesson_content',
      'get_my_progress',
      'get_next_lesson',
      'list_my_courses',
    ])

    // Execute every tutor tool as student and verify none leaks correctIndex or explanation
    const toolInputs: Record<string, Record<string, unknown>> = {
      list_my_courses: {},
      get_course_outline: { courseId: course.id },
      get_my_progress: { courseId: course.id },
      get_next_lesson: { courseId: course.id },
      get_lesson_content: { courseId: course.id, lessonId: lesson.id },
    }
    for (const tool of tutorTools) {
      const execute = tool.execute as (input: unknown) => Promise<unknown>
      const output = await execute(toolInputs[tool.name]!)
      const serialized = JSON.stringify(output)
      expect(serialized, tool.name).not.toContain('correctIndex')
      expect(serialized, tool.name).not.toContain('SecretExplanation')
    }
  })

  it('accepts activityMode practice/assess/review/chat and rejects invalid values', async () => {
    const env = createTestEnv()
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
    const cookie = adminRes.headers.get('set-cookie')!.split(';')[0]!
    const post = (activityMode?: string) =>
      api.request(
        '/api/ai/chat',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: cookie },
          body: JSON.stringify({
            mode: 'tutor',
            ...(activityMode ? { activityMode } : {}),
            messages: [{ role: 'user', content: 'Practice me' }],
          }),
        },
        env,
      )

    // Valid modes pass validation and fail only on missing AI config.
    for (const mode of ['practice', 'assess', 'review', 'chat', undefined]) {
      const res = await post(mode)
      expect(res.status, mode).toBe(400)
      expect(await res.json()).toMatchObject({
        error: { code: 'AI_NOT_CONFIGURED' },
      })
    }
    const invalid = await post('lecture')
    expect(invalid.status).toBe(400)
    expect(await invalid.json()).toMatchObject({
      error: { code: 'VALIDATION_ERROR' },
    })
  })
})
