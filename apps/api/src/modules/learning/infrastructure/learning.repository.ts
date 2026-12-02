import {
  and,
  asc,
  createDb,
  desc,
  eq,
  inArray,
  schema,
  type D1Binding,
} from '@learnia/db'

export function createLearningRepository(binding: D1Binding) {
  const db = createDb(binding)

  return {
    async lessonBelongsToCourse(
      courseId: string,
      lessonId: string,
    ): Promise<boolean> {
      const [row] = await db
        .select({ id: schema.lessons.id })
        .from(schema.lessons)
        .innerJoin(
          schema.modules,
          eq(schema.lessons.moduleId, schema.modules.id),
        )
        .where(
          and(
            eq(schema.lessons.id, lessonId),
            eq(schema.modules.courseId, courseId),
          ),
        )
        .limit(1)
      return Boolean(row)
    },

    async setLessonProgress(params: {
      userId: string
      lessonId: string
      completed: boolean
      now: Date
    }) {
      const completedAt = params.completed ? params.now : null
      await db
        .insert(schema.lessonProgress)
        .values({
          userId: params.userId,
          lessonId: params.lessonId,
          completed: params.completed,
          completedAt,
          updatedAt: params.now,
        })
        .onConflictDoUpdate({
          target: [schema.lessonProgress.userId, schema.lessonProgress.lessonId],
          set: {
            completed: params.completed,
            completedAt,
            updatedAt: params.now,
          },
        })

      return {
        lessonId: params.lessonId,
        completed: params.completed,
        completedAt,
        updatedAt: params.now,
      }
    },

    async getCourseProgressData(courseId: string, userId: string) {
      const courseModules = await db
        .select({ id: schema.modules.id })
        .from(schema.modules)
        .where(eq(schema.modules.courseId, courseId))
        .orderBy(asc(schema.modules.position))

      if (courseModules.length === 0) {
        return { orderedLessonIds: [] as string[], completedLessonIds: new Set<string>() }
      }

      const moduleIds = courseModules.map((m) => m.id)
      const moduleOrder = new Map(moduleIds.map((id, idx) => [id, idx]))

      const lessons = await db
        .select({
          id: schema.lessons.id,
          moduleId: schema.lessons.moduleId,
          position: schema.lessons.position,
        })
        .from(schema.lessons)
        .where(inArray(schema.lessons.moduleId, moduleIds))
        .orderBy(asc(schema.lessons.position))

      lessons.sort(
        (a, b) =>
          (moduleOrder.get(a.moduleId) ?? 0) -
            (moduleOrder.get(b.moduleId) ?? 0) || a.position - b.position,
      )

      const orderedLessonIds = lessons.map((l) => l.id)
      if (orderedLessonIds.length === 0) {
        return { orderedLessonIds, completedLessonIds: new Set<string>() }
      }

      const progressRows = await db
        .select({ lessonId: schema.lessonProgress.lessonId })
        .from(schema.lessonProgress)
        .where(
          and(
            eq(schema.lessonProgress.userId, userId),
            eq(schema.lessonProgress.completed, true),
            inArray(schema.lessonProgress.lessonId, orderedLessonIds),
          ),
        )

      return {
        orderedLessonIds,
        completedLessonIds: new Set(progressRows.map((r) => r.lessonId)),
      }
    },

    async getQuizWithQuestions(lessonId: string) {
      const [quiz] = await db
        .select()
        .from(schema.quizzes)
        .where(eq(schema.quizzes.lessonId, lessonId))
        .limit(1)
      if (!quiz) return null

      const questions = await db
        .select()
        .from(schema.quizQuestions)
        .where(eq(schema.quizQuestions.quizId, quiz.id))
        .orderBy(asc(schema.quizQuestions.position))

      return { quiz, questions }
    },

    async recordQuizAttempt(params: {
      userId: string
      quizId: string
      score: number
      maxScore: number
      answers: number[]
      now: Date
    }) {
      const attempt = {
        id: crypto.randomUUID(),
        userId: params.userId,
        quizId: params.quizId,
        score: params.score,
        maxScore: params.maxScore,
        answersJson: JSON.stringify(params.answers),
        createdAt: params.now,
      }
      await db.insert(schema.quizAttempts).values(attempt)
      return attempt
    },

    async listQuizAttempts(quizId: string, userId: string) {
      return db
        .select()
        .from(schema.quizAttempts)
        .where(
          and(
            eq(schema.quizAttempts.quizId, quizId),
            eq(schema.quizAttempts.userId, userId),
          ),
        )
        .orderBy(desc(schema.quizAttempts.createdAt))
    },

    async getLessonNote(lessonId: string, userId: string) {
      const [row] = await db
        .select()
        .from(schema.lessonNotes)
        .where(
          and(
            eq(schema.lessonNotes.lessonId, lessonId),
            eq(schema.lessonNotes.userId, userId),
          ),
        )
        .limit(1)
      return row ?? null
    },

    async upsertLessonNote(params: {
      lessonId: string
      userId: string
      contentMarkdown: string
      now: Date
    }) {
      await db
        .insert(schema.lessonNotes)
        .values({
          userId: params.userId,
          lessonId: params.lessonId,
          contentMarkdown: params.contentMarkdown,
          updatedAt: params.now,
        })
        .onConflictDoUpdate({
          target: [schema.lessonNotes.userId, schema.lessonNotes.lessonId],
          set: {
            contentMarkdown: params.contentMarkdown,
            updatedAt: params.now,
          },
        })

      return {
        lessonId: params.lessonId,
        contentMarkdown: params.contentMarkdown,
        updatedAt: params.now,
      }
    },
  }
}
