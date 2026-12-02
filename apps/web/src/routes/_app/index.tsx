import { m } from '@learnia/i18n/messages'
import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import { overviewQuery } from '#/features/learning/api/courses.queries'
import { ContinueHero } from '#/features/learning/components/continue-hero'
import { CourseRow } from '#/features/learning/components/course-row'
import { McpSetup } from '#/features/learning/components/mcp-setup'
import { ListPending, NoCourses } from '#/features/learning/components/states'
import { pageTitle } from '#/shared/lib/page-title'
import { Button } from '#/shared/ui/button'
import { Page, PageHeader, Section, rowsClass } from '#/shared/ui/page'

export const Route = createFileRoute('/_app/')({
  loader: ({ context }) => context.queryClient.ensureQueryData(overviewQuery),
  head: () => pageTitle(m.common_nav_learning()),
  component: LearningPage,
  pendingComponent: ListPending,
})

function LearningPage() {
  const { data } = useSuspenseQuery(overviewQuery)
  const { courses } = data
  return (
    <Page>
      {courses.length === 0 ? (
        <>
          <PageHeader title={m.common_nav_learning()} />
          <NoCourses />
        </>
      ) : (
        <>
          <ContinueHero />
          <Section
            index={1}
            title={m.learning_my_courses()}
            action={
              <Button asChild variant="link" size="inline">
                <Link to="/courses">
                  <span>
                    {m.learning_view_all()}
                    <span aria-hidden> →</span>
                  </span>
                </Link>
              </Button>
            }
          >
            <ul className={rowsClass}>
              {courses.map((course) => (
                <CourseRow key={course.id} course={course} />
              ))}
            </ul>
          </Section>
        </>
      )}
      <Section index={courses.length === 0 ? 1 : 2} title={m.learning_mcp_title()}>
        <McpSetup />
      </Section>
    </Page>
  )
}
