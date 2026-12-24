import { m } from '@learnia/i18n/messages'
import { Link } from '@tanstack/react-router'
import { cn } from '#/shared/lib/utils'
import { groupByProgram } from '#/shared/programs'
import { Progress } from '#/shared/ui/feedback'
import { rowsClass } from '#/shared/ui/page'
import type { OverviewCourse } from '../api/courses.queries'
import { courseRings } from '../lib/course-rings'
import { courseState } from '../lib/course-state'
import { CoursePlate } from './course-plate'
import { ProgramGroupHeading } from './program-group-heading'

const sum = (courses: OverviewCourse[], key: 'completedCount' | 'totalLessons') =>
  courses.reduce((total, course) => total + course[key], 0)

/** Courses as numbered program paths, stacked groups; standalone courses close the page. */
export function CoursePaths({ courses }: { courses: OverviewCourse[] }) {
  const { programs, standalone } = groupByProgram(courses)
  const groups = [
    ...programs.map((program) => ({
      id: program.id,
      label: m.programs_program(),
      title: program.courses[0]?.programTitle ?? m.programs_program(),
      courses: program.courses,
      ordered: true,
    })),
    ...(standalone.length
      ? [
          {
            id: 'standalone',
            label: null,
            title: m.programs_standalone(),
            courses: standalone,
            ordered: false,
          },
        ]
      : []),
  ]

  return (
    <div className="flex flex-col gap-12">
      {groups.map((group) => {
        const total = sum(group.courses, 'totalLessons')
        const List = group.ordered ? 'ol' : 'ul'
        return (
          <div key={group.id} className="flex flex-col gap-4">
            <ProgramGroupHeading
              label={group.label}
              title={group.title}
              progress={
                group.ordered && total > 0
                  ? { value: sum(group.courses, 'completedCount'), max: total }
                  : null
              }
            />
            <List className={rowsClass}>
              {group.courses.map((course, index) => {
                const state = courseState(course)
                return (
                  <li key={course.id}>
                    <Link
                      to="/courses/$courseId"
                      params={{ courseId: course.id }}
                      viewTransition
                      className="group grid grid-cols-[5rem_minmax(0,1fr)] gap-x-5 gap-y-2 py-6 sm:grid-cols-[6rem_1.5rem_minmax(0,1fr)_9rem] sm:gap-x-6"
                    >
                      <CoursePlate
                        course={course}
                        rings={courseRings(course.lessonsDone, course.next)}
                        maxRings={12}
                        morph
                        className="row-span-3 aspect-square w-full sm:row-span-1"
                      />
                      {state === 'completed' ? (
                        <span className="label-mono pt-1.5 text-correct">
                          <span aria-hidden>✓</span>
                          <span className="sr-only"> - {m.learning_completed()}</span>
                        </span>
                      ) : (
                        <span aria-hidden className="label-mono pt-1.5 text-faint">
                          {group.ordered ? String(index + 1).padStart(2, '0') : '·'}
                        </span>
                      )}
                      <span className="flex min-w-0 flex-col gap-2">
                        <span
                          className={cn(
                            'type-heading-sm break-words transition-transform group-hover:translate-x-1',
                            state === 'completed' && 'text-soft',
                          )}
                        >
                          {course.title}
                        </span>
                        {course.description ? (
                          <span className="line-clamp-2 text-sm text-muted-foreground">
                            {course.description}
                          </span>
                        ) : null}
                        {course.next && state !== 'notStarted' ? (
                          <span className="text-sm text-soft">
                            {m.learning_next_up({ title: course.next.title })}
                          </span>
                        ) : null}
                      </span>
                      <span className="col-start-2 sm:col-start-4 sm:pt-2">
                        {course.totalLessons > 0 ? (
                          <Progress
                            value={course.completedCount}
                            max={course.totalLessons}
                            label={course.title}
                          />
                        ) : null}
                      </span>
                    </Link>
                  </li>
                )
              })}
            </List>
          </div>
        )
      })}
    </div>
  )
}
