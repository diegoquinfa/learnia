import { m } from '@learnia/i18n/messages'
import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import {
  allCoursesQuery,
  myCoursesQuery,
  useRefresh,
  type ListedCourse,
} from '#/features/studio/api/courses.queries'
import { programsQuery, type Program } from '#/features/studio/api/programs.queries'
import { RowsSkeleton } from '#/features/studio/components/members-section'
import { TitleDialog } from '#/features/studio/components/title-dialog'
import { courseRoleName, formatDate } from '#/features/studio/lib/labels'
import { api } from '#/shared/api/client'
import { meQuery } from '#/shared/auth/session'
import { getLocale } from '#/shared/i18n/locale'
import { pageTitle } from '#/shared/lib/page-title'
import { groupByProgram } from '#/shared/programs'
import { Button } from '#/shared/ui/button'
import { CourseCover } from '#/shared/ui/course-cover'
import { EmptyState, InlineError } from '#/shared/ui/feedback'
import { Page, PageHeader, Section, rowsClass } from '#/shared/ui/page'

export const Route = createFileRoute('/_app/studio/')({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(myCoursesQuery),
      context.queryClient.ensureQueryData(programsQuery('mine')),
    ]),
  head: () => pageTitle(m.common_nav_studio()),
  pendingComponent: StudioPending,
  component: StudioPage,
})

function StudioPage() {
  const { data: me } = useSuspenseQuery(meQuery)
  const { data } = useSuspenseQuery(myCoursesQuery)
  const { data: mine } = useSuspenseQuery(programsQuery('mine'))
  const { canCreateCourses, canManageInstance } = me.capabilities
  // Super admins manage every program and see all of its courses.
  const { data: every } = useQuery({ ...programsQuery('all'), enabled: canManageInstance })
  const { data: everyCourse } = useQuery({ ...allCoursesQuery, enabled: canManageInstance })
  const courses = data.courses.filter((course) => course.myRole !== 'student')
  const { standalone } = groupByProgram(courses)
  const inPrograms = groupByProgram(everyCourse?.courses ?? courses).programs
  const programs = (every ?? mine).programs
    .map((program) => ({
      program,
      courses: inPrograms.find((group) => group.id === program.id)?.courses ?? [],
    }))
    .filter((group) => group.program.canManage || group.courses.length > 0)
  const create = canCreateCourses ? (
    // The top bar already shows this action from xl.
    <Button asChild className="xl:hidden">
      <Link to="/studio/new">{m.common_new_course()}</Link>
    </Button>
  ) : null
  const hasPrograms = canCreateCourses || programs.length > 0

  return (
    <Page>
      <PageHeader title={m.common_nav_studio()} actions={create} />
      {hasPrograms ? (
        <Section
          index={1}
          title={m.programs_title()}
          action={canCreateCourses ? <CreateProgram /> : null}
        >
          {programs.length === 0 ? (
            <EmptyState title={m.programs_empty_title()}>{m.programs_empty_body()}</EmptyState>
          ) : (
            <div className="flex flex-col gap-12">
              {programs.map((group) => (
                <ProgramBlock key={group.program.id} {...group} />
              ))}
            </div>
          )}
        </Section>
      ) : null}
      {standalone.length > 0 || courses.length === 0 ? (
        <Section
          index={hasPrograms ? 2 : 1}
          title={programs.length > 0 ? m.programs_standalone() : m.studio_my_courses()}
        >
          {courses.length === 0 ? (
            <EmptyState title={m.studio_empty_title()}>
              {create ? m.studio_empty_body() : m.studio_empty_editor_body()}
            </EmptyState>
          ) : (
            <CourseRows courses={standalone} />
          )}
        </Section>
      ) : null}
      {canManageInstance ? (
        <Section
          index={standalone.length > 0 || courses.length === 0 ? 3 : 2}
          title={m.studio_all_courses()}
        >
          <AllCourses />
        </Section>
      ) : null}
    </Page>
  )
}

function CreateProgram() {
  const navigate = useNavigate()
  const refresh = useRefresh()
  return (
    <TitleDialog
      trigger={
        <Button variant="outline" size="sm">
          {m.programs_create()}
        </Button>
      }
      title={m.programs_create()}
      submitLabel={m.programs_create()}
      onSubmit={async (title) => {
        const program = await api.post<{ id: string }>('/programs', { title })
        await refresh()
        await navigate({
          to: '/studio/programs/$programId',
          params: { programId: program.id },
        })
      }}
    />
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

function StudioPending() {
  return (
    <Page>
      <PageHeader title={m.common_nav_studio()} />
      <RowsSkeleton />
    </Page>
  )
}

function AllCourses() {
  const { data, error, refetch } = useQuery(allCoursesQuery)
  if (error) return <InlineError error={error} onRetry={() => void refetch()} />
  if (!data) return <RowsSkeleton />
  if (data.courses.length === 0) {
    return <EmptyState title={m.studio_all_courses_empty()} />
  }
  return <CourseRows courses={data.courses} />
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
                {course.myRole ? courseRoleName(course.myRole) : m.studio_role_none()}
                <span aria-hidden className="text-faint">
                  {' / '}
                </span>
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
