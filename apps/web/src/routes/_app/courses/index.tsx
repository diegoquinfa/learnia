import { m } from '@learnia/i18n/messages'
import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { overviewQuery } from '#/features/learning/api/courses.queries'
import { CoursePaths } from '#/features/learning/components/course-paths'
import { ListPending, NoCourses } from '#/features/learning/components/states'
import { pageTitle } from '#/shared/lib/page-title'
import { Page, PageHeader } from '#/shared/ui/page'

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
      {data.courses.length === 0 ? <NoCourses /> : <CoursePaths courses={data.courses} />}
    </Page>
  )
}
