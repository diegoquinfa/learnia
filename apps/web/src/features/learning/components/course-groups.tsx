import { m } from '@learnia/i18n/messages'
import { groupByProgram } from '#/shared/programs'
import { Progress } from '#/shared/ui/feedback'
import { rowsClass } from '#/shared/ui/page'
import type { OverviewCourse } from '../api/courses.queries'
import { CourseRow } from './course-row'

const sum = (courses: OverviewCourse[], key: 'completedCount' | 'totalLessons') =>
  courses.reduce((total, course) => total + course[key], 0)

/** Courses under their program with its total progress, then the standalone ones. */
export function CourseGroups({
  courses,
  detail,
  heading: Heading,
}: {
  courses: OverviewCourse[]
  detail?: 'next' | 'description'
  heading: 'h2' | 'h3'
}) {
  const { programs, standalone } = groupByProgram(courses)
  const rows = (items: OverviewCourse[]) => (
    <ul className={rowsClass}>
      {items.map((course) => (
        <CourseRow key={course.id} course={course} detail={detail} />
      ))}
    </ul>
  )
  if (programs.length === 0) return rows(standalone)
  return (
    <div className="flex flex-col gap-12">
      {programs.map((program) => {
        const title = program.courses[0]?.programTitle ?? m.programs_program()
        const total = sum(program.courses, 'totalLessons')
        return (
          <div key={program.id} className="flex flex-col gap-4">
            <div className="grid gap-x-12 gap-y-4 sm:grid-cols-[minmax(0,1fr)_12rem] sm:items-center">
              <Heading className="type-heading-sm min-w-0 break-words">{title}</Heading>
              {total > 0 ? (
                <Progress
                  value={sum(program.courses, 'completedCount')}
                  max={total}
                  label={title}
                />
              ) : null}
            </div>
            {rows(program.courses)}
          </div>
        )
      })}
      {standalone.length > 0 ? (
        <div className="flex flex-col gap-4">
          <Heading className="type-heading-sm">{m.programs_standalone()}</Heading>
          {rows(standalone)}
        </div>
      ) : null}
    </div>
  )
}
