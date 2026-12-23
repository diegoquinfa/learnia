import { m } from '@learnia/i18n/messages'
import { clampTutorWidth, TUTOR_WIDTH } from '../hooks/use-tutor-width'

/** The panel's left edge: drag, arrow keys, or double-click to restore the default width. */
export function TutorResizeHandle({
  width,
  onResize,
}: {
  width: number
  onResize: (width: number) => void
}) {
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={m.learning_tutor_resize()}
      aria-valuemin={TUTOR_WIDTH.min}
      aria-valuemax={TUTOR_WIDTH.max}
      aria-valuenow={width}
      tabIndex={0}
      title={m.learning_tutor_resize()}
      className="group absolute inset-y-0 left-0 z-10 w-3 cursor-col-resize touch-none outline-none"
      onPointerDown={(event) => {
        event.preventDefault()
        event.currentTarget.setPointerCapture(event.pointerId)
      }}
      onPointerMove={(event) => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
        // Live width on the panel itself (anchored to the right edge): no re-render per move.
        const next = clampTutorWidth(window.innerWidth - event.clientX, window.innerWidth)
        event.currentTarget.parentElement?.style.setProperty('width', `${next}px`)
        event.currentTarget.dataset.dragged = 'true'
      }}
      onPointerUp={(event) => {
        // A plain click (or each half of a double-click) never commits a width.
        if (event.currentTarget.dataset.dragged !== 'true') return
        delete event.currentTarget.dataset.dragged
        onResize(window.innerWidth - event.clientX)
      }}
      onDoubleClick={() => onResize(TUTOR_WIDTH.initial)}
      onKeyDown={(event) => {
        const delta =
          event.key === 'ArrowLeft'
            ? TUTOR_WIDTH.step
            : event.key === 'ArrowRight'
              ? -TUTOR_WIDTH.step
              : 0
        if (!delta) return
        event.preventDefault()
        onResize(width + delta)
      }}
    >
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 w-px transition-colors group-hover:bg-signal group-focus-visible:bg-signal group-active:bg-signal"
      />
      <span
        aria-hidden
        className="absolute top-1/2 left-1 h-8 w-1 -translate-y-1/2 border-x border-line-strong opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
      />
    </div>
  )
}
