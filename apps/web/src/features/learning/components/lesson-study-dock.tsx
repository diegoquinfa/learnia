import { m } from '@learnia/i18n/messages'
import { NotebookPenIcon, PlusIcon, SparklesIcon } from 'lucide-react'
import { useState, type ReactNode, type Ref } from 'react'
import { cn } from '#/shared/lib/utils'

/** Below xl, the margin folds into one button above the bottom bar that unfolds the tutor and notes. */
export function LessonStudyDock({
  available,
  hasNote,
  onTutor,
  onNotes,
  triggerRef,
}: {
  available: boolean
  hasNote: boolean
  onTutor: () => void
  onNotes: () => void
  /** Focus comes back here when the notes drawer closes. */
  triggerRef?: Ref<HTMLButtonElement>
}) {
  const [open, setOpen] = useState(false)
  const pick = (action: () => void) => () => {
    setOpen(false)
    action()
  }
  return (
    <div
      className="fixed right-5 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-30 flex flex-col items-end gap-3 xl:hidden"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) setOpen(false)
      }}
    >
      {open ? (
        // Tapping anywhere else folds the dock; Escape does the same from the keyboard.
        <div
          aria-hidden
          className="fixed inset-0 -z-10 animate-in bg-canvas/70 duration-300 fade-in"
          onClick={() => setOpen(false)}
        />
      ) : null}
      <div id="lesson-study-dock" hidden={!open} className="flex flex-col items-stretch gap-2">
        <DockOption
          icon={<SparklesIcon aria-hidden className="size-4 text-signal" />}
          label={m.learning_tutor_open()}
          hint={available ? undefined : m.learning_tutor_unavailable()}
          disabled={!available}
          delay={60}
          onClick={pick(onTutor)}
        />
        <DockOption
          icon={<NotebookPenIcon aria-hidden className="size-4 text-signal" />}
          label={m.learning_notes()}
          dot={hasNote}
          delay={0}
          onClick={pick(onNotes)}
        />
      </div>
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls="lesson-study-dock"
        className="flex size-14 items-center justify-center bg-ink text-canvas transition-colors hover:bg-signal"
        onClick={() => setOpen(!open)}
      >
        <PlusIcon
          aria-hidden
          className={cn(
            'size-6 transition-transform duration-300 ease-out-expo',
            open && 'rotate-45',
          )}
        />
        <span className="sr-only">{m.learning_margin_tools()}</span>
      </button>
    </div>
  )
}

function DockOption({
  icon,
  label,
  hint,
  dot,
  disabled,
  delay,
  onClick,
}: {
  icon: ReactNode
  label: string
  hint?: string
  dot?: boolean
  disabled?: boolean
  delay: number
  onClick: () => void
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      // Staggered from the button upward, so the options read as unfolding out of it.
      style={{ animationDelay: `${delay}ms` }}
      className="flex min-h-12 animate-in items-center gap-3 border border-line-strong bg-raised py-2 pr-5 pl-4 text-left text-sm text-ink duration-300 ease-out-expo fill-mode-both fade-in slide-in-from-bottom-2 disabled:opacity-60"
      onClick={onClick}
    >
      {icon}
      <span className="flex flex-col">
        <span className="flex items-center gap-2">
          {label}
          {dot ? (
            <>
              <span aria-hidden className="size-1.5 rounded-full bg-signal" />
              <span className="sr-only"> - {m.learning_notes_filled()}</span>
            </>
          ) : null}
        </span>
        {hint ? <span className="text-muted-foreground">{hint}</span> : null}
      </span>
    </button>
  )
}
