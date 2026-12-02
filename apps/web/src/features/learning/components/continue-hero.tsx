import { m } from '@learnia/i18n/messages'
import { useSuspenseQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Button } from '#/shared/ui/button'
import { Progress } from '#/shared/ui/feedback'
import { PageHeader } from '#/shared/ui/page'
import { overviewQuery } from '../api/courses.queries'
import { StepLink } from './step-link'

export function ContinueHero() {
  const { data } = useSuspenseQuery(overviewQuery)
  // The API puts the most recent activity first.
  const course = data.courses.find(({ next }) => next !== null)
  if (!course?.next) {
    const hasLessons = data.courses.some(({ totalLessons }) => totalLessons > 0)
    return hasLessons ? (
      <header className="flex flex-col gap-6 py-8 md:py-16">
        <h1 className="type-display">{m.learning_all_done_title()}</h1>
        <p className="max-w-prose text-base text-soft">{m.learning_all_done_body()}</p>
      </header>
    ) : (
      <PageHeader title={m.common_nav_learning()} />
    )
  }
  return (
    <header className="flex flex-col items-start gap-8 py-8 md:py-16">
      <p className="label-mono text-muted-foreground">
        {m.learning_continue_label()}
        <span aria-hidden className="px-2 text-faint">
          /
        </span>
        <Link
          to="/courses/$courseId"
          params={{ courseId: course.id }}
          className="text-soft transition-colors hover:text-ink"
        >
          {course.title}
        </Link>
      </p>
      <h1 className="type-display max-w-5xl break-words">{course.next.title}</h1>
      <Progress
        value={course.completedCount}
        max={course.totalLessons}
        label={course.title}
        className="w-full max-w-sm"
      />
      <Button asChild>
        <StepLink courseId={course.id} step={course.next}>
          {course.next.kind === 'quiz' ? m.learning_start_quiz() : m.learning_continue()}
          <span aria-hidden>→</span>
        </StepLink>
      </Button>
    </header>
  )
}
