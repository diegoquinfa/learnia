import { m } from '@learnia/i18n/messages'
import { Link } from '@tanstack/react-router'
import { Progress } from '#/shared/ui/feedback'

/** Stacked group heading (DESIGN.md, Layout: Group): kind above title, progress on the title row. */
export function ProgramGroupHeading({
  label,
  title,
  description,
  manageId,
  progress,
}: {
  label?: string | null
  title: string
  description?: string | null
  /** Set when the user manages this program. */
  manageId?: string
  progress?: { value: number; max: number } | null
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-6 gap-y-2">
      {label ? (
        <span className="label-mono whitespace-nowrap text-muted-foreground">
          {label}
          {manageId ? (
            <>
              <span aria-hidden className="text-faint">
                {' / '}
              </span>
              <Link
                to="/programs/$programId/edit"
                params={{ programId: manageId }}
                aria-label={m.programs_manage({ title })}
                className="-my-3 inline-block py-3 text-soft transition-colors hover:text-ink"
              >
                {m.programs_manage_short()} <span aria-hidden>→</span>
              </Link>
            </>
          ) : null}
        </span>
      ) : null}
      <h2 className="type-heading-sm col-start-1 break-words max-md:col-span-2">{title}</h2>
      {description ? (
        <p className="col-span-2 line-clamp-3 max-w-prose text-sm text-soft md:row-start-3">
          {description}
        </p>
      ) : null}
      {/* Phones keep it on the label's line. */}
      {progress ? (
        <Progress
          value={progress.value}
          max={progress.max}
          label={title}
          className="col-start-2 w-32 md:w-40 max-md:row-start-1 md:row-start-2"
        />
      ) : null}
    </div>
  )
}
