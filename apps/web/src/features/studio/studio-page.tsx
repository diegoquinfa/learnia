import { m } from '@learnia/i18n/messages'
import { useSuspenseQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { getLocale } from '#/shared/i18n/locale'
import { meQuery } from '#/shared/auth/session'
import { Button } from '#/shared/ui/button'
import { CourseCover } from '#/shared/ui/course-cover'
import { EmptyState } from '#/shared/ui/feedback'
import { Page, PageHeader, rowsClass } from '#/shared/ui/page'
import { myCoursesQuery } from './api'
import { courseRoleName, formatDate } from './labels'

export function StudioPage() {
  const { data: me } = useSuspenseQuery(meQuery)
  const { data } = useSuspenseQuery(myCoursesQuery)
  const courses = data.courses.filter((course) => course.myRole !== 'student')
  const create = me.capabilities.canCreateCourses ? (
    // The top bar already shows this action from xl.
    <Button asChild className="xl:hidden">
      <Link to="/studio/new">{m.common_new_course()}</Link>
    </Button>
  ) : null

  return (
    <Page>
      <PageHeader title={m.common_nav_studio()} actions={create} />
      {courses.length === 0 ? (
        <EmptyState title={m.studio_empty_title()}>
          {create ? m.studio_empty_body() : m.studio_empty_editor_body()}
        </EmptyState>
      ) : (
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
                    {courseRoleName(course.myRole)}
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
      )}
    </Page>
  )
}
