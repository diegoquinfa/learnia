import type { CourseModule } from '#/features/learning/api/courses.queries'
import type { DraftStatus, Writing } from '../api/writing.queries'

export const isPending = (status: DraftStatus) => status === 'queued' || status === 'writing'

/** What the AI can still write, is writing and has written in a course. */
export function writingState(modules: readonly CourseModule[], writing: Writing) {
  const status = new Map<string, DraftStatus>(
    writing.lessons.map((lesson) => [lesson.lessonId, lesson.status]),
  )
  const lessons = modules.flatMap((mod) => mod.lessons)
  const withStatus = (test: (value: DraftStatus) => boolean) =>
    lessons.filter(({ id }) => {
      const value = status.get(id)
      return value !== undefined && test(value)
    })
  const ready = withStatus((value) => value === 'ready')
  return {
    status,
    /** Empty lessons without a draft. A failed one can be tried again. */
    toWrite: lessons.filter(
      ({ id, hasContent }) => !hasContent && (status.get(id) ?? 'failed') === 'failed',
    ),
    pending: withStatus(isPending),
    ready,
    failed: withStatus((value) => value === 'failed'),
    /** Publishing never replaces a text: those drafts are reviewed one by one. */
    publishable: ready.filter(({ hasContent }) => !hasContent),
  }
}
