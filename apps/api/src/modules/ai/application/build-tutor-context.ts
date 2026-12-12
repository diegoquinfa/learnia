import type { TutorFocus } from '@learnia/domain'
import type { createCourseRepository } from '../../courses/infrastructure/course.repository'
import { buildLessonEvidence, type LessonEvidence } from '../domain/tutor-context.policy'
import { buildFocusedEvidence } from '../domain/tutor-focus.policy'

type CourseReads = Pick<
  ReturnType<typeof createCourseRepository>,
  'getCourseOutline' | 'getLessonDetail'
>

export type TutorContext = {
  lesson: { id: string; title: string }
  evidence: LessonEvidence
  /** The verified focus the evidence is built on, or null for ordinary lesson context. */
  locator: TutorFocus | null
}

/**
 * Cold-start context for a tutor turn on a lesson. Call only after course access and
 * lesson membership are checked. Reads learner-visible lesson text only: never quiz
 * answers, notes or progress. Returns null when the lesson is no longer available.
 * Explicit focus is verified against the stored lesson and throws before inference.
 */
export async function buildTutorContext(
  repo: CourseReads,
  courseId: string,
  lessonId: string,
  focus?: TutorFocus,
): Promise<TutorContext | null> {
  const [outline, detail] = await Promise.all([
    repo.getCourseOutline(courseId),
    repo.getLessonDetail(courseId, lessonId),
  ])
  if (!outline || !detail) return null
  const module = outline.modules.find(({ lessons }) => lessons.some(({ id }) => id === lessonId))
  const input = {
    courseTitle: outline.course.title,
    moduleTitle: module?.title ?? null,
    lessonTitle: detail.lesson.title,
    contentMarkdown: detail.lesson.contentMarkdown,
  }
  const focused = focus ? buildFocusedEvidence(input, focus) : null
  return {
    lesson: { id: detail.lesson.id, title: detail.lesson.title },
    evidence: focused ?? buildLessonEvidence(input),
    locator: focused?.locator ?? null,
  }
}
