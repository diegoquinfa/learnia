import { m } from '@learnia/i18n/messages'
import { useNavigate } from '@tanstack/react-router'
import { Button } from '#/shared/ui/button'
import { Progress } from '#/shared/ui/feedback'
import type { CourseOutline, CourseProgress } from '../api/courses.queries'
import type { Ring } from '../lib/course-rings'
import { CoursePlate } from './course-plate'
import { roleLabel } from './course-row'
import { StepLink } from './step-link'

export type MapLesson = { id: string; number: string; title: string }

/** The course as a poster: its relief is a map where every ring opens a lesson. */
export function CourseSummary({
  courseId,
  course,
  myRole,
  progress,
  rings,
  lessons,
  pointed,
  onPoint,
}: {
  courseId: string
  course: CourseOutline['course']
  myRole: CourseOutline['myRole']
  progress: CourseProgress
  rings: Ring[]
  /** In course order, like the rings. */
  lessons: MapLesson[]
  /** Lesson under the pointer or focus, here or in the syllabus. */
  pointed: string | null
  onPoint: (lessonId: string | null) => void
}) {
  const navigate = useNavigate()
  const { next } = progress
  const index = lessons.findIndex(({ id }) => id === pointed)
  const lesson = lessons[index]
  return (
    <header className="relative flex flex-col gap-5 p-5 pt-28 max-md:-mx-5 max-md:-mt-8 md:p-8 md:pt-28 lg:sticky lg:top-24 lg:col-span-5 lg:h-[calc(100dvh-8rem)] lg:max-h-192 lg:min-h-144 lg:self-start lg:pt-8">
      <CoursePlate
        course={course}
        rings={rings}
        lit={lesson ? index : null}
        onPoint={(ring) => onPoint(ring === null ? null : (lessons[ring]?.id ?? null))}
        onPick={(ring) => {
          const picked = lessons[ring]
          if (!picked) return
          void navigate({
            to: '/courses/$courseId/lessons/$lessonId',
            params: { courseId, lessonId: picked.id },
          })
        }}
        morph
        className="absolute inset-0"
        artClassName="-top-28 -right-20 w-64 md:w-80 lg:inset-x-0 lg:top-[45%] lg:mx-auto lg:h-[46%] lg:w-[92%] lg:-translate-y-1/2"
      />
      {/* Text lets the pointer through to the rings behind it. */}
      <div className="pointer-events-none relative flex flex-col gap-2">
        <p className="label-mono text-soft">{roleLabel(myRole)}</p>
        <h1 className="type-heading break-words text-balance">{course.title}</h1>
      </div>
      <div className="pointer-events-none relative mt-auto flex flex-col gap-5">
        {lessons.length > 0 ? (
          // The syllabus says the same to screen readers.
          <p aria-hidden className="flex min-h-10 items-end gap-3 text-sm text-soft max-lg:hidden">
            {lesson ? (
              <>
                <span className="label-mono leading-5 text-signal">{lesson.number}</span>
                <span className="line-clamp-2 text-ink">{lesson.title}</span>
              </>
            ) : (
              m.learning_map_hint()
            )}
          </p>
        ) : null}
        {next ? (
          <p className="flex flex-col gap-1 lg:border-t lg:border-ink/20 lg:pt-5">
            <span className="label-mono text-soft">{m.learning_up_next()}</span>
            <span className="type-heading-sm break-words">{next.title}</span>
          </p>
        ) : null}
        {progress.totalLessons > 0 ? (
          <div className="flex items-center gap-6">
            {next ? (
              <Button asChild className="pointer-events-auto">
                <StepLink courseId={courseId} step={next}>
                  {next.kind === 'quiz' ? m.learning_start_quiz() : m.learning_continue()}{' '}
                  <span aria-hidden>→</span>
                </StepLink>
              </Button>
            ) : (
              <span className="text-sm text-correct">
                <span aria-hidden>✓ </span>
                {m.learning_course_done_short()}
              </span>
            )}
            <Progress
              value={progress.completedCount}
              max={progress.totalLessons}
              label={course.title}
              className="min-w-0 flex-1"
            />
          </div>
        ) : null}
      </div>
    </header>
  )
}
