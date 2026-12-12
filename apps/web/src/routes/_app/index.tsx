import { m } from '@learnia/i18n/messages'
import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { overviewQuery } from '#/features/learning/api/courses.queries'
import { ContinueHero } from '#/features/learning/components/continue-hero'
import { McpSetup } from '#/features/learning/components/mcp-setup'
import { MyCourses } from '#/features/learning/components/my-courses'
import { ListPending, NoCourses } from '#/features/learning/components/states'
import { pageTitle } from '#/shared/lib/page-title'
import { Page, PageHeader } from '#/shared/ui/page'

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
          <ContinueHero courses={courses} />
          <MyCourses courses={courses} />
        </>
      )}
      <details className="group border-y border-line py-6">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-6">
          <span className="text-base text-soft">{m.learning_mcp_title()}</span>
          <span aria-hidden className="label-mono text-muted-foreground group-open:rotate-90">
            →
          </span>
        </summary>
        <div className="max-w-2xl pt-8">
          <McpSetup />
        </div>
      </details>
    </Page>
  )
}
