import { m } from '@learnia/i18n/messages'
import { groupByProgram } from '#/shared/programs'
import type { OverviewCourse } from '../api/courses.queries'
import { CourseShelf } from './course-shelf'
import { ProgramGroupHeading } from './program-group-heading'

const sum = (courses: OverviewCourse[], key: 'completedCount' | 'totalLessons') =>
  courses.reduce((total, course) => total + course[key], 0)

/** Each program as a shelf of numbered courses; standalone courses close the page. */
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
    <div className="flex flex-col gap-10 md:gap-12">
      {groups.map((group) => {
        const total = sum(group.courses, 'totalLessons')
        return (
          <div key={group.id} className="flex flex-col gap-4">
            <ProgramGroupHeading
              label={group.label}
              title={group.title}
              progress={
                group.courses.length > 1 && group.ordered && total > 0
                  ? { value: sum(group.courses, 'completedCount'), max: total }
                  : null
              }
            />
            <CourseShelf courses={group.courses} numbered={group.ordered} />
          </div>
        )
      })}
    </div>
  )
}
