import { m } from '@learnia/i18n/messages'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { getLocale } from '#/shared/i18n/locale'
import { groupByProgram } from '#/shared/programs'
import { Button } from '#/shared/ui/button'
import { CourseCover } from '#/shared/ui/course-cover'
import { InlineError } from '#/shared/ui/feedback'
import { Section, rowsClass } from '#/shared/ui/page'
import { allCoursesQuery, type ListedCourse } from '../api/courses.queries'
import { programsQuery, type Program } from '../api/programs.queries'
import { formatDate } from '../lib/labels'

/** What a super admin manages without studying it: whatever the page does not list already. */
export function OtherCourses({
  listedCourses,
  listedPrograms,
}: {
  listedCourses: Set<string>
  listedPrograms: Set<string>
}) {
  const courses = useQuery(allCoursesQuery)
  const programs = useQuery(programsQuery('all'))
  const failed = [courses, programs].find((query) => query.error)
  const { programs: groups, standalone } = groupByProgram(
    courses.data?.courses.filter((course) => !listedCourses.has(course.id)) ?? [],
  )
  const blocks = (programs.data?.programs ?? [])
    .map((program) => ({
      program,
      courses: groups.find((group) => group.id === program.id)?.courses ?? [],
    }))
    .filter((block) => block.courses.length > 0 || !listedPrograms.has(block.program.id))

  if (!failed && blocks.length === 0 && standalone.length === 0) return null
  return (
    <Section title={m.studio_all_courses()}>
      {failed ? (
        <InlineError error={failed.error} onRetry={() => void failed.refetch()} />
      ) : (
        <div className="flex flex-col gap-12">
          {blocks.map((block) => (
            <ProgramBlock key={block.program.id} {...block} />
          ))}
          {standalone.length > 0 ? (
            <div className="flex flex-col gap-4">
              {blocks.length > 0 ? (
                <h3 className="type-heading-sm">{m.programs_standalone()}</h3>
              ) : null}
              <CourseRows courses={standalone} />
            </div>
          ) : null}
        </div>
      )}
    </Section>
  )
}

function ProgramBlock({ program, courses }: { program: Program; courses: ListedCourse[] }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="type-heading-sm min-w-0 break-words">{program.title}</h3>
        {program.canManage ? (
          <Button asChild variant="link" size="inline">
            <Link to="/studio/programs/$programId" params={{ programId: program.id }}>
              {m.programs_manage({ title: program.title })}
            </Link>
          </Button>
        ) : null}
      </div>
      {courses.length === 0 ? (
        <p className="text-sm text-muted-foreground">{m.programs_no_courses()}</p>
      ) : (
        <CourseRows courses={courses} />
      )}
    </div>
  )
}

function CourseRows({ courses }: { courses: ListedCourse[] }) {
  return (
    <ul className={rowsClass}>
      {courses.map((course) => (
        <li key={course.id}>
          <Link
            to="/studio/courses/$courseId"
            params={{ courseId: course.id }}
            className="group flex items-center gap-5 py-5"
          >
            <CourseCover color={course.coverColor} title={course.title} />
            <span className="flex min-w-0 flex-1 flex-col gap-2">
              <span className="text-base break-words transition-transform group-hover:translate-x-1 sm:type-heading-sm">
                {course.title}
              </span>
              <span className="label-mono text-muted-foreground">
                {m.studio_updated({
                  date: formatDate(course.updatedAt, getLocale()),
                })}
              </span>
            </span>
            <span aria-hidden className="text-faint transition-colors group-hover:text-signal">
              →
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
