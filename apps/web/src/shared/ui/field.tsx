import { useId, type ReactNode } from 'react'

type ControlProps = {
  id: string
  'aria-invalid': true | undefined
  'aria-describedby': string | undefined
}

/** Label, hint and error around one control. Spread the render argument on the control. */
export function Field({
  label,
  hint,
  error,
  hideLabel,
  children,
}: {
  label: ReactNode
  hint?: ReactNode
  error?: ReactNode
  /** Keeps the label for assistive tech when the control's surroundings already name it. */
  hideLabel?: boolean
  children: (control: ControlProps) => ReactNode
}) {
  const id = useId()
  const note = error ?? hint
  return (
    <div className="flex flex-col gap-2">
      <label
        htmlFor={id}
        className={hideLabel ? 'sr-only' : 'label-mono text-muted-foreground'}
      >
        {label}
      </label>
      {children({
        id,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': note ? `${id}-note` : undefined,
      })}
      {note ? (
        <p
          id={`${id}-note`}
          role={error ? 'alert' : undefined}
          className={
            error ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'
          }
        >
          {note}
        </p>
      ) : null}
    </div>
  )
}
