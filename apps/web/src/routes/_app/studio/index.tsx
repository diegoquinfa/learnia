import { m } from '@learnia/i18n/messages'
import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import {
  allCoursesQuery,
  myCoursesQuery,
  type ListedCourse,
} from '#/features/studio/api/courses.queries'
import { RowsSkeleton } from '#/features/studio/components/members-section'
import { courseRoleName, formatDate } from '#/features/studio/lib/labels'
import { meQuery } from '#/shared/auth/session'
import { getLocale } from '#/shared/i18n/locale'
import { pageTitle } from '#/shared/lib/page-title'
import { Button } from '#/shared/ui/button'
import { CourseCover } from '#/shared/ui/course-cover'
import { EmptyState, InlineError } from '#/shared/ui/feedback'
import { Page, PageHeader, Section, rowsClass } from '#/shared/ui/page'

export const Route = createFileRoute('/_app/studio/')({
  loader: ({ context }) => context.queryClient.ensureQueryData(myCoursesQuery),
  head: () => pageTitle(m.common_nav_studio()),
  pendingComponent: StudioPending,
  component: StudioPage,
})

function StudioPage() {
  const { data: me } = useSuspenseQuery(meQuery)
  const { data } = useSuspenseQuery(myCoursesQuery)
  const courses = data.courses.filter((course) => course.myRole !== 'student')
  const create = me.capabilities.canCreateCourses ? (
    // The top bar already shows this action from xl.
    <Button asChild className="xl:hidden">
      <Link to="/studio/new">{m.common_new_course()}</Link>
    </Button>
  ) : null
  const mine =
    courses.length === 0 ? (
      <EmptyState title={m.studio_empty_title()}>
        {create ? m.studio_empty_body() : m.studio_empty_editor_body()}
      </EmptyState>
    ) : (
      <CourseRows courses={courses} />
    )

  return (
    <Page>
      <PageHeader title={m.common_nav_studio()} actions={create} />
      {me.capabilities.canManageInstance ? (
        <>
          <Section index={1} title={m.studio_my_courses()}>
            {mine}
          </Section>
          <Section index={2} title={m.studio_all_courses()}>
            <AllCourses />
          </Section>
        </>
      ) : (
        mine
      )}
    </Page>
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
            <span
              aria-hidden
              className="text-faint transition-colors group-hover:text-signal"
            >
              →
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
