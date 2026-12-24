import { m } from '@learnia/i18n/messages'
import { Link } from '@tanstack/react-router'
import { cn } from '#/shared/lib/utils'
import { Button } from '#/shared/ui/button'
import { Progress } from '#/shared/ui/feedback'
import { PageHeader, rowsClass } from '#/shared/ui/page'
import type { OverviewCourse } from '../api/courses.queries'
import { courseRings } from '../lib/course-rings'
import { studyDesk } from '../lib/study-desk'
import { CoursePlate } from './course-plate'
import { StepLink } from './step-link'

/** The next step on its course plate, with the other active courses queued beside it (phones find them in the gallery). */
export function ContinueHero({ courses }: { courses: OverviewCourse[] }) {
  const { main, queue, hasLessons } = studyDesk(courses)

  if (!main && !hasLessons) {
    return <PageHeader title={m.common_nav_learning()} />
  }
  return (
    <header className="grid gap-12 pb-8 md:py-12 lg:grid-cols-12 lg:gap-x-12">
      <div className="flex flex-col gap-4 lg:col-span-8">
        <p className={cn('label-mono text-muted-foreground', main && 'max-md:sr-only')}>
          {m.learning_continue_label()}
        </p>
        {main?.next ? (
          <div className="rings-host relative flex flex-1 flex-col items-start gap-5 p-5 pt-28 max-md:-mx-5 max-md:-mt-8 md:min-h-112 md:gap-8 md:p-10">
            <CoursePlate
              course={main}
              rings={courseRings(main.lessonsDone, main.next)}
              className="absolute inset-0"
              artClassName="-top-20 -right-16 w-72 md:top-1/2 md:-right-[16%] md:w-[62%] md:-translate-y-1/2"
            />
            <Link
              to="/courses/$courseId"
              params={{ courseId: main.id }}
              viewTransition
              className="group relative flex min-w-0 flex-col gap-1"
            >
              <span className="label-mono text-soft">{main.programTitle ?? m.common_course()}</span>
              <span className="text-base text-soft transition-colors group-hover:text-ink">
                {main.title}
              </span>
            </Link>
            <h1 className="type-title relative break-words md:max-w-[60%]">{main.next.title}</h1>
            <div className="relative mt-auto flex w-full items-center gap-6 md:max-w-[52%]">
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
        <aside className="flex flex-col gap-4 max-md:hidden lg:col-span-4">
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
