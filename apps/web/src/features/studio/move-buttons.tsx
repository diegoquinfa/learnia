import { m } from '@learnia/i18n/messages'
import { ArrowDownIcon, ArrowUpIcon } from 'lucide-react'
import { Button } from '#/shared/ui/button'

/** At the edges the buttons stay focusable, so keyboard users keep their place. */
export function MoveButtons({
  name,
  index,
  count,
  onMove,
}: {
  name: string
  index: number
  count: number
  onMove: (step: -1 | 1, button: HTMLButtonElement) => void
}) {
  const isFirst = index === 0
  const isLast = index === count - 1
  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        aria-disabled={isFirst}
        onClick={(event) => {
          if (!isFirst) onMove(-1, event.currentTarget)
        }}
      >
        <ArrowUpIcon aria-hidden />
        <span className="sr-only">{m.studio_move_up({ name })}</span>
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-disabled={isLast}
        onClick={(event) => {
          if (!isLast) onMove(1, event.currentTarget)
        }}
      >
        <ArrowDownIcon aria-hidden />
        <span className="sr-only">{m.studio_move_down({ name })}</span>
      </Button>
    </>
  )
}
