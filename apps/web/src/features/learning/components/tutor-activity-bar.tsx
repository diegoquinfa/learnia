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
      <div className="flex flex-wrap border border-line-strong">
        {MODES.map(({ id, label }) => (
          <label
            key={id}
            className="flex h-9 cursor-pointer items-center px-3 text-sm text-muted-foreground transition-colors hover:text-ink has-checked:bg-surface has-checked:text-ink has-focus-visible:outline has-focus-visible:outline-signal"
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
      <div className="flex border border-line-strong">
        {options.map(({ id, label }) => (
          <label
            key={id}
            className="flex h-9 cursor-pointer items-center px-3 text-sm text-muted-foreground transition-colors hover:text-ink has-checked:bg-surface has-checked:text-ink has-focus-visible:outline has-focus-visible:outline-signal"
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
