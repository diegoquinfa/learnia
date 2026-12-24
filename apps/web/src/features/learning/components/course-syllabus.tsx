import { m } from '@learnia/i18n/messages'
import { cn } from '#/shared/lib/utils'
import type { CourseOutline, CourseProgress } from '../api/courses.queries'
import { syllabusModules, type SyllabusStep } from '../lib/syllabus'
import { StepLink } from './step-link'

const pad = (n: number) => String(n).padStart(2, '0')

/** The course as one path: a line that inks as steps are done, lessons as dots, each quiz as a branch of its lesson. */
export function CourseSyllabus({
  courseId,
  modules,
  progress,
  pointed,
  onPoint,
}: {
  courseId: string
  modules: CourseOutline['modules']
  progress: CourseProgress
  /** Lesson under the pointer or focus, here or on the course map. */
  pointed: string | null
  onPoint: (lessonId: string | null) => void
}) {
  const path = syllabusModules(modules, progress)
  return (
    <ol className="-mx-4 flex flex-col">
      {path.map((module, index) => {
        const last = index === path.length - 1
        return (
          <li key={module.id} className="flex flex-col">
            <div className="grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-x-4 px-4">
              <span
                aria-hidden
                className="label-mono relative flex h-full items-center justify-center text-signal"
              >
                <Line
                  done={module.steps[0]?.done ?? false}
                  className={cn(
                    index === 0 && 'top-1/2',
                    last && !module.steps.length && 'bottom-1/2',
                  )}
                />
                <span className={cn('relative bg-canvas py-2', index > 0 && 'top-3')}>
                  {pad(index + 1)}
                </span>
              </span>
              <h3 className={cn('type-heading-sm min-w-0 py-4 break-words', index > 0 && 'pt-10')}>
                {module.title}
              </h3>
              <span
                className={cn(
                  'label-mono whitespace-nowrap text-muted-foreground tabular-nums',
                  index > 0 && 'pt-6',
                )}
              >
                {module.done} / {module.total}
              </span>
            </div>
            {module.steps.length === 0 ? (
              <p className="py-3 pr-4 pl-14 text-sm text-muted-foreground">
                {m.learning_no_lessons_short()}
              </p>
            ) : (
              <ul>
                {module.steps.map((step, position) => {
                  const lit = step.kind === 'lesson' && pointed === step.lessonId
                  return (
                    <li
                      key={`${step.kind}-${step.lessonId}`}
                      // Only lessons have a ring on the map.
                      {...(step.kind === 'lesson' && {
                        onMouseEnter: () => onPoint(step.lessonId),
                        onMouseLeave: () => onPoint(null),
                        onFocus: () => onPoint(step.lessonId),
                        onBlur: () => onPoint(null),
                      })}
                    >
                      <StepLink
                        courseId={courseId}
                        step={step}
                        className={cn(
                          'group grid min-h-12 grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-x-4 px-4 transition-colors',
                          step.kind === 'quiz' && 'min-h-9 items-start',
                          step.current && 'bg-surface',
                        )}
                      >
                        <span
                          aria-hidden
                          className={cn(
                            'relative flex items-center justify-center self-stretch',
                            step.kind === 'quiz' && 'max-sm:row-span-2',
                          )}
                        >
                          <Line
                            done={step.done}
                            className={cn(
                              last &&
                                position === module.steps.length - 1 &&
                                (step.kind === 'lesson' ? 'bottom-1/2' : 'bottom-auto h-4.5'),
                            )}
                          />
                          {step.kind === 'lesson' ? <Stop step={step} /> : null}
                        </span>
                        <span
                          className={cn(
                            'flex min-w-0 items-baseline gap-2 py-3 transition-colors',
                            step.kind === 'quiz' && 'items-start py-2 text-sm',
                            step.current || lit
                              ? 'text-ink'
                              : 'text-soft group-hover:text-ink group-focus-visible:text-ink',
                          )}
                        >
                          {step.number ? (
                            <span
                              aria-hidden
                              className="label-mono w-8 shrink-0 text-faint tabular-nums"
                            >
                              {step.number}
                            </span>
                          ) : (
                            <span className="flex w-8 shrink-0">
                              <span
                                aria-hidden
                                className="relative flex h-5 w-6 items-center justify-center"
                              >
                                {/* The branch, from the path to the diamond. */}
                                <span
                                  className={cn(
                                    'absolute right-1/2 h-px w-10',
                                    step.done ? 'bg-ink' : 'bg-line-strong',
                                  )}
                                />
                                <Stop step={step} />
                              </span>
                              <span className="sr-only">{m.common_quiz()}: </span>
                            </span>
                          )}
                          <span
                            className={cn(
                              'min-w-0 break-words transition-transform group-hover:translate-x-1 group-focus-visible:translate-x-1',
                              lit && 'translate-x-1',
                            )}
                          >
                            {step.title}
                          </span>
                        </span>
                        <Status step={step} />
                      </StepLink>
                    </li>
                  )
                })}
              </ul>
            )}
          </li>
        )
      })}
    </ol>
  )
}

function Line({ done, className }: { done: boolean; className?: string }) {
  return (
    <span
      className={cn(
        'absolute inset-y-0 left-1/2 w-px -translate-x-1/2',
        done ? 'bg-ink' : 'bg-line-strong',
        className,
      )}
    />
  )
}

function Stop({ step }: { step: SyllabusStep }) {
  return (
    <span
      className={cn(
        'relative size-2.5 border',
        step.kind === 'lesson' ? 'rounded-full' : 'rotate-45',
        step.done
          ? 'border-ink bg-ink'
          : step.current
            ? 'border-signal bg-signal'
            : 'border-muted-foreground bg-canvas',
      )}
    />
  )
}

/** More squares than this read as a texture; the numbers stay. */
const MAX_PIPS = 10

function Status({ step }: { step: SyllabusStep }) {
  if (step.kind === 'quiz') return <QuizStatus step={step} />
  return (
    <span className="label-mono whitespace-nowrap">
      {step.done ? (
        <span className="text-correct">
          <span aria-hidden>✓</span>
          <span className="sr-only">{m.learning_completed()}</span>
        </span>
      ) : step.current ? (
        <UpNext />
      ) : null}
    </span>
  )
}

/** Questions before the quiz is taken; one square per point and the score after. */
function QuizStatus({ step }: { step: SyllabusStep }) {
  const { score, questionCount } = step
  const perfect = score !== null && score.score === score.maxScore
  return (
    <span className="label-mono flex items-center gap-3 whitespace-nowrap tabular-nums sm:h-9 max-sm:col-start-2 max-sm:pb-2 max-sm:pl-10">
      {score ? (
        <span className={cn('flex items-center gap-3', perfect ? 'text-correct' : 'text-ink')}>
          {score.maxScore <= MAX_PIPS ? (
            <span aria-hidden className="flex gap-1">
              {Array.from({ length: score.maxScore }, (_, point) => (
                <span
                  key={point}
                  className={cn(
                    'size-1.5 border border-current',
                    point < score.score ? 'bg-current' : 'opacity-50',
                  )}
                />
              ))}
            </span>
          ) : null}
          <span>
            <span className="sr-only">{m.learning_quiz_score()}: </span>
            {score.score} / {score.maxScore}
          </span>
        </span>
      ) : step.current ? (
        <UpNext />
      ) : questionCount ? (
        <span className="text-muted-foreground">
          {questionCount === 1
            ? m.learning_quiz_meta_one()
            : m.learning_quiz_meta({ count: questionCount })}
        </span>
      ) : null}
    </span>
  )
}

function UpNext() {
  return (
    <span className="text-signal">
      {m.learning_up_next()} <span aria-hidden>→</span>
    </span>
  )
}
