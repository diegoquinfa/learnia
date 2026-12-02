import { m } from '@learnia/i18n/messages'
import { useSuspenseQuery } from '@tanstack/react-query'
import { Page, PageHeader, rowsClass } from '#/shared/ui/page'
import { NoCourses } from '../learning-page'
import { overviewQuery } from '../queries'
import { CourseRow } from './course-row'

export function CoursesPage() {
  const { data } = useSuspenseQuery(overviewQuery)
  return (
    <Page>
      <PageHeader title={m.common_nav_courses()} />
      {data.courses.length === 0 ? (
        <NoCourses />
      ) : (
        <ul className={rowsClass}>
          {data.courses.map((course) => (
            <CourseRow key={course.id} course={course} detail="description" />
          ))}
        </ul>
      )}
    </Page>
  )
}
