import { m } from '@learnia/i18n/messages'
import { SparklesIcon } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cn } from '#/shared/lib/utils'
import { Button } from '#/shared/ui/button'
import { Page } from '#/shared/ui/page'
import { SaveStatus } from './status'

/** The reader's page open for writing: the text in its place, and a desk where the tutor sits. */
export function EditorPage({ children, desk }: { children: ReactNode; desk: ReactNode }) {
  return (
    <Page>
      <div className="grid gap-16 max-xl:pb-20 xl:grid-cols-[minmax(0,65ch)_20rem] xl:justify-between">
        {children}
        {desk}
      </div>
    </Page>
  )
}

/** Saving and AI stay at hand: in the margin from xl, in a bar over the navigation below it. */
export function EditorDesk({
  locked = false,
  submit,
  dirty,
  saved,
  error,
  ai,
  children,
}: {
  locked?: boolean
  submit: ReactNode
  dirty: boolean
  saved: boolean
  error: ReactNode
  ai: ReactNode
  children: ReactNode
}) {
  const [aiOpen, setAiOpen] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  return (
    <aside
      aria-label={m.studio_desk()}
      inert={locked}
      className={cn(
        'flex flex-col gap-8 xl:sticky xl:top-24 xl:max-h-[calc(100dvh-7rem)] xl:self-start xl:overflow-y-auto xl:overscroll-contain',
        locked && 'opacity-50',
      )}
    >
      <div className="flex flex-col gap-8 max-xl:fixed max-xl:inset-x-0 max-xl:bottom-[calc(4rem+1px+env(safe-area-inset-bottom))] max-xl:z-20 max-xl:flex-col-reverse max-xl:gap-0">
        <div className="flex flex-col gap-3 max-xl:border-t max-xl:border-line max-xl:bg-canvas max-xl:px-5 max-xl:py-3 md:max-xl:px-12">
          {error}
          <div className="flex items-center gap-4">
            {submit}
            <SaveStatus dirty={dirty} saved={saved} />
            <Button
              ref={toggle}
              variant="outline"
              size="icon"
              className="ml-auto xl:hidden"
              aria-expanded={aiOpen}
              aria-controls="editor-ai"
              onClick={() => setAiOpen(!aiOpen)}
            >
              <SparklesIcon aria-hidden className="text-signal" />
              <span className="sr-only">{m.studio_ai_generate()}</span>
            </Button>
          </div>
        </div>
        {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Escape folds it */}
        <section
          id="editor-ai"
          aria-labelledby="editor-ai-title"
          className={cn(
            'flex flex-col gap-4 border border-line bg-raised p-5 text-sm max-xl:max-h-[50dvh] max-xl:overflow-y-auto max-xl:border-x-0 max-xl:border-b-0 md:max-xl:px-12',
            !aiOpen && 'max-xl:hidden',
          )}
          onKeyDown={(event) => {
            if (event.key !== 'Escape' || !aiOpen) return
            setAiOpen(false)
            toggle.current?.focus()
          }}
        >
          <h2 id="editor-ai-title" className="type-heading-sm flex items-center gap-2">
            <SparklesIcon aria-hidden className="size-4 text-signal" />
            {m.studio_ai_generate()}
          </h2>
          {ai}
        </section>
      </div>
      {children}
    </aside>
  )
}

/** An AI draft where the real text goes, until the author uses or discards it. */
export function DraftInPlace({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null)
  // The author may have asked for it from the end of a long text.
  useEffect(() => {
    // Some browsers return a promise here, which must not reach React as a cleanup.
    void root.current?.scrollIntoView({ block: 'start' })
  }, [])
  return (
    <div
      ref={root}
      className="flex scroll-mt-24 flex-col gap-6 border-l border-signal pl-5 md:pl-8"
    >
      <p className="label-mono text-signal">{m.studio_ai_draft()}</p>
      {children}
    </div>
  )
}
