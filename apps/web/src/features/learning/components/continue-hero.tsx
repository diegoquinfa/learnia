import { m } from '@learnia/i18n/messages'
import { Link } from '@tanstack/react-router'
import { Button } from '#/shared/ui/button'
import { CourseCover } from '#/shared/ui/course-cover'
import { Progress } from '#/shared/ui/feedback'
import { PageHeader, rowsClass } from '#/shared/ui/page'
import type { OverviewCourse } from '../api/courses.queries'
import { studyDesk } from '../lib/study-desk'
import { StepLink } from './step-link'

/** Framed card for the next step, with the other active courses queued beside it. */
export function ContinueHero({ courses }: { courses: OverviewCourse[] }) {
  const { main, queue, hasLessons } = studyDesk(courses)

  if (!main && !hasLessons) {
    return <PageHeader title={m.common_nav_learning()} />
  }
  return (
    <header className="grid gap-12 py-8 md:py-12 lg:grid-cols-12 lg:gap-x-12">
      <div className="flex flex-col gap-4 lg:col-span-8">
        <p className="label-mono text-muted-foreground">{m.learning_continue_label()}</p>
        {main?.next ? (
          <div className="flex flex-col items-start gap-8 border border-line bg-raised p-6 md:p-10">
            <Link
              to="/courses/$courseId"
              params={{ courseId: main.id }}
              className="group flex items-center gap-4"
            >
              <CourseCover color={main.coverColor} title={main.title} className="size-10" />
              <span className="flex min-w-0 flex-col">
                <span className="label-mono text-muted-foreground">
                  {main.programTitle ?? m.common_course()}
                </span>
                <span className="text-base text-soft transition-colors group-hover:text-ink">
                  {main.title}
                </span>
              </span>
            </Link>
            <h1 className="type-title break-words">{main.next.title}</h1>
            <div className="flex w-full flex-col-reverse gap-6 sm:flex-row sm:items-center">
              <Button asChild>
                <StepLink courseId={main.id} step={main.next}>
                  {main.next.kind === 'quiz' ? m.learning_start_quiz() : m.learning_continue()}{' '}
                  <span aria-hidden>→</span>
                </StepLink>
              </Button>
              <Progress
                value={main.completedCount}
                max={main.totalLessons}
                label={main.title}
                className="flex-1"
              />
            </div>
          </div>
        ) : (
          <>
            <h1 className="type-title">{m.learning_all_done_title()}</h1>
            <p className="max-w-prose text-base text-soft">{m.learning_all_done_body()}</p>
          </>
        )}
      </div>
      {queue.length ? (
        <aside className="flex flex-col gap-4 lg:col-span-4">
          <h2 className="label-mono text-muted-foreground">{m.learning_up_next()}</h2>
          <ul className={rowsClass}>
            {queue.map((course) => (
              <li key={course.id}>
                <StepLink
                  courseId={course.id}
                  step={course.next}
                  className="group flex flex-col gap-1 py-4"
                >
                  <span className="label-mono text-muted-foreground">{course.title}</span>
                  <span className="text-base text-soft transition-colors group-hover:text-ink">
                    {course.next.title} <span aria-hidden>→</span>
                  </span>
                </StepLink>
              </li>
            ))}
          </ul>
        </aside>
      ) : null}
    </header>
  )
}
