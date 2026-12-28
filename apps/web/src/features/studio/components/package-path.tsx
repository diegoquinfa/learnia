import type { PackageCourse } from '@learnia/domain'
import { m } from '@learnia/i18n/messages'
import { cn } from '#/shared/lib/utils'
import { PathBranch, PathLine, PathStop } from '#/shared/ui/path'
import { rowClass } from './path-editor'

const pad = (n: number) => String(n).padStart(2, '0')

/** The path of a course that is still in its file. Nothing opens: titles and sizes only. */
export function PackagePath({
  modules,
  heading: Heading,
}: {
  modules: PackageCourse['modules']
  heading: 'h3' | 'h4'
}) {
  return (
    <ol className="-mx-4 flex flex-col">
      {modules.map((mod, i) => {
        const last = i === modules.length - 1
        return (
          // oxlint-disable-next-line react/no-array-index-key -- a file never changes
          <li key={i}>
            <div className={rowClass}>
              <span
                aria-hidden
                className="label-mono relative flex h-full items-center justify-center text-signal"
              >
                <PathLine
                  className={cn(i === 0 && 'top-1/2', last && !mod.lessons.length && 'bottom-1/2')}
                />
                <span className={cn('relative bg-canvas py-2', i > 0 && 'top-3')}>
                  {pad(i + 1)}
                </span>
              </span>
              <Heading className={cn('type-heading-sm min-w-0 py-4 break-words', i > 0 && 'pt-10')}>
                {mod.title}
              </Heading>
            </div>
            {mod.lessons.length === 0 ? (
              <p className="py-3 pr-4 pl-14 text-sm text-muted-foreground">
                {m.learning_no_lessons_short()}
              </p>
            ) : (
              <ul>
                {mod.lessons.map((lesson, j) => {
                  const end = last && j === mod.lessons.length - 1
                  return (
                    // oxlint-disable-next-line react/no-array-index-key -- a file never changes
                    <li key={j}>
                      <div className={cn(rowClass, 'min-h-12')}>
                        <span
                          aria-hidden
                          className="relative flex items-center justify-center self-stretch"
                        >
                          <PathLine className={cn(end && !lesson.quiz && 'bottom-1/2')} />
                          <PathStop kind="lesson" />
                        </span>
                        <span className="flex min-w-0 items-baseline gap-2 py-3 text-soft">
                          <span
                            aria-hidden
                            className="label-mono w-8 shrink-0 text-faint tabular-nums"
                          >
                            {i + 1}.{j + 1}
                          </span>
                          <span className="min-w-0 break-words">{lesson.title}</span>
                        </span>
                        {lesson.contentMarkdown.trim() ? null : (
                          <span className="label-mono text-muted-foreground">
                            {m.packages_no_text()}
                          </span>
                        )}
                      </div>
                      {lesson.quiz ? (
                        <div className={cn(rowClass, 'min-h-9')}>
                          <span aria-hidden className="relative self-stretch">
                            <PathLine className={cn(end && 'bottom-auto h-4.5')} />
                          </span>
                          <span className="flex min-w-0 items-start gap-2 py-2 text-sm text-soft">
                            <span className="flex w-8 shrink-0">
                              <PathBranch />
                              <span className="sr-only">{m.common_quiz()}: </span>
                            </span>
                            <span className="min-w-0 break-words">{lesson.quiz.title}</span>
                          </span>
                          <span className="label-mono whitespace-nowrap text-muted-foreground tabular-nums">
                            {lesson.quiz.questions.length === 1
                              ? m.learning_quiz_meta_one()
                              : m.learning_quiz_meta({ count: lesson.quiz.questions.length })}
                          </span>
                        </div>
                      ) : null}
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
