import { m } from '@learnia/i18n/messages'
import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { overviewQuery } from '#/features/learning/api/courses.queries'
import { CourseRow } from '#/features/learning/components/course-row'
import { ListPending, NoCourses } from '#/features/learning/components/states'
import { pageTitle } from '#/shared/lib/page-title'
import { Page, PageHeader, rowsClass } from '#/shared/ui/page'

export const Route = createFileRoute('/_app/courses/')({
  loader: ({ context }) => context.queryClient.ensureQueryData(overviewQuery),
  head: () => pageTitle(m.common_nav_courses()),
  component: CoursesPage,
  pendingComponent: ListPending,
})

function CoursesPage() {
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
