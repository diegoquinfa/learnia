import type { TutorActivityMode } from '@learnia/domain'
import { m } from '@learnia/i18n/messages'
import type { TutorStyle } from '../lib/tutor-request'

const MODES: Array<{ id: TutorActivityMode; label: () => string }> = [
  { id: 'chat', label: () => m.learning_tutor_activity_chat() },
  { id: 'practice', label: () => m.learning_tutor_activity_practice() },
  { id: 'assess', label: () => m.learning_tutor_activity_assess() },
  { id: 'review', label: () => m.learning_tutor_activity_review() },
]

/** In-thread activity selection: the same conversation, a different intent per turn. */
export function TutorActivityBar({
  value,
  onChange,
}: {
  value: TutorActivityMode
  onChange: (value: TutorActivityMode) => void
}) {
  return (
    <fieldset>
      <legend className="sr-only">{m.learning_tutor_activity()}</legend>
      <div className="flex border-b border-line">
        {MODES.map(({ id, label }) => (
          <label
            key={id}
            // The current mode carries the signal mark under its tab, like the active nav item.
            className="label-mono relative flex h-9 min-w-0 flex-1 cursor-pointer items-center justify-center text-muted-foreground transition-colors after:absolute after:inset-x-2 after:-bottom-px after:h-px after:transition-colors hover:text-ink has-checked:text-ink has-checked:after:bg-signal has-focus-visible:outline has-focus-visible:outline-signal"
          >
            <input
              type="radio"
              name="tutor-activity"
              className="sr-only"
              value={id}
              checked={value === id}
              onChange={() => onChange(id)}
            />
            {label()}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export function StyleToggle({
  value,
  onChange,
}: {
  value: TutorStyle
  onChange: (value: TutorStyle) => void
}) {
  const options = [
    { id: 'socratic', label: m.learning_tutor_socratic() },
    { id: 'qa', label: m.learning_tutor_qa() },
  ] as const
  return (
    <fieldset>
      <legend className="sr-only">{m.learning_tutor_style()}</legend>
      <div className="flex border border-line">
        {options.map(({ id, label }) => (
          <label
            key={id}
            className="label-mono flex h-7 cursor-pointer items-center px-2.5 text-muted-foreground transition-colors hover:text-ink has-checked:bg-raised has-checked:text-ink has-focus-visible:outline has-focus-visible:outline-signal"
          >
            <input
              type="radio"
              name="tutor-style"
              className="sr-only"
              value={id}
              checked={value === id}
              onChange={() => onChange(id)}
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
