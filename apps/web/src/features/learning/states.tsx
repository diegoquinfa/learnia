import { ERROR_CODES } from '@learnia/domain'
import { m } from '@learnia/i18n/messages'
import { Link, type ErrorComponentProps } from '@tanstack/react-router'
import { errorMessage } from '#/shared/api/client'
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

/** Home, course list and course page: a large heading over rows. */
export function ListPending() {
  return (
    <Page>
      <div aria-busy className="flex flex-col gap-12">
        <span className="sr-only">{m.common_loading()}</span>
        <Skeleton className="h-16 w-2/3" />
        <RowSkeletons />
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
