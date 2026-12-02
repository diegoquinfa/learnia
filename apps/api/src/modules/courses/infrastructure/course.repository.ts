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
import type { CourseRole } from '@learnia/domain'

export type QuizQuestionInput = {
  prompt: string
  options: string[]
  correctIndex: number
  explanation?: string
}

export function createCourseRepository(binding: D1Binding) {
  const db = createDb(binding)

  return {
    async getCourseRole(
      courseId: string,
      userId: string,
    ): Promise<CourseRole | null> {
      const [row] = await db
        .select({ role: schema.courseMembers.role })
        .from(schema.courseMembers)
        .where(
          and(
            eq(schema.courseMembers.courseId, courseId),
            eq(schema.courseMembers.userId, userId),
          ),
        )
        .limit(1)
      return row?.role ?? null
    },

    async createCourse(params: {
      title: string
      description: string
      userId: string
      now: Date
    }) {
      const course = {
        id: crypto.randomUUID(),
        title: params.title,
        description: params.description,
        createdByUserId: params.userId,
        createdAt: params.now,
        updatedAt: params.now,
      }
      await db.insert(schema.courses).values(course)
      await db.insert(schema.courseMembers).values({
        courseId: course.id,
        userId: params.userId,
        role: 'owner',
        canInvite: true,
        joinedAt: params.now,
      })
      return course
    },

    async listCoursesForUser(userId: string) {
      const rows = await db
        .select({
          course: schema.courses,
          role: schema.courseMembers.role,
          canInvite: schema.courseMembers.canInvite,
        })
        .from(schema.courseMembers)
        .innerJoin(
          schema.courses,
          eq(schema.courseMembers.courseId, schema.courses.id),
        )
        .where(eq(schema.courseMembers.userId, userId))
        .orderBy(desc(schema.courses.updatedAt))

      return rows.map((row) => ({
        ...row.course,
        myRole: row.role,
        canInvite: row.canInvite,
      }))
    },

    async findCourseById(courseId: string) {
      const [course] = await db
        .select()
        .from(schema.courses)
        .where(eq(schema.courses.id, courseId))
        .limit(1)
      return course ?? null
    },

    async getCourseOutline(courseId: string) {
      const course = await this.findCourseById(courseId)
      if (!course) return null

      const courseModules = await db
        .select()
        .from(schema.modules)
        .where(eq(schema.modules.courseId, courseId))
        .orderBy(asc(schema.modules.position))

      const moduleIds = courseModules.map((m) => m.id)
      const moduleLessons =
        moduleIds.length > 0
          ? await db
              .select({
                id: schema.lessons.id,
                moduleId: schema.lessons.moduleId,
                title: schema.lessons.title,
                position: schema.lessons.position,
                createdAt: schema.lessons.createdAt,
                updatedAt: schema.lessons.updatedAt,
              })
              .from(schema.lessons)
              .where(inArray(schema.lessons.moduleId, moduleIds))
              .orderBy(asc(schema.lessons.position))
          : []

      const lessonIds = moduleLessons.map((l) => l.id)
      const lessonQuizzes =
        lessonIds.length > 0
          ? await db
              .select({
                id: schema.quizzes.id,
                lessonId: schema.quizzes.lessonId,
                title: schema.quizzes.title,
              })
              .from(schema.quizzes)
              .where(inArray(schema.quizzes.lessonId, lessonIds))
          : []

      const quizByLesson = new Map(lessonQuizzes.map((q) => [q.lessonId, q]))

      return {
        course,
        modules: courseModules.map((mod) => ({
          ...mod,
          lessons: moduleLessons
            .filter((l) => l.moduleId === mod.id)
            .map((lesson) => ({
              ...lesson,
              quiz: quizByLesson.get(lesson.id) ?? null,
            })),
        })),
      }
    },

    async updateCourse(
      courseId: string,
      patch: { title?: string; description?: string },
      now: Date,
    ) {
      const [updated] = await db
        .update(schema.courses)
        .set({ ...patch, updatedAt: now })
        .where(eq(schema.courses.id, courseId))
        .returning()
      return updated ?? null
    },

    async deleteCourse(courseId: string): Promise<boolean> {
      const deleted = await db
        .delete(schema.courses)
        .where(eq(schema.courses.id, courseId))
        .returning({ id: schema.courses.id })
      return deleted.length > 0
    },

    async createModule(params: {
      courseId: string
      title: string
      position: number
      now: Date
    }) {
      const mod = {
        id: crypto.randomUUID(),
        courseId: params.courseId,
        title: params.title,
        position: params.position,
        createdAt: params.now,
      }
      await db.insert(schema.modules).values(mod)
      return mod
    },

    async updateModule(
      courseId: string,
      moduleId: string,
      patch: { title?: string; position?: number },
    ) {
      const [updated] = await db
        .update(schema.modules)
        .set(patch)
        .where(
          and(
            eq(schema.modules.id, moduleId),
            eq(schema.modules.courseId, courseId),
          ),
        )
        .returning()
      return updated ?? null
    },

    async deleteModule(courseId: string, moduleId: string): Promise<boolean> {
      const deleted = await db
        .delete(schema.modules)
        .where(
          and(
            eq(schema.modules.id, moduleId),
            eq(schema.modules.courseId, courseId),
          ),
        )
        .returning({ id: schema.modules.id })
      return deleted.length > 0
    },

    async moduleBelongsToCourse(
      courseId: string,
      moduleId: string,
    ): Promise<boolean> {
      const [row] = await db
        .select({ id: schema.modules.id })
        .from(schema.modules)
        .where(
          and(
            eq(schema.modules.id, moduleId),
            eq(schema.modules.courseId, courseId),
          ),
        )
        .limit(1)
      return Boolean(row)
    },

    async createLesson(params: {
      moduleId: string
      title: string
      contentMarkdown: string
      position: number
      now: Date
    }) {
      const lesson = {
        id: crypto.randomUUID(),
        moduleId: params.moduleId,
        title: params.title,
        contentMarkdown: params.contentMarkdown,
        position: params.position,
        createdAt: params.now,
        updatedAt: params.now,
      }
      await db.insert(schema.lessons).values(lesson)
      return lesson
    },

    async getLessonDetail(courseId: string, lessonId: string) {
      const [row] = await db
        .select({ lesson: schema.lessons })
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

      if (!row) return null

      const [quiz] = await db
        .select()
        .from(schema.quizzes)
        .where(eq(schema.quizzes.lessonId, lessonId))
        .limit(1)

      const questions = quiz
        ? await db
            .select()
            .from(schema.quizQuestions)
            .where(eq(schema.quizQuestions.quizId, quiz.id))
            .orderBy(asc(schema.quizQuestions.position))
        : []

      return {
        lesson: row.lesson,
        quiz: quiz
          ? {
              ...quiz,
              questions: questions.map((q) => ({
                id: q.id,
                prompt: q.prompt,
                options: JSON.parse(q.optionsJson) as string[],
                correctIndex: q.correctIndex,
                explanation: q.explanation,
                position: q.position,
              })),
            }
          : null,
      }
    },

    async updateLesson(
      courseId: string,
      lessonId: string,
      patch: { title?: string; contentMarkdown?: string; position?: number },
      now: Date,
    ) {
      const existing = await this.getLessonDetail(courseId, lessonId)
      if (!existing) return null

      const [updated] = await db
        .update(schema.lessons)
        .set({ ...patch, updatedAt: now })
        .where(eq(schema.lessons.id, lessonId))
        .returning()
      return updated ?? null
    },

    async deleteLesson(courseId: string, lessonId: string): Promise<boolean> {
      const existing = await this.getLessonDetail(courseId, lessonId)
      if (!existing) return false

      const deleted = await db
        .delete(schema.lessons)
        .where(eq(schema.lessons.id, lessonId))
        .returning({ id: schema.lessons.id })
      return deleted.length > 0
    },

    async upsertLessonQuiz(params: {
      courseId: string
      lessonId: string
      title: string
      questions: QuizQuestionInput[]
      now: Date
    }) {
      const existing = await this.getLessonDetail(
        params.courseId,
        params.lessonId,
      )
      if (!existing) return null

      let quizId = existing.quiz?.id
      if (quizId) {
        await db
          .update(schema.quizzes)
          .set({ title: params.title })
          .where(eq(schema.quizzes.id, quizId))
        await db
          .delete(schema.quizQuestions)
          .where(eq(schema.quizQuestions.quizId, quizId))
      } else {
        quizId = crypto.randomUUID()
        await db.insert(schema.quizzes).values({
          id: quizId,
          lessonId: params.lessonId,
          title: params.title,
          createdAt: params.now,
        })
      }

      const questionRows = params.questions.map((q, index) => ({
        id: crypto.randomUUID(),
        quizId,
        prompt: q.prompt,
        optionsJson: JSON.stringify(q.options),
        correctIndex: q.correctIndex,
        explanation: q.explanation ?? '',
        position: index,
      }))

      if (questionRows.length > 0) {
        await db.insert(schema.quizQuestions).values(questionRows)
      }

      return {
        id: quizId,
        lessonId: params.lessonId,
        title: params.title,
        questions: questionRows.map((q, index) => ({
          id: q.id,
          prompt: q.prompt,
          options: params.questions[index]!.options,
          correctIndex: q.correctIndex,
          explanation: q.explanation,
          position: q.position,
        })),
      }
    },
  }
}
