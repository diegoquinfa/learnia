import { ERROR_CODES } from '@learnia/domain'
import { m } from '@learnia/i18n/messages'
import { useSuspenseQuery } from '@tanstack/react-query'
import { Link, type ErrorComponentProps } from '@tanstack/react-router'
import { errorMessage } from '#/shared/api/client'
import { meQuery } from '#/shared/auth/session'
import { ErrorPage } from '#/shared/layout/status-pages'
import { Button } from '#/shared/ui/button'
import { EmptyState, Skeleton } from '#/shared/ui/feedback'
import { Page, PageHeader } from '#/shared/ui/page'

const DEAD_ENDS: string[] = [
  ERROR_CODES.COURSE_FORBIDDEN,
  ERROR_CODES.COURSE_NOT_FOUND,
  ERROR_CODES.LESSON_NOT_FOUND,
]

/** Retrying does not help when the course is closed to this user or gone. */
export function LearningError(props: ErrorComponentProps) {
  // SSR serialization keeps only `message`, which carries the code.
  const code = props.error instanceof Error ? props.error.message : ''
  if (!DEAD_ENDS.includes(code)) return <ErrorPage {...props} />
  return (
    <Page>
      <PageHeader title={m.common_course()} />
      <EmptyState
        title={errorMessage(props.error)}
        action={
          <Button asChild variant="outline">
            <Link to="/courses">{m.learning_back_to_courses()}</Link>
          </Button>
        }
      />
    </Page>
  )
}

function RowSkeletons() {
  return (
    <div className="flex flex-col gap-px">
      {['a', 'b', 'c', 'd'].map((key) => (
        <Skeleton key={key} className="h-20 w-full" />
      ))}
    </div>
  )
}

/** Course page: the poster beside the path. */
export function CoursePending() {
  return (
    <Page>
      <div aria-busy className="grid gap-10 lg:grid-cols-12 lg:gap-x-12">
        <span className="sr-only">{m.common_loading()}</span>
        <Skeleton className="h-80 max-md:-mx-5 max-md:-mt-8 lg:col-span-5 lg:h-[calc(100dvh-8rem)] lg:max-h-192 lg:min-h-144" />
        <div className="flex flex-col gap-6 lg:col-span-7">
          <Skeleton className="h-11 w-1/2" />
          <RowSkeletons />
        </div>
      </div>
    </Page>
  )
}

/** Course list: a large heading over shelves. */
export function ListPending() {
  return (
    <Page>
      <div aria-busy className="flex flex-col gap-12">
        <span className="sr-only">{m.common_loading()}</span>
        <Skeleton className="h-16 w-2/3" />
        <Skeleton className="h-64 w-full md:h-112" />
        <Skeleton className="h-64 w-full md:h-112" />
      </div>
    </Page>
  )
}

/** My Learning: the hero beside its queue, then a section. */
export function HomePending() {
  return (
    <Page>
      <div aria-busy className="flex flex-col gap-12 md:py-12">
        <span className="sr-only">{m.common_loading()}</span>
        <div className="grid gap-12 lg:grid-cols-12">
          <Skeleton className="h-80 max-md:-mx-5 max-md:-mt-8 md:h-112 lg:col-span-8" />
          <Skeleton className="h-64 max-md:hidden lg:col-span-4" />
        </div>
        <Skeleton className="h-56 w-full" />
      </div>
    </Page>
  )
}

export function ReadingPending() {
  return (
    <Page>
      <div aria-busy className="flex max-w-prose flex-col gap-6 pt-12">
        <span className="sr-only">{m.common_loading()}</span>
        <Skeleton className="h-14 w-3/4" />
        {['a', 'b', 'c'].map((key) => (
          <Skeleton key={key} className="h-24 w-full" />
        ))}
      </div>
    </Page>
  )
}

export function NoCourses() {
  const { data: me } = useSuspenseQuery(meQuery)
  const canCreate = me.capabilities.canCreateCourses
  return (
    <EmptyState
      title={m.learning_no_courses_title()}
      action={
        canCreate ? (
          <div className="flex flex-wrap gap-3">
            <Button asChild>
              <Link to="/courses/new">{m.common_new_course()}</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/courses/import">{m.packages_import_title()}</Link>
            </Button>
          </div>
        ) : undefined
      }
    >
      {canCreate ? m.learning_no_courses_body_creator() : m.learning_no_courses_body()}
    </EmptyState>
  )
}

export function NoQuiz({
  title,
  ...params
}: {
  courseId: string
  lessonId: string
  title: string
}) {
  return (
    <div>
      <PageHeader title={title} />
      <EmptyState
        title={m.learning_quiz_none_title()}
        action={
          <Button asChild variant="outline">
            <Link to="/courses/$courseId/lessons/$lessonId" params={params}>
              {m.learning_quiz_back_to_lesson()}
            </Link>
          </Button>
        }
      />
    </div>
  )
}
