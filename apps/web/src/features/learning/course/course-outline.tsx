import { m } from '@learnia/i18n/messages'
import { cn } from '#/shared/lib/utils'
import { rowsClass } from '#/shared/ui/page'
import type { CourseOutline as Course, CourseProgress } from '../queries'
import { courseSteps, isSameStep, type Step } from './outline'
import { StepLink } from './step-link'

/** Modules, lessons and quizzes with this user's state. Used on the course page and while reading. */
export function CourseOutline({
  courseId,
  modules,
  progress,
  open = null,
}: {
  courseId: string
  modules: Course['modules']
  progress: CourseProgress
  /** The lesson or quiz on screen. Without it, the next one to study is the current one. */
  open?: Pick<Step, 'kind' | 'lessonId'> | null
}) {
  const completed = new Set(progress.completedLessonIds)
  const attempted = new Set(progress.attemptedQuizLessonIds)
  const current = open ?? progress.next
  return (
    <ol className="flex flex-col gap-10">
      {modules.map((module, index) => (
        <li key={module.id} className="flex flex-col gap-4">
          <h3 className={cn('flex items-baseline gap-4', open ? 'text-base' : 'type-heading-sm')}>
            <span aria-hidden className="label-mono text-faint">
              {String(index + 1).padStart(2, '0')}
            </span>
            <span className="min-w-0 break-words">{module.title}</span>
          </h3>
          {module.lessons.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {m.learning_no_lessons_short()}
            </p>
          ) : (
            <ul className={rowsClass}>
              {courseSteps([module]).map((step) => {
                const done = (step.kind === 'quiz' ? attempted : completed).has(
                  step.lessonId,
                )
                const isCurrent = isSameStep(step, current)
                return (
                  <li key={`${step.kind}-${step.lessonId}`}>
                    <StepLink
                      courseId={courseId}
                      step={step}
                      className={cn(
                        'group flex min-h-12 items-center gap-4 py-3 transition-colors hover:text-ink',
                        isCurrent ? 'text-signal' : 'text-soft',
                        open ? 'text-sm' : 'text-base',
                      )}
                    >
                      <span
                        aria-hidden
                        className={cn(
                          'w-4 shrink-0 text-center',
                          done ? 'text-correct' : 'text-faint',
                        )}
                      >
                        {done ? '✓' : step.kind === 'quiz' ? '↳' : null}
                      </span>
                      <span className="min-w-0 flex-1 break-words">
                        {step.title}
                        {done ? (
                          <span className="sr-only"> - {m.learning_completed()}</span>
                        ) : null}
                        {isCurrent && !open ? (
                          <span className="sr-only"> - {m.learning_up_next()}</span>
                        ) : null}
                      </span>
                      {step.kind === 'quiz' ? (
                        <span className="label-mono text-muted-foreground">
                          {m.common_quiz()}
                        </span>
                      ) : null}
                    </StepLink>
                  </li>
                )
              })}
            </ul>
          )}
        </li>
      ))}
    </ol>
  )
}
