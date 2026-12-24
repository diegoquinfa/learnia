import { and, asc, createDb, eq, inArray, or, schema, sql, type D1Binding } from '@learnia/db'
import type { QuizDraft } from '@learnia/domain'

const { lessonDrafts, lessons, modules } = schema

const pending = inArray(lessonDrafts.status, ['queued', 'writing'])
const written = sql`${lessonDrafts.contentMarkdown} <> ''`

/** Drafts of a run that is over: one with text is usable, even without its quiz. */
const settled = sql`case when ${written} then 'ready' else 'failed' end`

export function createLessonDraftRepository(binding: D1Binding) {
  const db = createDb(binding)
  const ofRun = (runId: string, lessonId: string) =>
    and(eq(lessonDrafts.lessonId, lessonId), eq(lessonDrafts.runId, runId), pending)
  const ofCourse = (courseId: string) =>
    inArray(
      lessonDrafts.lessonId,
      db
        .select({ id: lessons.id })
        .from(lessons)
        .innerJoin(modules, eq(lessons.moduleId, modules.id))
        .where(eq(modules.courseId, courseId)),
    )

  return {
    async list(courseId: string) {
      return db
        .select({
          lessonId: lessonDrafts.lessonId,
          runId: lessonDrafts.runId,
          status: lessonDrafts.status,
          hasQuiz: sql`${lessonDrafts.quizJson} is not null`.mapWith(Boolean),
          updatedAt: lessonDrafts.updatedAt,
        })
        .from(lessonDrafts)
        .innerJoin(lessons, eq(lessonDrafts.lessonId, lessons.id))
        .innerJoin(modules, eq(lessons.moduleId, modules.id))
        .where(eq(modules.courseId, courseId))
        .orderBy(asc(modules.position), asc(lessons.position))
    },

    async find(courseId: string, lessonId: string) {
      const [row] = await db
        .select()
        .from(lessonDrafts)
        .where(and(eq(lessonDrafts.lessonId, lessonId), ofCourse(courseId)))
        .limit(1)
      return row
        ? { ...row, quiz: row.quizJson ? (JSON.parse(row.quizJson) as QuizDraft) : null }
        : null
    },

    /** Reserves lessons for a run and returns the ones it got: another run may hold the rest. */
    async claim(runId: string, lessonIds: string[], now: Date): Promise<string[]> {
      const fresh = { runId, status: 'queued' as const, contentMarkdown: '', updatedAt: now }
      const rows = await db
        .insert(lessonDrafts)
        .values(lessonIds.map((lessonId) => ({ ...fresh, lessonId })))
        .onConflictDoUpdate({
          target: lessonDrafts.lessonId,
          set: { ...fresh, quizJson: null },
          setWhere: eq(lessonDrafts.status, 'failed'),
        })
        .returning({ lessonId: lessonDrafts.lessonId })
      const claimed = new Set(rows.map((row) => row.lessonId))
      return lessonIds.filter((id) => claimed.has(id))
    },

    /** Changes a draft its run still holds. False once it was stopped, discarded or finished. */
    async advance(
      runId: string,
      lessonId: string,
      patch: { status?: 'writing' | 'ready'; contentMarkdown?: string; quiz?: QuizDraft },
    ): Promise<boolean> {
      const { quiz, ...rest } = patch
      const rows = await db
        .update(lessonDrafts)
        .set({
          ...rest,
          ...(quiz ? { quizJson: JSON.stringify(quiz) } : {}),
          updatedAt: new Date(),
        })
        .where(ofRun(runId, lessonId))
        .returning({ lessonId: lessonDrafts.lessonId })
      return rows.length > 0
    },

    /** Closes what a run left pending, for one lesson or all of them. */
    async settle(runId: string, lessonId?: string): Promise<void> {
      await db
        .update(lessonDrafts)
        .set({ status: settled, updatedAt: new Date() })
        .where(lessonId ? ofRun(runId, lessonId) : and(eq(lessonDrafts.runId, runId), pending))
    },

    /** Keeps the lessons already written and forgets the ones that were not. */
    async stop(courseId: string): Promise<void> {
      const waiting = and(ofCourse(courseId), pending)
      await db.batch([
        db
          .update(lessonDrafts)
          .set({ status: 'ready', updatedAt: new Date() })
          .where(and(waiting, written)),
        db.delete(lessonDrafts).where(waiting),
      ])
    },

    /** Writes the lesson. False when it has another text and may not replace it. */
    async publish(
      lessonId: string,
      contentMarkdown: string,
      replace: boolean,
      now: Date,
    ): Promise<boolean> {
      const current = sql`trim(${lessons.contentMarkdown}, char(9, 10, 13, 32))`
      const free = or(eq(current, ''), eq(lessons.contentMarkdown, contentMarkdown))
      const rows = await db
        .update(lessons)
        .set({ contentMarkdown, updatedAt: now })
        .where(and(eq(lessons.id, lessonId), replace ? undefined : free))
        .returning({ id: lessons.id })
      return rows.length > 0
    },

    /** With a run, only the draft of that run. */
    async discard(courseId: string, lessonId: string, runId?: string): Promise<void> {
      const ofDraft = runId ? eq(lessonDrafts.runId, runId) : undefined
      await db
        .delete(lessonDrafts)
        .where(and(eq(lessonDrafts.lessonId, lessonId), ofCourse(courseId), ofDraft))
    },
  }
}
