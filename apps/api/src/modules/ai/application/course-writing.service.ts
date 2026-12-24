import { DomainError, ERROR_CODES } from '@learnia/domain'
import type { ApiBindings } from '../../../shared/types'
import { createCourseRepository } from '../../courses/infrastructure/course.repository'
import { createLessonDraftRepository } from '../infrastructure/lesson-draft.repository'
import { resolveAiProviderConfig } from './resolve-ai-provider'

/** One Workflow instance per group: the Free plan allows 50 external requests in each. */
const LESSONS_PER_RUN = 8
/** A new run may not be visible yet, and one that just finished may not have saved everything. */
const GRACE_MS = 60_000

export function createCourseWritingService(env: ApiBindings) {
  if (!env.DB) throw new DomainError(ERROR_CODES.INTERNAL_ERROR, 500)
  const writer = env.COURSE_WRITER
  const drafts = createLessonDraftRepository(env.DB)
  const courses = createCourseRepository(env.DB)

  /** Whether a run will never finish. When its state cannot be read, it is taken as alive. */
  async function isDead(runId: string): Promise<boolean> {
    if (!writer) return true
    try {
      const instance = await (await writer.get(runId)).status()
      return ['errored', 'terminated', 'complete'].includes(instance.status)
    } catch (error) {
      return String(error).includes('not_found')
    }
  }

  async function status(courseId: string) {
    let rows = await drafts.list(courseId)
    const stale = rows.filter(
      (row) =>
        (row.status === 'queued' || row.status === 'writing') &&
        row.updatedAt.getTime() < Date.now() - GRACE_MS,
    )
    const runIds = [...new Set(stale.map((row) => row.runId))]
    const dead = await Promise.all(runIds.map(isDead))
    if (dead.includes(true)) {
      await Promise.all(runIds.filter((_, i) => dead[i]).map((runId) => drafts.settle(runId)))
      rows = await drafts.list(courseId)
    }
    return {
      available: Boolean(writer),
      lessons: rows.map((row) => ({
        lessonId: row.lessonId,
        status: row.status,
        hasQuiz: row.hasQuiz,
      })),
    }
  }

  return {
    status,

    /** Writes every lesson that is empty and has no draft, or whose draft failed. */
    async start(courseId: string, userId: string) {
      if (!writer) throw new DomainError(ERROR_CODES.AI_WRITER_UNAVAILABLE, 503)
      if (!(await resolveAiProviderConfig(env, userId))) {
        throw new DomainError(ERROR_CODES.AI_NOT_CONFIGURED, 400)
      }
      const [outline, current] = await Promise.all([
        courses.getCourseOutline(courseId),
        status(courseId),
      ])
      if (!outline) throw new DomainError(ERROR_CODES.COURSE_NOT_FOUND, 404)
      const taken = new Set(
        current.lessons.filter((row) => row.status !== 'failed').map((row) => row.lessonId),
      )
      const lessonIds = outline.modules
        .flatMap((mod) => mod.lessons)
        .filter((lesson) => !lesson.hasContent && !taken.has(lesson.id))
        .map((lesson) => lesson.id)

      // Every lesson is reserved before anything starts, so stopping meanwhile stops them all.
      const runs: Array<{ runId: string; claimed: string[] }> = []
      for (let i = 0; i < lessonIds.length; i += LESSONS_PER_RUN) {
        const runId = crypto.randomUUID()
        const group = lessonIds.slice(i, i + LESSONS_PER_RUN)
        const claimed = await drafts.claim(runId, group, new Date())
        if (claimed.length > 0) runs.push({ runId, claimed })
      }
      for (const { runId, claimed } of runs) {
        try {
          await writer.create({ id: runId, params: { userId, courseId, lessonIds: claimed } })
        } catch (error) {
          console.error(error)
          await drafts.settle(runId)
        }
      }
      return status(courseId)
    },

    async stop(courseId: string) {
      const rows = await drafts.list(courseId)
      const runIds = new Set(
        rows
          .filter((row) => row.status === 'queued' || row.status === 'writing')
          .map((row) => row.runId),
      )
      await drafts.stop(courseId)
      // The drafts no longer accept writes from these runs; ending them only saves AI requests.
      await Promise.allSettled(
        [...runIds].map(async (runId) => (await writer?.get(runId))?.terminate()),
      )
      return status(courseId)
    },

    find: drafts.find,
    discard: (courseId: string, lessonId: string) => drafts.discard(courseId, lessonId),

    /** Turns a draft into the lesson learners read. A quiz that already exists stays. */
    async accept(
      courseId: string,
      lessonId: string,
      {
        runId,
        replace,
        contentMarkdown,
      }: { runId?: string; replace: boolean; contentMarkdown?: string },
    ) {
      const [draft, detail] = await Promise.all([
        drafts.find(courseId, lessonId),
        courses.getLessonDetail(courseId, lessonId),
      ])
      const isOther = runId !== undefined && draft?.runId !== runId
      if (!draft || !detail || draft.status !== 'ready' || isOther) {
        throw new DomainError(ERROR_CODES.LESSON_DRAFT_NOT_FOUND, 404)
      }
      const text = contentMarkdown ?? draft.contentMarkdown
      const now = new Date()
      if (!(await drafts.publish(lessonId, text, replace, now))) {
        throw new DomainError(ERROR_CODES.LESSON_HAS_CONTENT, 409)
      }
      // The draft is removed last, so a failure in between can be retried.
      if (draft.quiz && !detail.quiz) {
        const id = `${draft.runId}:${lessonId}`
        await courses.upsertLessonQuiz({ courseId, lessonId, id, ...draft.quiz, now })
      }
      await drafts.discard(courseId, lessonId, draft.runId)
    },
  }
}
