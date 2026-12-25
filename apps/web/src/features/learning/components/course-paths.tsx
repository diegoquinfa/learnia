import { m } from '@learnia/i18n/messages'
import { groupByProgram } from '#/shared/programs'
import type { Me } from '#/shared/auth/session'
import type { OverviewCourse } from '../api/courses.queries'
import { CourseShelf } from './course-shelf'
import { ProgramGroupHeading } from './program-group-heading'

const sum = (courses: OverviewCourse[], key: 'completedCount' | 'totalLessons') =>
  courses.reduce((total, course) => total + course[key], 0)

/** Each program as a shelf of numbered courses; standalone courses close the page. */
export function CoursePaths({
  me,
  courses,
  managed,
}: {
  me: Me
  courses: OverviewCourse[]
  /** Programs this user manages; the ones without courses are listed too. */
  managed: Array<{ id: string; title: string; description: string }>
}) {
  const { programs, standalone } = groupByProgram(courses)
  const groups = [
    ...programs.map((program) => ({
      id: program.id,
      label: m.programs_program(),
      title: program.courses[0]?.programTitle ?? m.programs_program(),
      description: program.courses[0]?.programDescription,
      courses: program.courses,
      ordered: true,
    })),
    ...managed
      .filter(({ id }) => !programs.some((program) => program.id === id))
      .map(({ id, title, description }) => ({
        id,
        label: m.programs_program(),
        title,
        description,
        courses: [],
        ordered: true,
      })),
    ...(standalone.length
      ? [
          {
            id: 'standalone',
            label: null,
            title: m.programs_standalone(),
            description: null,
            courses: standalone,
            ordered: false,
          },
        ]
      : []),
  ]

  return (
    <div className="flex flex-col gap-10 md:gap-12">
      {groups.map((group) => {
        const total = sum(group.courses, 'totalLessons')
        return (
          <div key={group.id} className="flex flex-col gap-4">
            <ProgramGroupHeading
              label={group.label}
              title={group.title}
              description={group.description}
              manageId={managed.find(({ id }) => id === group.id)?.id}
              progress={
                group.courses.length > 1 && group.ordered && total > 0
                  ? { value: sum(group.courses, 'completedCount'), max: total }
                  : null
              }
            />
            {group.courses.length > 0 ? (
              <CourseShelf me={me} courses={group.courses} numbered={group.ordered} />
            ) : (
              <p className="text-sm text-muted-foreground">{m.programs_no_courses()}</p>
            )}
          </div>
        )
      })}
    </div>
  )
}
