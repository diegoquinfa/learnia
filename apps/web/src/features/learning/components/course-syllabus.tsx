import { m } from '@learnia/i18n/messages'
import { cn } from '#/shared/lib/utils'
import type { CourseOutline, CourseProgress } from '../api/courses.queries'
import { syllabusModules } from '../lib/syllabus'
import { StepLink } from './step-link'

const pad = (n: number) => String(n).padStart(2, '0')

/** Numbered syllabus: per module its index, title and done/total; lessons numbered, quizzes as rows. */
export function CourseSyllabus({
  courseId,
  modules,
  progress,
}: {
  courseId: string
  modules: CourseOutline['modules']
  progress: CourseProgress
}) {
  return (
    <section aria-labelledby="syllabus" className="flex flex-col gap-12 lg:col-span-8">
      <h2 id="syllabus" className="sr-only">
        {m.learning_outline()}
      </h2>
      {syllabusModules(modules, progress).map((module, index) => (
        <div key={module.id} className="flex flex-col">
          <div className="flex items-baseline justify-between gap-6 border-b border-line-strong pb-4">
            <h3 className="flex min-w-0 items-baseline gap-4">
              <span aria-hidden className="label-mono text-signal">
                {pad(index + 1)}
              </span>
              <span className="type-heading-sm min-w-0 break-words">{module.title}</span>
            </h3>
            <span className="label-mono shrink-0 whitespace-nowrap text-muted-foreground tabular-nums">
              {module.done} / {module.total}
            </span>
          </div>
          {module.steps.length === 0 ? (
            <p className="py-3 text-sm text-muted-foreground">{m.learning_no_lessons_short()}</p>
          ) : (
            <ul className="divide-y divide-line border-b border-line">
              {module.steps.map((step) => (
                <li key={`${step.kind}-${step.lessonId}`}>
                  <StepLink
                    courseId={courseId}
                    step={step}
                    className={cn(
                      'group grid min-h-14 grid-cols-[3rem_minmax(0,1fr)_auto] items-center gap-4 py-3 transition-colors',
                      step.current && 'bg-surface px-4 -mx-4',
                    )}
                  >
                    <span aria-hidden className="label-mono text-faint tabular-nums">
                      {step.number ?? '↳'}
                    </span>
                    <span
                      className={cn(
                        'break-words transition-transform group-hover:translate-x-1',
                        step.current ? 'text-ink' : 'text-soft',
                        step.kind === 'quiz' && 'text-sm',
                      )}
                    >
                      {step.title}
                    </span>
                    <span className="label-mono whitespace-nowrap">
                      {step.done ? (
                        <span className="text-correct">
                          <span aria-hidden>✓</span>
                          <span className="sr-only">{m.learning_completed()}</span>
                        </span>
                      ) : step.current ? (
                        <span className="text-signal">
                          {m.learning_up_next()} <span aria-hidden>→</span>
                        </span>
                      ) : step.kind === 'quiz' ? (
                        <span className="text-muted-foreground">{m.common_quiz()}</span>
                      ) : null}
                    </span>
                  </StepLink>
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </section>
  )
}
