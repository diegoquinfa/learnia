import { m } from '@learnia/i18n/messages'
import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import { overviewQuery } from '#/features/learning/api/courses.queries'
import { CoursePaths } from '#/features/learning/components/course-paths'
import { ListPending, NoCourses } from '#/features/learning/components/states'
import { programsQuery } from '#/features/studio/api/programs.queries'
import { CreateProgram } from '#/features/studio/components/create-program'
import { OtherCourses } from '#/features/studio/components/other-courses'
import { meQuery } from '#/shared/auth/session'
import { pageTitle } from '#/shared/lib/page-title'
import { Button } from '#/shared/ui/button'
import { Page, PageHeader } from '#/shared/ui/page'

export const Route = createFileRoute('/_app/courses/')({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(overviewQuery),
      context.me.capabilities.canAccessStudio
        ? context.queryClient.ensureQueryData(programsQuery('mine'))
        : null,
    ]),
  head: () => pageTitle(m.common_nav_courses()),
  component: CoursesPage,
  pendingComponent: ListPending,
})

/** The one library: everyone studies from it, and authors manage from it. */
function CoursesPage() {
  const { data: me } = useSuspenseQuery(meQuery)
  const { data } = useSuspenseQuery(overviewQuery)
  const { data: mine } = useQuery({
    ...programsQuery('mine'),
    enabled: me.capabilities.canAccessStudio,
  })
  const { canCreateCourses, canManageInstance } = me.capabilities
  const managed = mine?.programs.filter((program) => program.canManage) ?? []
  return (
    <Page>
      <PageHeader
        title={m.common_nav_courses()}
        actions={
          canCreateCourses ? (
            <>
              <Button asChild variant="outline">
                <Link to="/courses/import">{m.packages_import()}</Link>
              </Button>
              <CreateProgram />
              {/* The top bar already shows this action from xl. */}
              <Button asChild className="xl:hidden">
                <Link to="/courses/new">{m.common_new_course()}</Link>
              </Button>
            </>
          ) : null
        }
      />
      <div className="flex flex-col gap-10 md:gap-12">
        {data.courses.length === 0 ? <NoCourses /> : null}
        <CoursePaths me={me} courses={data.courses} managed={managed} />
      </div>
      {canManageInstance ? (
        <OtherCourses
          listedCourses={new Set(data.courses.map((course) => course.id))}
          listedPrograms={
            new Set([
              ...managed.map((program) => program.id),
              ...data.courses.flatMap((course) => course.programId ?? []),
            ])
          }
        />
      ) : null}
    </Page>
  )
}
