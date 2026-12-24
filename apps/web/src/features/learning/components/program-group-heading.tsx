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
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-6 gap-y-2">
      {label ? <span className="label-mono text-muted-foreground">{label}</span> : null}
      <h2 className="type-heading-sm col-start-1 break-words max-md:col-span-2">{title}</h2>
      {/* Phones keep it on the label's line. */}
      {progress ? (
        <Progress
          value={progress.value}
          max={progress.max}
          label={title}
          className="col-start-2 w-40 max-md:row-start-1 md:row-start-2"
        />
      ) : null}
    </div>
  )
}
