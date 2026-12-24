import { createDb, schema } from '@learnia/db'
import { ERROR_CODES } from '@learnia/domain'
import { describe, expect, it } from 'vitest'
import { createTestEnv } from '../../../test-utils/memory-d1'
import { createLearningRepository } from '../../learning/infrastructure/learning.repository'
import { createCourseRepository } from '../../courses/infrastructure/course.repository'
import { createLearniaMcpServer } from './mcp.routes'

async function callMcpTool(
  server: ReturnType<typeof createLearniaMcpServer>,
  name: string,
  args: Record<string, unknown> = {},
) {
  const res = await server.handle(
    new Request('http://localhost:3000/api/mcp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: { name, arguments: args },
      }),
    }),
  )
  const text = await res.text()
  const contentType = res.headers.get('content-type') ?? ''
  const body = contentType.includes('text/event-stream')
    ? JSON.parse(
        text
          .split('\n')
          .find((line) => line.startsWith('data: '))!
          .slice(6),
      )
    : JSON.parse(text)
  return { status: res.status, body }
}

function parseToolSuccess<T>(res: { body: { result?: { isError?: boolean; content?: Array<{ text: string }> }; error?: unknown } }): T {
  expect(res.body.error).toBeUndefined()
  expect(res.body.result?.isError).not.toBe(true)
  return JSON.parse(res.body.result!.content![0]!.text) as T
}

function expectMcpError(
  res: { body: { result?: { isError?: boolean; content?: Array<{ text: string }> }; error?: { code: number; message: string } } },
  expectedCode?: string,
) {
  if (res.body.error) {
    if (expectedCode) {
      expect(res.body.error.message).toContain(expectedCode)
    }
    return
  }
  expect(res.body.result?.isError).toBe(true)
  if (expectedCode) {
    expect(res.body.result?.content?.[0]?.text).toContain(expectedCode)
  }
}

async function seedTwoCoursesFixture() {
  const env = createTestEnv()
  const db = createDb(env.DB)
  const now = new Date()

  await db.insert(schema.user).values([
    {
      id: 'admin-1',
      name: 'Admin',
      email: 'admin@test.local',
      emailVerified: true,
      role: 'super_admin',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'owner-1',
      name: 'Owner',
      email: 'owner@test.local',
      emailVerified: true,
      role: 'creator',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'editor-1',
      name: 'Editor',
      email: 'editor@test.local',
      emailVerified: true,
      role: 'learner',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'student-1',
      name: 'Student',
      email: 'student@test.local',
      emailVerified: true,
      role: 'learner',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'outsider-1',
      name: 'Outsider',
      email: 'outsider@test.local',
      emailVerified: true,
      role: 'learner',
      createdAt: now,
      updatedAt: now,
    },
  ])

  const ownerServer = createLearniaMcpServer(env.DB, {
    id: 'owner-1',
    instanceRole: 'creator',
  })
  const adminServer = createLearniaMcpServer(env.DB, {
    id: 'admin-1',
    instanceRole: 'super_admin',
  })
  const editorServer = createLearniaMcpServer(env.DB, {
    id: 'editor-1',
    instanceRole: 'learner',
  })
  const studentServer = createLearniaMcpServer(env.DB, {
    id: 'student-1',
    instanceRole: 'learner',
  })
  const outsiderServer = createLearniaMcpServer(env.DB, {
    id: 'outsider-1',
    instanceRole: 'learner',
  })

  const courseA = parseToolSuccess<{ id: string }>(
    await callMcpTool(ownerServer, 'create_course', {
      title: 'Course A',
      description: 'First course',
    }),
  )
  const modA = parseToolSuccess<{ id: string }>(
    await callMcpTool(ownerServer, 'upsert_module', {
      courseId: courseA.id,
      title: 'Module A',
      position: 0,
    }),
  )
  const lessonA = parseToolSuccess<{ id: string }>(
    await callMcpTool(ownerServer, 'upsert_lesson', {
      courseId: courseA.id,
      moduleId: modA.id,
      title: 'Lesson A',
      contentMarkdown: '# Lesson A',
      position: 0,
    }),
  )
  parseToolSuccess(
    await callMcpTool(ownerServer, 'upsert_quiz', {
      courseId: courseA.id,
      lessonId: lessonA.id,
      title: 'Quiz A',
      questions: [
        {
          prompt: '2 + 2 = ?',
          options: ['3', '4'],
          correctIndex: 1,
          explanation: 'Basic arithmetic',
        },
      ],
    }),
  )

  const courseB = parseToolSuccess<{ id: string }>(
    await callMcpTool(ownerServer, 'create_course', {
      title: 'Course B',
      description: 'Second course',
    }),
  )
  const modB = parseToolSuccess<{ id: string }>(
    await callMcpTool(ownerServer, 'upsert_module', {
      courseId: courseB.id,
      title: 'Module B',
      position: 0,
    }),
  )
  const lessonB = parseToolSuccess<{ id: string }>(
    await callMcpTool(ownerServer, 'upsert_lesson', {
      courseId: courseB.id,
      moduleId: modB.id,
      title: 'Lesson B',
      contentMarkdown: '# Lesson B',
      position: 0,
    }),
  )
  parseToolSuccess(
    await callMcpTool(ownerServer, 'upsert_quiz', {
      courseId: courseB.id,
      lessonId: lessonB.id,
      title: 'Quiz B',
      questions: [
        {
          prompt: '1 + 1 = ?',
          options: ['2', '3'],
          correctIndex: 0,
          explanation: 'Two',
        },
      ],
    }),
  )

  await db.insert(schema.courseMembers).values([
    {
      courseId: courseA.id,
      userId: 'editor-1',
      role: 'editor',
      canInvite: false,
      joinedAt: now,
    },
    {
      courseId: courseA.id,
      userId: 'student-1',
      role: 'student',
      canInvite: false,
      joinedAt: now,
    },
  ])

  return {
    env,
    ownerServer,
    adminServer,
    editorServer,
    studentServer,
    outsiderServer,
    courseA,
    modA,
    lessonA,
    courseB,
    modB,
    lessonB,
  }
}

describe('MCP learnia-tools HTTP parity', () => {
  it('enforces quiz validation limits: 2-6 options, max 50 questions, and correctIndex in range', async () => {
    const { ownerServer, courseA, lessonA } = await seedTwoCoursesFixture()

    // Too few options (< 2)
    expectMcpError(
      await callMcpTool(ownerServer, 'upsert_quiz', {
        courseId: courseA.id,
        lessonId: lessonA.id,
        title: 'Bad Options Low',
        questions: [{ prompt: 'Q1', options: ['Only one'], correctIndex: 0 }],
      }),
    )

    // Too many options (> 6)
    expectMcpError(
      await callMcpTool(ownerServer, 'upsert_quiz', {
        courseId: courseA.id,
        lessonId: lessonA.id,
        title: 'Bad Options High',
        questions: [
          {
            prompt: 'Q1',
            options: ['1', '2', '3', '4', '5', '6', '7'],
            correctIndex: 0,
          },
        ],
      }),
    )

    // Too many questions (> 50)
    const tooManyQuestions = Array.from({ length: 51 }, (_, i) => ({
      prompt: `Question ${i + 1}`,
      options: ['A', 'B'],
      correctIndex: 0,
    }))
    expectMcpError(
      await callMcpTool(ownerServer, 'upsert_quiz', {
        courseId: courseA.id,
        lessonId: lessonA.id,
        title: 'Too Many Questions',
        questions: tooManyQuestions,
      }),
    )

    // correctIndex out of range (>= options.length)
    expectMcpError(
      await callMcpTool(ownerServer, 'upsert_quiz', {
        courseId: courseA.id,
        lessonId: lessonA.id,
        title: 'Out Of Range Index',
        questions: [
          {
            prompt: 'Q1',
            options: ['A', 'B'],
            correctIndex: 2,
          },
        ],
      }),
      ERROR_CODES.VALIDATION_ERROR,
    )
  })

  it('enforces string length limits and rejects whitespace-only trimmed titles/prompts/options', async () => {
    const { ownerServer, studentServer, courseA, modA, lessonA } =
      await seedTwoCoursesFixture()

    // Whitespace-only titles must be rejected with VALIDATION_ERROR
    expectMcpError(
      await callMcpTool(ownerServer, 'create_course', { title: '   ' }),
      ERROR_CODES.VALIDATION_ERROR,
    )
    expectMcpError(
      await callMcpTool(ownerServer, 'upsert_module', {
        courseId: courseA.id,
        title: '   ',
      }),
      ERROR_CODES.VALIDATION_ERROR,
    )
    expectMcpError(
      await callMcpTool(ownerServer, 'upsert_lesson', {
        courseId: courseA.id,
        moduleId: modA.id,
        title: '   ',
      }),
      ERROR_CODES.VALIDATION_ERROR,
    )
    expectMcpError(
      await callMcpTool(ownerServer, 'upsert_quiz', {
        courseId: courseA.id,
        lessonId: lessonA.id,
        title: 'Valid Quiz',
        questions: [{ prompt: '   ', options: ['A', 'B'], correctIndex: 0 }],
      }),
      ERROR_CODES.VALIDATION_ERROR,
    )
    expectMcpError(
      await callMcpTool(ownerServer, 'upsert_quiz', {
        courseId: courseA.id,
        lessonId: lessonA.id,
        title: 'Valid Quiz',
        questions: [{ prompt: 'Q1', options: ['   ', 'B'], correctIndex: 0 }],
      }),
      ERROR_CODES.VALIDATION_ERROR,
    )

    // Length limits: title > 200, description > 2000, note > 50_000
    expectMcpError(
      await callMcpTool(ownerServer, 'create_course', {
        title: 'x'.repeat(201),
      }),
    )
    expectMcpError(
      await callMcpTool(ownerServer, 'create_course', {
        title: 'Valid',
        description: 'x'.repeat(2001),
      }),
    )
    expectMcpError(
      await callMcpTool(studentServer, 'save_lesson_note', {
        courseId: courseA.id,
        lessonId: lessonA.id,
        contentMarkdown: 'x'.repeat(50_001),
      }),
    )
  })

  it('refuses cross-course IDs and returns typed errors for missing courses', async () => {
    const {
      env,
      ownerServer,
      adminServer,
      courseA,
      modA,
      lessonA,
      modB,
      lessonB,
    } = await seedTwoCoursesFixture()

    // Super admin creating a module on a nonexistent course gets typed COURSE_NOT_FOUND
    expectMcpError(
      await callMcpTool(adminServer, 'upsert_module', {
        courseId: 'nonexistent-course',
        title: 'Orphan Module',
      }),
      ERROR_CODES.COURSE_NOT_FOUND,
    )

    // Cross-course moduleId on upsert_module update
    expectMcpError(
      await callMcpTool(ownerServer, 'upsert_module', {
        courseId: courseA.id,
        moduleId: modB.id,
        title: 'Hijack Module',
      }),
      ERROR_CODES.COURSE_NOT_FOUND,
    )

    // The objective is stored, and an update that does not mention it keeps it
    const upsert = async (input: Record<string, unknown>) =>
      parseToolSuccess<{ id: string }>(
        await callMcpTool(ownerServer, 'upsert_lesson', {
          courseId: courseA.id,
          moduleId: modA.id,
          title: 'With objective',
          position: 5,
          ...input,
        }),
      )
    const { id: lessonId } = await upsert({ objective: 'Bake bread' })
    await upsert({ lessonId, contentMarkdown: 'Text' })
    const { lesson } = (await createCourseRepository(env.DB).getLessonDetail(courseA.id, lessonId))!
    expect(lesson.objective).toBe('Bake bread')
    await createCourseRepository(env.DB).deleteLesson(courseA.id, lessonId)

    // Cross-course moduleId on upsert_lesson create AND update
    expectMcpError(
      await callMcpTool(ownerServer, 'upsert_lesson', {
        courseId: courseA.id,
        moduleId: modB.id,
        title: 'Cross Module Create',
      }),
      ERROR_CODES.COURSE_NOT_FOUND,
    )
    expectMcpError(
      await callMcpTool(ownerServer, 'upsert_lesson', {
        courseId: courseA.id,
        moduleId: modB.id,
        lessonId: lessonA.id,
        title: 'Cross Module Update',
      }),
      ERROR_CODES.COURSE_NOT_FOUND,
    )

    // Cross-course lessonId on upsert_lesson update
    expectMcpError(
      await callMcpTool(ownerServer, 'upsert_lesson', {
        courseId: courseA.id,
        moduleId: modA.id,
        lessonId: lessonB.id,
        title: 'Cross Lesson Update',
      }),
      ERROR_CODES.LESSON_NOT_FOUND,
    )

    // Cross-course lessonId on read/learn/quiz tools
    expectMcpError(
      await callMcpTool(ownerServer, 'get_lesson_content', {
        courseId: courseA.id,
        lessonId: lessonB.id,
      }),
      ERROR_CODES.LESSON_NOT_FOUND,
    )
    expectMcpError(
      await callMcpTool(ownerServer, 'submit_quiz_attempt', {
        courseId: courseA.id,
        lessonId: lessonB.id,
        answers: [0],
      }),
      ERROR_CODES.LESSON_NOT_FOUND,
    )
    expectMcpError(
      await callMcpTool(ownerServer, 'mark_lesson_completed', {
        courseId: courseA.id,
        lessonId: lessonB.id,
        completed: true,
      }),
      ERROR_CODES.LESSON_NOT_FOUND,
    )
    expectMcpError(
      await callMcpTool(ownerServer, 'save_lesson_note', {
        courseId: courseA.id,
        lessonId: lessonB.id,
        contentMarkdown: 'note',
      }),
      ERROR_CODES.LESSON_NOT_FOUND,
    )
    expectMcpError(
      await callMcpTool(ownerServer, 'upsert_quiz', {
        courseId: courseA.id,
        lessonId: lessonB.id,
        title: 'Cross Quiz',
        questions: [{ prompt: 'Q', options: ['A', 'B'], correctIndex: 0 }],
      }),
      ERROR_CODES.LESSON_NOT_FOUND,
    )
  })

  it('enforces RBAC across student, editor, outsider, and super_admin and hides quiz answers from students', async () => {
    const {
      ownerServer,
      adminServer,
      editorServer,
      studentServer,
      outsiderServer,
      courseA,
      modA,
      lessonA,
    } = await seedTwoCoursesFixture()

    // Outsider cannot read or edit Course A
    expectMcpError(
      await callMcpTool(outsiderServer, 'get_course_outline', {
        courseId: courseA.id,
      }),
      ERROR_CODES.COURSE_FORBIDDEN,
    )
    expectMcpError(
      await callMcpTool(outsiderServer, 'get_my_progress', {
        courseId: courseA.id,
      }),
      ERROR_CODES.COURSE_FORBIDDEN,
    )
    expectMcpError(
      await callMcpTool(outsiderServer, 'get_next_lesson', {
        courseId: courseA.id,
      }),
      ERROR_CODES.COURSE_FORBIDDEN,
    )
    expectMcpError(
      await callMcpTool(outsiderServer, 'get_lesson_content', {
        courseId: courseA.id,
        lessonId: lessonA.id,
      }),
      ERROR_CODES.COURSE_FORBIDDEN,
    )
    expectMcpError(
      await callMcpTool(outsiderServer, 'submit_quiz_attempt', {
        courseId: courseA.id,
        lessonId: lessonA.id,
        answers: [1],
      }),
      ERROR_CODES.COURSE_FORBIDDEN,
    )
    expectMcpError(
      await callMcpTool(outsiderServer, 'mark_lesson_completed', {
        courseId: courseA.id,
        lessonId: lessonA.id,
      }),
      ERROR_CODES.COURSE_FORBIDDEN,
    )
    expectMcpError(
      await callMcpTool(outsiderServer, 'save_lesson_note', {
        courseId: courseA.id,
        lessonId: lessonA.id,
        contentMarkdown: 'no access',
      }),
      ERROR_CODES.COURSE_FORBIDDEN,
    )

    // Student cannot author
    expectMcpError(
      await callMcpTool(studentServer, 'create_course', { title: 'Nope' }),
      ERROR_CODES.AUTH_FORBIDDEN,
    )
    expectMcpError(
      await callMcpTool(studentServer, 'upsert_module', {
        courseId: courseA.id,
        title: 'Nope',
      }),
      ERROR_CODES.COURSE_FORBIDDEN,
    )
    expectMcpError(
      await callMcpTool(studentServer, 'upsert_lesson', {
        courseId: courseA.id,
        moduleId: modA.id,
        title: 'Nope',
      }),
      ERROR_CODES.COURSE_FORBIDDEN,
    )
    expectMcpError(
      await callMcpTool(studentServer, 'upsert_quiz', {
        courseId: courseA.id,
        lessonId: lessonA.id,
        title: 'Nope',
        questions: [{ prompt: 'Q', options: ['A', 'B'], correctIndex: 0 }],
      }),
      ERROR_CODES.COURSE_FORBIDDEN,
    )

    // Student does NOT see correctIndex or explanation before an attempt
    const studentLesson = parseToolSuccess<{
      quiz: {
        questions: Array<{
          prompt: string
          options: string[]
          correctIndex?: number
          explanation?: string
        }>
      }
    }>(
      await callMcpTool(studentServer, 'get_lesson_content', {
        courseId: courseA.id,
        lessonId: lessonA.id,
      }),
    )
    expect(studentLesson.quiz.questions[0]?.correctIndex).toBeUndefined()
    expect(studentLesson.quiz.questions[0]?.explanation).toBeUndefined()

    // Owner, editor, and super_admin DO see correctIndex and explanation
    for (const server of [ownerServer, editorServer, adminServer]) {
      const lesson = parseToolSuccess<{
        quiz: {
          questions: Array<{ correctIndex?: number; explanation?: string }>
        }
      }>(
        await callMcpTool(server, 'get_lesson_content', {
          courseId: courseA.id,
          lessonId: lessonA.id,
        }),
      )
      expect(lesson.quiz.questions[0]?.correctIndex).toBe(1)
      expect(lesson.quiz.questions[0]?.explanation).toBe('Basic arithmetic')
    }
  })

  it('stores attempt results identically to HTTP and rejects wrong answer count with VALIDATION_ERROR', async () => {
    const { env, studentServer, courseA, lessonA } =
      await seedTwoCoursesFixture()

    // Wrong answer count throws typed VALIDATION_ERROR
    expectMcpError(
      await callMcpTool(studentServer, 'submit_quiz_attempt', {
        courseId: courseA.id,
        lessonId: lessonA.id,
        answers: [0, 1],
      }),
      ERROR_CODES.VALIDATION_ERROR,
    )

    // Valid submission stores full StoredGradedQuestionResult snapshot
    const submitted = parseToolSuccess<{
      attemptId: string
      score: number
      maxScore: number
      percentage: number
    }>(
      await callMcpTool(studentServer, 'submit_quiz_attempt', {
        courseId: courseA.id,
        lessonId: lessonA.id,
        answers: [1],
      }),
    )
    expect(submitted.score).toBe(1)
    expect(submitted.maxScore).toBe(1)
    expect(submitted.percentage).toBe(100)

    const learningRepo = createLearningRepository(env.DB)
    const quizData = await learningRepo.getQuizWithQuestions(lessonA.id)
    const attempts = await learningRepo.listQuizAttempts(
      quizData!.quiz.id,
      'student-1',
    )
    expect(attempts).toHaveLength(1)
    const storedResults = JSON.parse(attempts[0]!.resultsJson!) as Array<{
      prompt: string
      options: string[]
      selectedIndex: number
      correctIndex: number
      correct: boolean
      explanation: string
    }>
    expect(storedResults).toEqual([
      expect.objectContaining({
        prompt: '2 + 2 = ?',
        options: ['3', '4'],
        selectedIndex: 1,
        correctIndex: 1,
        correct: true,
        explanation: 'Basic arithmetic',
      }),
    ])
  })
})
