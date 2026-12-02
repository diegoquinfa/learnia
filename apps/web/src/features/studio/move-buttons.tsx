import { m } from '@learnia/i18n/messages'
import { ArrowDownIcon, ArrowUpIcon } from 'lucide-react'
import { Button } from '#/shared/ui/button'

export const moveButtonId = (id: string, step: -1 | 1) =>
  `move-${step === 1 ? 'down' : 'up'}-${id}`

/** At the edges the buttons stay focusable, so keyboard users keep their place. */
export function MoveButtons({
  id,
  name,
  isFirst,
  isLast,
  onMove,
}: {
  /** Unique on the page; finds the button again after its row moves. */
  id: string
  name: string
  isFirst: boolean
  isLast: boolean
  onMove: (step: -1 | 1) => void
}) {
  return (
    <>
      <Button
        id={moveButtonId(id, -1)}
        variant="ghost"
        size="icon"
        aria-disabled={isFirst}
        onClick={() => {
          if (!isFirst) onMove(-1)
        }}
      >
        <ArrowUpIcon aria-hidden />
        <span className="sr-only">{m.studio_move_up({ name })}</span>
      </Button>
      <Button
        id={moveButtonId(id, 1)}
        variant="ghost"
        size="icon"
        aria-disabled={isLast}
        onClick={() => {
          if (!isLast) onMove(1)
        }}
      >
        <ArrowDownIcon aria-hidden />
        <span className="sr-only">{m.studio_move_down({ name })}</span>
      </Button>
    </>
  )
}
