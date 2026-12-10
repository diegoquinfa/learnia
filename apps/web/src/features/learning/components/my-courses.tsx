import { m } from '@learnia/i18n/messages'
import { Link } from '@tanstack/react-router'
import { cn } from '#/shared/lib/utils'
import { groupByProgram } from '#/shared/programs'
import { Button } from '#/shared/ui/button'
import { Progress } from '#/shared/ui/feedback'
import { rowsClass } from '#/shared/ui/page'
import type { OverviewCourse } from '../api/courses.queries'

const sum = (courses: OverviewCourse[], key: 'completedCount' | 'totalLessons') =>
  courses.reduce((total, course) => total + course[key], 0)

/** Courses grouped by program on My Learning; standalone courses close the list. */
export function MyCourses({ courses }: { courses: OverviewCourse[] }) {
  const { programs, standalone } = groupByProgram(courses)
  const groups = [
    ...programs.map((program) => ({
      id: program.id,
      label: m.programs_program(),
      title: program.courses[0]?.programTitle ?? m.programs_program(),
      courses: program.courses,
    })),
    ...(standalone.length
      ? [
          {
            id: 'standalone',
            label: null,
            title: m.programs_standalone(),
            courses: standalone,
          },
        ]
      : []),
  ]

  return (
    <section className="flex flex-col gap-10 py-8 md:py-12">
      <div className="flex items-end justify-between gap-6">
        <h2 className="type-heading">{m.learning_my_courses()}</h2>
        <Button asChild variant="link" size="inline">
          <Link to="/courses">
            {m.learning_view_all()} <span aria-hidden>→</span>
          </Link>
        </Button>
      </div>
      {groups.map((group) => {
        const total = sum(group.courses, 'totalLessons')
        return (
          <div key={group.id} className="grid gap-4 lg:grid-cols-12 lg:gap-x-12">
            <div className="flex flex-col gap-2 lg:col-span-3">
              {group.label ? (
                <span className="label-mono text-muted-foreground">{group.label}</span>
              ) : null}
              <h3 className="type-heading-sm break-words">{group.title}</h3>
              {total > 0 && group.courses.length > 1 ? (
                <Progress
                  value={sum(group.courses, 'completedCount')}
                  max={total}
                  label={group.title}
                />
              ) : null}
            </div>
            <ul className={cn(rowsClass, 'lg:col-span-9')}>
              {group.courses.map((course) => (
                <li key={course.id}>
                  <Link
                    to="/courses/$courseId"
                    params={{ courseId: course.id }}
                    className="group grid items-center gap-x-6 gap-y-2 py-4 sm:grid-cols-[minmax(0,1fr)_10rem]"
                  >
                    <span className="flex min-w-0 flex-col gap-1">
                      <span className="text-base transition-transform group-hover:translate-x-1">
                        {course.title}
                      </span>
                      <span className="truncate text-sm text-muted-foreground">
                        {course.next
                          ? m.learning_next_up({ title: course.next.title })
                          : course.totalLessons === 0
                            ? m.learning_no_lessons_short()
                            : m.learning_course_done_short()}
                      </span>
                    </span>
                    {course.totalLessons > 0 ? (
                      <Progress
                        value={course.completedCount}
                        max={course.totalLessons}
                        label={course.title}
                      />
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )
      })}
    </section>
  )
}
