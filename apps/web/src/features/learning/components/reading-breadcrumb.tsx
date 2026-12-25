import { m } from '@learnia/i18n/messages'
import { useSuspenseQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ChevronDownIcon } from 'lucide-react'
import { cn } from '#/shared/lib/utils'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '#/shared/ui/dropdown-menu'
import { courseQuery, progressQuery } from '../api/courses.queries'
import { isSameStep, readingContext, type Step } from '../lib/outline'
import { StepLink } from './step-link'

const separator = (
  <span aria-hidden className="text-faint">
    /
  </span>
)

const triggerClass =
  'label-mono flex items-center gap-1 text-muted-foreground transition-colors hover:text-ink'

/**
 * Course / module / step above the text. The module opens the course's modules
 * (each goes to its first step); the step opens the current module's lessons
 * and quizzes. Below `xl` this breadcrumb is how the learner moves around.
 */
export function ReadingBreadcrumb({
  courseId,
  current,
}: {
  courseId: string
  current: Pick<Step, 'kind' | 'lessonId'>
}) {
  const { data: outline } = useSuspenseQuery(courseQuery(courseId))
  const { data: progress } = useSuspenseQuery(progressQuery(courseId))
  const context = readingContext(outline.modules, current)
  const completed = new Set(progress.completedLessonIds)
  const attempted = new Set(progress.attemptedQuizLessonIds)
  const currentStep = context.steps.find((step) => isSameStep(step, current))
  const stepLabel =
    current.kind === 'quiz' && currentStep
      ? currentStep.title
      : context.position
        ? `${m.common_lesson()} ${context.position.number} / ${context.position.total}`
        : null
  return (
    <nav
      aria-label={m.learning_breadcrumb()}
      className="label-mono flex flex-wrap items-center gap-x-2 text-muted-foreground"
    >
      <Link
        to="/courses/$courseId"
        params={{ courseId }}
        activeOptions={{ exact: true }}
        className="break-words transition-colors hover:text-ink"
      >
        {outline.course.title}
      </Link>
      {context.module ? (
        <>
          {separator}
          <DropdownMenu>
            <DropdownMenuTrigger className={triggerClass}>
              <span className="break-words">{context.module.title}</span>
              <ChevronDownIcon aria-hidden className="size-3.5 shrink-0" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              {context.modules.map((module) =>
                module.firstStep ? (
                  <DropdownMenuItem
                    key={module.id}
                    asChild
                    className={cn(module.isCurrent && 'text-signal')}
                  >
                    <StepLink courseId={courseId} step={module.firstStep}>
                      <span className="min-w-0 break-words">{module.title}</span>
                    </StepLink>
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem key={module.id} disabled>
                    <span className="min-w-0 break-words">{module.title}</span>
                  </DropdownMenuItem>
                ),
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </>
      ) : null}
      {stepLabel ? (
        <>
          {separator}
          <DropdownMenu>
            <DropdownMenuTrigger className={cn(triggerClass, 'tabular-nums')}>
              <span className="break-words">{stepLabel}</span>
              <ChevronDownIcon aria-hidden className="size-3.5 shrink-0" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              {context.steps.map((step) => {
                const done = (step.kind === 'quiz' ? attempted : completed).has(step.lessonId)
                const isCurrent = isSameStep(step, current)
                return (
                  <DropdownMenuItem
                    key={`${step.kind}-${step.lessonId}`}
                    asChild
                    className={cn(isCurrent && 'text-signal')}
                  >
                    <StepLink
                      courseId={courseId}
                      step={step}
                      aria-current={isCurrent ? 'page' : undefined}
                    >
                      <span
                        aria-hidden
                        className={cn('w-4 shrink-0 text-center', done && 'text-correct')}
                      >
                        {done ? '✓' : step.kind === 'quiz' ? '↳' : null}
                      </span>
                      <span className="min-w-0 flex-1 break-words">
                        {step.title}
                        {done ? <span className="sr-only"> - {m.learning_completed()}</span> : null}
                      </span>
                      {step.kind === 'quiz' ? (
                        <span className="label-mono text-muted-foreground">{m.common_quiz()}</span>
                      ) : null}
                    </StepLink>
                  </DropdownMenuItem>
                )
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        </>
      ) : null}
    </nav>
  )
}
