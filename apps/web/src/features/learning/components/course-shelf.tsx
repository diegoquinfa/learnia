import { m } from '@learnia/i18n/messages'
import { Link } from '@tanstack/react-router'
import { PencilIcon } from 'lucide-react'
import type { Me } from '#/shared/auth/session'
import { cn } from '#/shared/lib/utils'
import { Progress } from '#/shared/ui/feedback'
import type { OverviewCourse } from '../api/courses.queries'
import { canEdit } from '../lib/course-access'
import { courseRings } from '../lib/course-rings'
import { courseState, currentCourse } from '../lib/course-state'
import { CoursePlate } from './course-plate'

/**
 * The current course as a cover with the others in bands beside it. A few bands stretch to the
 * height of the cover; many stay compact and the cover follows the scroll.
 */
export function CourseShelf({
  me,
  courses,
  numbered,
}: {
  me: Me
  courses: OverviewCourse[]
  numbered: boolean
}) {
  const current = currentCourse(courses)
  const others = courses.filter((course) => course !== current)
  const markOf = (course: OverviewCourse) =>
    courseState(course) === 'completed' ? (
      <span className="text-correct">
        <span aria-hidden>✓</span>
        <span className="sr-only">{m.learning_completed()}</span>
      </span>
    ) : numbered ? (
      String(courses.indexOf(course) + 1).padStart(2, '0')
    ) : null

  return (
    <div className={cn('grid gap-1', current && others.length > 0 && 'md:grid-cols-12')}>
      {current ? (
        <Cover
          course={current}
          mark={markOf(current)}
          editable={canEdit(me, current.myRole)}
          className={others.length > 0 ? 'md:sticky md:top-20 md:col-span-7 md:h-112' : 'md:h-72'}
        />
      ) : null}
      {others.length > 0 ? (
        <ul
          className={cn('grid gap-1', current ? 'md:col-span-5 md:auto-rows-fr' : 'md:grid-cols-2')}
        >
          {others.map((course) => (
            <li key={course.id} className="relative">
              <Band course={course} mark={markOf(course)} editable={canEdit(me, course.myRole)} />
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

function Cover({
  course,
  mark,
  editable,
  className,
}: {
  course: OverviewCourse
  mark: React.ReactNode
  editable: boolean
  className?: string
}) {
  return (
    <div className={cn('relative', className)}>
      <Link
        to="/courses/$courseId"
        params={{ courseId: course.id }}
        viewTransition
        className="group @container relative block h-full overflow-hidden"
      >
        <CoursePlate
          course={course}
          rings={courseRings(course.lessonsDone, course.next)}
          morph
          className="absolute inset-0"
          artClassName="-top-12 -right-12 w-40 md:-top-10 md:-right-14 md:w-72 @4xl:top-1/2 @4xl:right-12 @4xl:w-96 @4xl:-translate-y-1/2"
        />
        <span className="relative flex h-full max-w-md flex-col gap-2 p-5 md:gap-3 md:p-8">
          <span className="label-mono min-h-4 text-soft">{mark}</span>
          <span className="mt-auto type-heading break-words max-md:pt-14">{course.title}</span>
          {course.description ? (
            <span className="line-clamp-2 text-sm text-soft max-md:hidden">
              {course.description}
            </span>
          ) : null}
          {course.next ? (
            <span className="truncate text-sm">
              {m.learning_next_up({ title: course.next.title })}
            </span>
          ) : null}
          <Progress
            value={course.completedCount}
            max={course.totalLessons}
            label={course.title}
            className={cn('mt-2', editable && 'mr-10')}
          />
        </span>
      </Link>
      {editable ? (
        <EditLink course={course} className="right-1 bottom-1 size-12 md:right-4 md:bottom-4" />
      ) : null}
    </div>
  )
}

function Band({
  course,
  mark,
  editable,
}: {
  course: OverviewCourse
  mark: React.ReactNode
  editable: boolean
}) {
  return (
    <>
      <Link
        to="/courses/$courseId"
        params={{ courseId: course.id }}
        viewTransition
        className={cn(
          'group relative flex size-full min-h-14 items-center overflow-hidden py-2 pl-5 md:min-h-18',
          editable ? 'pr-28 md:pr-44' : 'pr-24 md:pr-32',
        )}
      >
        <CoursePlate
          course={course}
          rings={courseRings(course.lessonsDone, course.next)}
          maxRings={12}
          morph
          className="absolute inset-0"
          artClassName={cn(
            'top-1/2 -translate-y-1/2',
            editable ? 'right-11 w-20 md:w-32' : '-right-5 w-28 md:w-36',
          )}
        />
        <span className="label-mono relative w-9 shrink-0 text-soft empty:hidden">{mark}</span>
        <span className="relative flex min-w-0 flex-col gap-1">
          <span className="line-clamp-2 text-sm break-words transition-transform group-hover:translate-x-1 md:text-base">
            {course.title}
          </span>
          <span className="label-mono text-soft tabular-nums">
            {course.totalLessons > 0
              ? `${course.completedCount} / ${course.totalLessons}`
              : m.learning_no_lessons_short()}
          </span>
        </span>
      </Link>
      {editable ? <EditLink course={course} className="inset-y-0 right-0 w-11" /> : null}
    </>
  )
}

/** Beside the course link, never inside it. */
function EditLink({ course, className }: { course: OverviewCourse; className: string }) {
  return (
    <Link
      to="/studio/courses/$courseId"
      params={{ courseId: course.id }}
      className={cn(
        'absolute flex items-center justify-center text-soft transition-colors hover:text-signal focus-visible:-outline-offset-1',
        className,
      )}
    >
      <PencilIcon aria-hidden className="size-4" />
      <span className="sr-only">{m.learning_edit_named({ title: course.title })}</span>
    </Link>
  )
}
