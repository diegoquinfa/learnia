import { m } from '@learnia/i18n/messages'
import { Link } from '@tanstack/react-router'
import { adjacentSteps, type OutlineModule, type Step } from './outline'
import { StepLink } from './step-link'

const itemClass =
  'group flex min-w-0 flex-col gap-2 py-6 text-soft transition-colors hover:text-ink'

/** Previous and next item in outline order; the last one leads back to the course. */
export function StepNav({
  courseId,
  modules,
  current,
}: {
  courseId: string
  modules: OutlineModule[]
  current: Pick<Step, 'kind' | 'lessonId'>
}) {
  const { previous, next } = adjacentSteps(modules, current)
  return (
    <nav
      aria-label={m.learning_step_nav()}
      className="grid grid-cols-2 gap-6 border-y border-line"
    >
      {previous ? (
        <StepLink courseId={courseId} step={previous} className={itemClass}>
          <span className="label-mono text-muted-foreground">
            <span aria-hidden>← </span>
            {m.learning_previous()}
          </span>
          <span className="text-base break-words">{previous.title}</span>
        </StepLink>
      ) : null}
      {next ? (
        <StepLink
          courseId={courseId}
          step={next}
          className={`${itemClass} col-start-2 items-end text-right`}
        >
          <span className="label-mono text-muted-foreground">
            {m.learning_next()}
            <span aria-hidden> →</span>
          </span>
          <span className="w-full text-base break-words">{next.title}</span>
        </StepLink>
      ) : (
        <Link
          to="/courses/$courseId"
          params={{ courseId }}
          className={`${itemClass} col-start-2 items-end justify-center text-right text-base`}
        >
          {m.learning_finish()}
        </Link>
      )}
    </nav>
  )
}
