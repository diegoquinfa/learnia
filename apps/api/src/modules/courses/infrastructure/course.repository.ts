import {
  and,
  asc,
  createDb,
  desc,
  eq,
  getTableColumns,
  schema,
  sql,
  type D1Binding,
} from '@learnia/db'
import type { CourseCoverColor, CourseRole } from '@learnia/domain'
import { assertValidCourseOrder } from '../domain/course.policy'

export type QuizQuestionInput = {
  prompt: string
  options: string[]
  correctIndex: number
  explanation?: string
}

// Rows reach API responses as they are, and `sourceKey` is only for exports.
const { sourceKey: _course, ...courseColumns } = getTableColumns(schema.courses)
const { sourceKey: _module, ...moduleColumns } = getTableColumns(schema.modules)
const { sourceKey: _lesson, ...lessonColumns } = getTableColumns(schema.lessons)

export function createCourseRepository(binding: D1Binding) {
  const db = createDb(binding)

  return {
    async getCourseMembership(
      courseId: string,
      userId: string,
    ): Promise<{
      role: CourseRole
      canInvite: boolean
      viaProgram: boolean
    } | null> {
      const [row] = await db
        .select({
          role: schema.courseAccess.role,
          canInvite: schema.courseAccess.canInvite,
          viaProgram: schema.courseAccess.viaProgram,
        })
        .from(schema.courseAccess)
        .where(
          and(eq(schema.courseAccess.courseId, courseId), eq(schema.courseAccess.userId, userId)),
        )
        .limit(1)
      return row ?? null
    },

    async getCourseRole(courseId: string, userId: string): Promise<CourseRole | null> {
      const membership = await this.getCourseMembership(courseId, userId)
      return membership?.role ?? null
    },

    async listCourseMembers(courseId: string) {
      return db
        .select({
          userId: schema.courseAccess.userId,
          name: schema.user.name,
          email: schema.user.email,
          role: schema.courseAccess.role,
          canInvite: schema.courseAccess.canInvite,
          viaProgram: schema.courseAccess.viaProgram,
          joinedAt: schema.courseAccess.joinedAt,
        })
        .from(schema.courseAccess)
        .innerJoin(schema.user, eq(schema.courseAccess.userId, schema.user.id))
        .where(eq(schema.courseAccess.courseId, courseId))
        .orderBy(asc(schema.courseAccess.joinedAt))
    },

    /** Direct members only: program access is managed from the program. */
    async findCourseMember(courseId: string, userId: string) {
      const [row] = await db
        .select({
          userId: schema.courseMembers.userId,
          name: schema.user.name,
          email: schema.user.email,
          role: schema.courseMembers.role,
          canInvite: schema.courseMembers.canInvite,
          joinedAt: schema.courseMembers.joinedAt,
        })
        .from(schema.courseMembers)
        .innerJoin(schema.user, eq(schema.courseMembers.userId, schema.user.id))
        .where(
          and(eq(schema.courseMembers.courseId, courseId), eq(schema.courseMembers.userId, userId)),
        )
        .limit(1)
      return row ?? null
    },

    async updateCourseMember(
      courseId: string,
      userId: string,
      patch: { role?: 'editor' | 'student'; canInvite?: boolean },
    ) {
      if (patch.role !== undefined || patch.canInvite !== undefined) {
        await db
          .update(schema.courseMembers)
          .set(patch)
          .where(
            and(
              eq(schema.courseMembers.courseId, courseId),
              eq(schema.courseMembers.userId, userId),
            ),
          )
      }
      return this.findCourseMember(courseId, userId)
    },

    async removeCourseMember(courseId: string, userId: string): Promise<boolean> {
      const deleted = await db
        .delete(schema.courseMembers)
        .where(
          and(eq(schema.courseMembers.courseId, courseId), eq(schema.courseMembers.userId, userId)),
        )
        .returning({ userId: schema.courseMembers.userId })
      return deleted.length > 0
    },

    async createCourse(params: {
      title: string
      description: string
      coverColor?: CourseCoverColor
      userId: string
      now: Date
    }) {
      const course = {
        id: crypto.randomUUID(),
        title: params.title,
        description: params.description,
        coverColor: params.coverColor ?? ('ink' as const),
        programId: null,
        position: 0,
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
          course: courseColumns,
          role: schema.courseAccess.role,
          canInvite: schema.courseAccess.canInvite,
          viaProgram: schema.courseAccess.viaProgram,
        })
        .from(schema.courseAccess)
        .innerJoin(schema.courses, eq(schema.courseAccess.courseId, schema.courses.id))
        .where(eq(schema.courseAccess.userId, userId))
        .orderBy(desc(schema.courses.updatedAt))

      return rows.map((row) => ({
        ...row.course,
        myRole: row.role,
        canInvite: row.canInvite,
        viaProgram: row.viaProgram,
      }))
    },

    async listAllCoursesForAdmin(userId: string) {
      const rows = await db
        .select({
          course: courseColumns,
          role: schema.courseAccess.role,
          viaProgram: schema.courseAccess.viaProgram,
        })
        .from(schema.courses)
        .leftJoin(
          schema.courseAccess,
          and(
            eq(schema.courseAccess.courseId, schema.courses.id),
            eq(schema.courseAccess.userId, userId),
          ),
        )
        .orderBy(desc(schema.courses.updatedAt))

      return rows.map((row) => ({
        ...row.course,
        myRole: row.role ?? null,
        canInvite: true,
        viaProgram: row.viaProgram ?? false,
      }))
    },

    async findCourseById(courseId: string) {
      const [course] = await db
        .select(courseColumns)
        .from(schema.courses)
        .where(eq(schema.courses.id, courseId))
        .limit(1)
      return course ?? null
    },

    async getBrief(courseId: string): Promise<string> {
      const [row] = await db
        .select({ brief: schema.courseBriefs.brief })
        .from(schema.courseBriefs)
        .where(eq(schema.courseBriefs.courseId, courseId))
        .limit(1)
      return row?.brief ?? ''
    },

    async setBrief(courseId: string, brief: string, now: Date): Promise<void> {
      await db
        .insert(schema.courseBriefs)
        .values({ courseId, brief, updatedAt: now })
        .onConflictDoUpdate({
          target: schema.courseBriefs.courseId,
          set: { brief, updatedAt: now },
        })
    },

    async getCourseOutline(courseId: string) {
      const course = await this.findCourseById(courseId)
      if (!course) return null

      const [courseModules, moduleLessons, lessonQuizzes] = await Promise.all([
        db
          .select(moduleColumns)
          .from(schema.modules)
          .where(eq(schema.modules.courseId, courseId))
          .orderBy(asc(schema.modules.position)),
        db
          .select({
            id: schema.lessons.id,
            moduleId: schema.lessons.moduleId,
            title: schema.lessons.title,
            objective: schema.lessons.objective,
            // SQLite trims only spaces unless told otherwise.
            hasContent:
              sql`trim(${schema.lessons.contentMarkdown}, char(9, 10, 13, 32)) <> ''`.mapWith(
                Boolean,
              ),
            position: schema.lessons.position,
            createdAt: schema.lessons.createdAt,
            updatedAt: schema.lessons.updatedAt,
          })
          .from(schema.lessons)
          .innerJoin(schema.modules, eq(schema.lessons.moduleId, schema.modules.id))
          .where(eq(schema.modules.courseId, courseId))
          .orderBy(asc(schema.lessons.position)),
        db
          .select({
            id: schema.quizzes.id,
            lessonId: schema.quizzes.lessonId,
            title: schema.quizzes.title,
            questionCount: db.$count(
              schema.quizQuestions,
              eq(schema.quizQuestions.quizId, schema.quizzes.id),
            ),
          })
          .from(schema.quizzes)
          .innerJoin(schema.lessons, eq(schema.quizzes.lessonId, schema.lessons.id))
          .innerJoin(schema.modules, eq(schema.lessons.moduleId, schema.modules.id))
          .where(eq(schema.modules.courseId, courseId)),
      ])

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
      patch: {
        title?: string
        description?: string
        coverColor?: CourseCoverColor
      },
      now: Date,
    ) {
      const [updated] = await db
        .update(schema.courses)
        .set({ ...patch, updatedAt: now })
        .where(eq(schema.courses.id, courseId))
        .returning(courseColumns)
      return updated ?? null
    },

    async deleteCourse(courseId: string): Promise<boolean> {
      const deleted = await db
        .delete(schema.courses)
        .where(eq(schema.courses.id, courseId))
        .returning({ id: schema.courses.id })
      return deleted.length > 0
    },

    async createModule(params: { courseId: string; title: string; position: number; now: Date }) {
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
        .where(and(eq(schema.modules.id, moduleId), eq(schema.modules.courseId, courseId)))
        .returning(moduleColumns)
      return updated ?? null
    },

    async deleteModule(courseId: string, moduleId: string): Promise<boolean> {
      const deleted = await db
        .delete(schema.modules)
        .where(and(eq(schema.modules.id, moduleId), eq(schema.modules.courseId, courseId)))
        .returning({ id: schema.modules.id })
      return deleted.length > 0
    },

    async moduleBelongsToCourse(courseId: string, moduleId: string): Promise<boolean> {
      const [row] = await db
        .select({ id: schema.modules.id })
        .from(schema.modules)
        .where(and(eq(schema.modules.id, moduleId), eq(schema.modules.courseId, courseId)))
        .limit(1)
      return Boolean(row)
    },

    async createLesson(params: {
      moduleId: string
      title: string
      objective?: string
      contentMarkdown: string
      position: number
      now: Date
    }) {
      const lesson = {
        id: crypto.randomUUID(),
        moduleId: params.moduleId,
        title: params.title,
        objective: params.objective ?? '',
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
        .select({ lesson: lessonColumns })
        .from(schema.lessons)
        .innerJoin(schema.modules, eq(schema.lessons.moduleId, schema.modules.id))
        .where(and(eq(schema.lessons.id, lessonId), eq(schema.modules.courseId, courseId)))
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
      patch: {
        title?: string
        objective?: string
        contentMarkdown?: string
        position?: number
      },
      now: Date,
    ) {
      const existing = await this.getLessonDetail(courseId, lessonId)
      if (!existing) return null

      const [updated] = await db
        .update(schema.lessons)
        .set({ ...patch, updatedAt: now })
        .where(eq(schema.lessons.id, lessonId))
        .returning(lessonColumns)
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
      /** For a quiz that does not exist yet: adding the same one twice fails. */
      id?: string
      title: string
      questions: QuizQuestionInput[]
      now: Date
    }) {
      const existing = await this.getLessonDetail(params.courseId, params.lessonId)
      if (!existing) return null

      const existingQuizId = existing.quiz?.id
      const quizId = existingQuizId ?? params.id ?? crypto.randomUUID()

      const questionRows = params.questions.map((q, index) => ({
        id: crypto.randomUUID(),
        quizId,
        prompt: q.prompt,
        optionsJson: JSON.stringify(q.options),
        correctIndex: q.correctIndex,
        explanation: q.explanation ?? '',
        position: index,
      }))

      // 7 columns per question row; chunks of 12 stay under D1's 100-param limit (84 params).
      const QUIZ_QUESTION_CHUNK_SIZE = 12
      const questionChunks = []
      for (let i = 0; i < questionRows.length; i += QUIZ_QUESTION_CHUNK_SIZE) {
        questionChunks.push(questionRows.slice(i, i + QUIZ_QUESTION_CHUNK_SIZE))
      }

      const statements = existingQuizId
        ? [
            db
              .update(schema.quizzes)
              .set({ title: params.title })
              .where(eq(schema.quizzes.id, quizId)),
            db.delete(schema.quizQuestions).where(eq(schema.quizQuestions.quizId, quizId)),
            ...questionChunks.map((chunk) => db.insert(schema.quizQuestions).values(chunk)),
          ]
        : [
            db.insert(schema.quizzes).values({
              id: quizId,
              lessonId: params.lessonId,
              title: params.title,
              createdAt: params.now,
            }),
            ...questionChunks.map((chunk) => db.insert(schema.quizQuestions).values(chunk)),
          ]

      const [firstStatement, ...restStatements] = statements
      if (firstStatement) {
        await db.batch([firstStatement, ...restStatements])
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

    async deleteLessonQuiz(courseId: string, lessonId: string): Promise<boolean> {
      const existing = await this.getLessonDetail(courseId, lessonId)
      if (!existing?.quiz) return false

      const deleted = await db
        .delete(schema.quizzes)
        .where(eq(schema.quizzes.id, existing.quiz.id))
        .returning({ id: schema.quizzes.id })
      return deleted.length > 0
    },

    async reorderCourseOutline(
      courseId: string,
      requestedModules: Array<{ id: string; lessonIds: string[] }>,
      now: Date,
    ): Promise<boolean> {
      const course = await this.findCourseById(courseId)
      if (!course) return false

      const [currentModules, currentLessons] = await Promise.all([
        db
          .select({ id: schema.modules.id })
          .from(schema.modules)
          .where(eq(schema.modules.courseId, courseId)),
        db
          .select({ id: schema.lessons.id })
          .from(schema.lessons)
          .innerJoin(schema.modules, eq(schema.lessons.moduleId, schema.modules.id))
          .where(eq(schema.modules.courseId, courseId)),
      ])

      assertValidCourseOrder({
        currentModuleIds: currentModules.map((m) => m.id),
        currentLessonIds: currentLessons.map((l) => l.id),
        requestedModules,
      })

      const statements = requestedModules.flatMap((mod, modIndex) => [
        db
          .update(schema.modules)
          .set({ position: modIndex })
          .where(and(eq(schema.modules.id, mod.id), eq(schema.modules.courseId, courseId))),
        ...mod.lessonIds.map((lessonId, lessonIndex) =>
          db
            .update(schema.lessons)
            .set({
              moduleId: mod.id,
              position: lessonIndex,
              updatedAt: now,
            })
            .where(eq(schema.lessons.id, lessonId)),
        ),
      ])

      const [first, ...rest] = statements
      if (first) {
        await db.batch([first, ...rest])
      }

      return true
    },
  }
}

export type CourseRepository = ReturnType<typeof createCourseRepository>
