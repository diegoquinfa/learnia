import { m } from '@learnia/i18n/messages'
import type { ReactNode } from 'react'
import { Button } from '#/shared/ui/button'
import { CourseCover } from '#/shared/ui/course-cover'
import { Progress } from '#/shared/ui/feedback'
import type { CourseOutline, CourseProgress } from '../api/courses.queries'
import { roleLabel } from './course-row'
import { StepLink } from './step-link'

/** Sticky course summary beside the syllabus: cover, role, title, progress, next step and actions. */
export function CourseSummary({
  courseId,
  course,
  myRole,
  progress,
  actions,
}: {
  courseId: string
  course: CourseOutline['course']
  myRole: CourseOutline['myRole']
  progress: CourseProgress
  /** Edit, invite and leave, built by the route. */
  actions: ReactNode
}) {
  return (
    <aside className="flex flex-col gap-6 lg:sticky lg:top-24 lg:col-span-4 lg:self-start">
      <CourseCover
        color={course.coverColor}
        title={course.title}
        className="h-24 w-full items-end text-xs"
      />
      <p className="label-mono text-muted-foreground">{roleLabel(myRole)}</p>
      <h1 className="type-heading text-balance">{course.title}</h1>
      {course.description ? (
        <p className="text-base break-words whitespace-pre-line text-soft">{course.description}</p>
      ) : null}
      {progress.totalLessons > 0 ? (
        <Progress
          value={progress.completedCount}
          max={progress.totalLessons}
          label={course.title}
        />
      ) : null}
      {progress.next ? (
        <div className="flex flex-col gap-3 border-y border-line py-5">
          <span className="label-mono text-muted-foreground">{m.learning_up_next()}</span>
          <span className="text-base break-words">{progress.next.title}</span>
          <Button asChild className="max-w-full self-start">
            <StepLink courseId={courseId} step={progress.next}>
              <span className="truncate">
                {progress.next.kind === 'quiz' ? m.learning_start_quiz() : m.learning_continue()}
              </span>
              <span aria-hidden>→</span>
            </StepLink>
          </Button>
        </div>
      ) : null}
      <div className="flex flex-wrap gap-3">{actions}</div>
    </aside>
  )
}
