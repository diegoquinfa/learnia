import { Progress } from '#/shared/ui/feedback'

/** Stacked group heading (DESIGN.md, Layout: Group): kind above title, progress on the title row. */
export function ProgramGroupHeading({
  label,
  title,
  progress,
}: {
  label?: string | null
  title: string
  progress?: { value: number; max: number } | null
}) {
  return (
    <div className="flex flex-col gap-2">
      {label ? <span className="label-mono text-muted-foreground">{label}</span> : null}
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <h2 className="type-heading-sm min-w-0 break-words">{title}</h2>
        {progress ? (
          <Progress
            value={progress.value}
            max={progress.max}
            label={title}
            className="w-40 shrink-0"
          />
        ) : null}
      </div>
    </div>
  )
}
