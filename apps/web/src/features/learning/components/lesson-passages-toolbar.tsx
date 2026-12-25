import type { LessonProjection, TutorFocus } from '@learnia/domain'
import { m } from '@learnia/i18n/messages'
import { Button } from '#/shared/ui/button'
import type { PassagePick } from '../hooks/use-lesson-selection'

export type PassageAction = 'explain' | 'example' | 'ask'

export const PASSAGE_ACTIONS = [
  ['explain', () => m.learning_passage_explain()],
  ['example', () => m.learning_passage_example()],
  ['ask', () => m.learning_passage_ask()],
] as const

/** Actions for a deliberate selection; Note works with or without AI or a focus. */
export function PassageToolbar({
  pick,
  projection,
  available,
  onAction,
  onNote,
}: {
  pick: PassagePick
  projection: LessonProjection
  available: boolean
  onAction: (action: PassageAction, focus: TutorFocus) => void
  onNote: (quote: string) => void
}) {
  const { focus } = pick
  const sectionLabel = m.learning_passage_section({
    heading: projection.sections[focus?.section ?? -1]?.heading ?? m.learning_passage_intro(),
  })
  return (
    // Above the selection from md, below its paragraph on phones; never over the text.
    <div
      style={
        {
          '--above': `${pick.above}px`,
          '--below': `${pick.below}px`,
          '--left': `${pick.left}px`,
        } as never
      }
      className="absolute left-(--left) z-10 mt-2 max-w-[min(23rem,calc(100vw-1rem))] top-(--below) md:-mt-2 md:top-(--above) md:-translate-y-full"
    >
      {pick.tooLong ? (
        <p role="status" className="px-2 pb-1 text-sm text-soft">
          {m.learning_passage_too_long()}
        </p>
      ) : null}
      <div
        role="toolbar"
        aria-label={m.learning_passage_actions()}
        className="flex flex-nowrap items-center gap-1 overflow-x-auto border border-line-strong bg-raised p-1"
        // Keeps the selection while a button is pressed.
        onPointerDown={(event) => event.preventDefault()}
        onMouseDown={(event) => event.preventDefault()}
      >
        {focus && !pick.exact ? (
          <span
            className="min-w-0 max-w-48 shrink truncate px-2 text-sm text-muted-foreground"
            title={sectionLabel}
          >
            {sectionLabel}
          </span>
        ) : null}
        {PASSAGE_ACTIONS.map(([action, label]) => (
          <Button
            key={action}
            variant="ghost"
            size="sm"
            className="shrink-0"
            disabled={!available || !focus}
            onClick={() => focus && onAction(action, focus)}
          >
            {label()}
          </Button>
        ))}
        <Button variant="ghost" size="sm" className="shrink-0" onClick={() => onNote(pick.quote)}>
          {m.learning_passage_note()}
        </Button>
      </div>
    </div>
  )
}
