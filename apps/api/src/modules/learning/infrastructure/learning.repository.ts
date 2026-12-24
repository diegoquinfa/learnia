import {
  and,
  asc,
  createDb,
  desc,
  eq,
  schema,
  sql,
  type D1Binding,
} from '@learnia/db'
import {
  orderOutlineLessons,
  type OutlineLessonProgressItem,
  type StoredGradedQuestionResult,
} from '../domain/learning.policy'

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
      const [courseModules, rawLessons, quizRows, progressRows, attemptRows] =
        await Promise.all([
          db
            .select({
              id: schema.modules.id,
              position: schema.modules.position,
            })
            .from(schema.modules)
            .where(eq(schema.modules.courseId, courseId))
            .orderBy(asc(schema.modules.position)),
          db
            .select({
              id: schema.lessons.id,
              moduleId: schema.lessons.moduleId,
              title: schema.lessons.title,
              position: schema.lessons.position,
            })
            .from(schema.lessons)
            .innerJoin(
              schema.modules,
              eq(schema.lessons.moduleId, schema.modules.id),
            )
            .where(eq(schema.modules.courseId, courseId))
            .orderBy(asc(schema.lessons.position)),
          db
            .select({
              id: schema.quizzes.id,
              lessonId: schema.quizzes.lessonId,
              title: schema.quizzes.title,
            })
            .from(schema.quizzes)
            .innerJoin(
              schema.lessons,
              eq(schema.quizzes.lessonId, schema.lessons.id),
            )
            .innerJoin(
              schema.modules,
              eq(schema.lessons.moduleId, schema.modules.id),
            )
            .where(eq(schema.modules.courseId, courseId)),
          db
            .select({ lessonId: schema.lessonProgress.lessonId })
            .from(schema.lessonProgress)
            .innerJoin(
              schema.lessons,
              eq(schema.lessonProgress.lessonId, schema.lessons.id),
            )
            .innerJoin(
              schema.modules,
              eq(schema.lessons.moduleId, schema.modules.id),
            )
            .where(
              and(
                eq(schema.lessonProgress.userId, userId),
                eq(schema.lessonProgress.completed, true),
                eq(schema.modules.courseId, courseId),
              ),
            ),
          db
            .select({
              lessonId: schema.quizzes.lessonId,
              score: schema.quizAttempts.score,
              maxScore: schema.quizAttempts.maxScore,
              createdAt: schema.quizAttempts.createdAt,
            })
            .from(schema.quizAttempts)
            .innerJoin(
              schema.quizzes,
              eq(schema.quizAttempts.quizId, schema.quizzes.id),
            )
            .innerJoin(
              schema.lessons,
              eq(schema.quizzes.lessonId, schema.lessons.id),
            )
            .innerJoin(
              schema.modules,
              eq(schema.lessons.moduleId, schema.modules.id),
            )
            .where(
              and(
                eq(schema.quizAttempts.userId, userId),
                eq(schema.modules.courseId, courseId),
              ),
            ),
        ])

      if (courseModules.length === 0 || rawLessons.length === 0) {
        return {
          orderedLessons: [] as OutlineLessonProgressItem[],
          completedLessonIds: new Set<string>(),
          attemptedQuizLessonIds: new Set<string>(),
          attempts: attemptRows,
        }
      }

      const sortedLessons = orderOutlineLessons(courseModules, rawLessons)
      const quizByLesson = new Map(quizRows.map((q) => [q.lessonId, q]))

      const orderedLessons: OutlineLessonProgressItem[] = sortedLessons.map(
        (lesson) => {
          const quiz = quizByLesson.get(lesson.id)
          return {
            id: lesson.id,
            title: lesson.title,
            quiz: quiz ? { id: quiz.id, title: quiz.title } : null,
          }
        },
      )

      return {
        orderedLessons,
        completedLessonIds: new Set(progressRows.map((r) => r.lessonId)),
        attemptedQuizLessonIds: new Set(attemptRows.map((r) => r.lessonId)),
        attempts: attemptRows,
      }
    },

    async getLearningOverviewData(userId: string) {
      const [
        memberships,
        allModules,
        allLessons,
        allQuizzes,
        progressRows,
        noteRows,
        attemptRows,
      ] = await Promise.all([
        db
          .select({
            course: schema.courses,
            programTitle: sql<string | null>`${schema.programs.title}`.as('program_title'),
            programDescription: sql<string | null>`${schema.programs.description}`.as(
              'program_description',
            ),
            myRole: schema.courseAccess.role,
          })
          .from(schema.courseAccess)
          .innerJoin(
            schema.courses,
            eq(schema.courseAccess.courseId, schema.courses.id),
          )
          .leftJoin(schema.programs, eq(schema.courses.programId, schema.programs.id))
          .where(eq(schema.courseAccess.userId, userId)),
        db
          .select({
            id: schema.modules.id,
            courseId: schema.modules.courseId,
            position: schema.modules.position,
          })
          .from(schema.modules)
          .innerJoin(
            schema.courseAccess,
            eq(schema.modules.courseId, schema.courseAccess.courseId),
          )
          .where(eq(schema.courseAccess.userId, userId)),
        db
          .select({
            id: schema.lessons.id,
            moduleId: schema.lessons.moduleId,
            title: schema.lessons.title,
            position: schema.lessons.position,
          })
          .from(schema.lessons)
          .innerJoin(
            schema.modules,
            eq(schema.lessons.moduleId, schema.modules.id),
          )
          .innerJoin(
            schema.courseAccess,
            eq(schema.modules.courseId, schema.courseAccess.courseId),
          )
          .where(eq(schema.courseAccess.userId, userId)),
        db
          .select({
            id: schema.quizzes.id,
            lessonId: schema.quizzes.lessonId,
            title: schema.quizzes.title,
          })
          .from(schema.quizzes)
          .innerJoin(
            schema.lessons,
            eq(schema.quizzes.lessonId, schema.lessons.id),
          )
          .innerJoin(
            schema.modules,
            eq(schema.lessons.moduleId, schema.modules.id),
          )
          .innerJoin(
            schema.courseAccess,
            eq(schema.modules.courseId, schema.courseAccess.courseId),
          )
          .where(eq(schema.courseAccess.userId, userId)),
        db
          .select({
            lessonId: schema.lessonProgress.lessonId,
            completed: schema.lessonProgress.completed,
            completedAt: schema.lessonProgress.completedAt,
            updatedAt: schema.lessonProgress.updatedAt,
          })
          .from(schema.lessonProgress)
          .innerJoin(
            schema.lessons,
            eq(schema.lessonProgress.lessonId, schema.lessons.id),
          )
          .innerJoin(
            schema.modules,
            eq(schema.lessons.moduleId, schema.modules.id),
          )
          .innerJoin(
            schema.courseAccess,
            eq(schema.modules.courseId, schema.courseAccess.courseId),
          )
          .where(
            and(
              eq(schema.lessonProgress.userId, userId),
              eq(schema.courseAccess.userId, userId),
            ),
          ),
        db
          .select({
            lessonId: schema.lessonNotes.lessonId,
            updatedAt: schema.lessonNotes.updatedAt,
          })
          .from(schema.lessonNotes)
          .innerJoin(
            schema.lessons,
            eq(schema.lessonNotes.lessonId, schema.lessons.id),
          )
          .innerJoin(
            schema.modules,
            eq(schema.lessons.moduleId, schema.modules.id),
          )
          .innerJoin(
            schema.courseAccess,
            eq(schema.modules.courseId, schema.courseAccess.courseId),
          )
          .where(
            and(
              eq(schema.lessonNotes.userId, userId),
              eq(schema.courseAccess.userId, userId),
            ),
          ),
        db
          .select({
            courseId: schema.modules.courseId,
            lessonId: schema.quizzes.lessonId,
            title: schema.quizzes.title,
            score: schema.quizAttempts.score,
            maxScore: schema.quizAttempts.maxScore,
            createdAt: schema.quizAttempts.createdAt,
          })
          .from(schema.quizAttempts)
          .innerJoin(
            schema.quizzes,
            eq(schema.quizAttempts.quizId, schema.quizzes.id),
          )
          .innerJoin(
            schema.lessons,
            eq(schema.quizzes.lessonId, schema.lessons.id),
          )
          .innerJoin(
            schema.modules,
            eq(schema.lessons.moduleId, schema.modules.id),
          )
          .innerJoin(
            schema.courseAccess,
            eq(schema.modules.courseId, schema.courseAccess.courseId),
          )
          .where(
            and(
              eq(schema.quizAttempts.userId, userId),
              eq(schema.courseAccess.userId, userId),
            ),
          ),
      ])

      const quizByLesson = new Map(allQuizzes.map((q) => [q.lessonId, q]))
      const completedLessonIds = new Set(
        progressRows.filter((r) => r.completed).map((r) => r.lessonId),
      )
      const attemptedQuizLessonIds = new Set<string>()
      const latestActivityByLesson = new Map<string, Date>()

      const recordActivity = (lessonId: string, at: Date) => {
        const prev = latestActivityByLesson.get(lessonId)
        if (!prev || at.getTime() > prev.getTime()) {
          latestActivityByLesson.set(lessonId, at)
        }
      }

      for (const row of progressRows) {
        recordActivity(row.lessonId, row.updatedAt)
      }
      for (const row of noteRows) {
        recordActivity(row.lessonId, row.updatedAt)
      }
      for (const row of attemptRows) {
        attemptedQuizLessonIds.add(row.lessonId)
        recordActivity(row.lessonId, row.createdAt)
      }

      const courses = memberships.map(({ course, programTitle, programDescription, myRole }) => {
        const courseModules = allModules.filter((m) => m.courseId === course.id)
        const courseModuleIds = new Set(courseModules.map((m) => m.id))
        const courseLessons = allLessons.filter((l) =>
          courseModuleIds.has(l.moduleId),
        )
        const sortedLessons = orderOutlineLessons(courseModules, courseLessons)

        let lastActivityAt: Date | null = null
        const orderedLessons: OutlineLessonProgressItem[] = []
        for (const lesson of sortedLessons) {
          const at = latestActivityByLesson.get(lesson.id)
          if (at && (!lastActivityAt || at.getTime() > lastActivityAt.getTime())) {
            lastActivityAt = at
          }
          const quiz = quizByLesson.get(lesson.id)
          orderedLessons.push({
            id: lesson.id,
            title: lesson.title,
            quiz: quiz ? { id: quiz.id, title: quiz.title } : null,
          })
        }

        return {
          course,
          programTitle,
          programDescription,
          myRole,
          orderedLessons,
          completedLessonIds,
          attemptedQuizLessonIds,
          lastActivityAt,
        }
      })
      return { courses, completions: progressRows, attempts: attemptRows }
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
      results: StoredGradedQuestionResult[]
      now: Date
    }) {
      const attempt = {
        id: crypto.randomUUID(),
        userId: params.userId,
        quizId: params.quizId,
        score: params.score,
        maxScore: params.maxScore,
        answersJson: JSON.stringify(params.answers),
        resultsJson: JSON.stringify(params.results),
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
