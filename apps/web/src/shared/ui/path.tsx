import { cn } from '../lib/utils'

/** The line of a course path. Place it inside a `relative` cell; `className` trims its ends. */
export function PathLine({ done = false, className }: { done?: boolean; className?: string }) {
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

/** A stop on the path: lessons are dots, quizzes are diamonds. */
export function PathStop({
  kind,
  state = 'todo',
}: {
  kind: 'lesson' | 'quiz'
  state?: 'done' | 'current' | 'todo'
}) {
  return (
    <span
      className={cn(
        'relative size-2.5 border transition-colors',
        kind === 'lesson' ? 'rounded-full' : 'rotate-45',
        {
          done: 'border-ink bg-ink',
          current: 'border-signal bg-signal',
          todo: 'border-muted-foreground bg-canvas',
        }[state],
      )}
    />
  )
}

/** The branch that leaves the path for a quiz, with its diamond. */
export function PathBranch({ state }: { state?: 'done' | 'current' | 'todo' }) {
  return (
    <span aria-hidden className="relative flex h-5 w-6 items-center justify-center">
      <span
        className={cn(
          'absolute right-1/2 h-px w-10',
          state === 'done' ? 'bg-ink' : 'bg-line-strong',
        )}
      />
      <PathStop kind="quiz" state={state} />
    </span>
  )
}
