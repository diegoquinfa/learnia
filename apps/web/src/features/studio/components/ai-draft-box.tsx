import { m } from '@learnia/i18n/messages'
import { useEffect, useRef, useState } from 'react'
import { Button } from '#/shared/ui/button'
import { InlineError } from '#/shared/ui/feedback'
import { Field } from '#/shared/ui/field'
import { focusStatic } from '#/shared/ui/focus'
import { Textarea } from '#/shared/ui/input'
import type { useAiDraft } from '../hooks/use-ai-draft'

/** Phase two: generates on demand and copies the draft into the form only when asked. The page shows it. */
export function AiDraftBox({
  ai,
  generateLabel,
  blockedReason,
  readable,
  useLabel,
  onGenerate,
  onUse,
}: {
  ai: ReturnType<typeof useAiDraft>
  generateLabel: string
  /** Why generating is not possible yet. */
  blockedReason?: string
  /** False when the finished answer could not be read. */
  readable: boolean
  useLabel: string
  onGenerate: (instructions: string) => void
  onUse: () => void
}) {
  const [instructions, setInstructions] = useState('')
  const isDone = !ai.isLoading && ai.text !== ''
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // The Stop button is gone by now; only take the focus if it was there.
    if (isDone && document.activeElement === document.body) focusStatic(box.current)
  }, [isDone])

  function close() {
    focusStatic(box.current)
    ai.clear()
  }

  return (
    <div ref={box} className="flex flex-col items-start gap-4">
      {isDone ? null : (
        <div className="w-full">
          <Field label={m.studio_ai_instructions()} hint={m.common_optional()}>
            {(control) => (
              <Textarea
                {...control}
                className="min-h-20"
                maxLength={2000}
                disabled={ai.isLoading}
                value={instructions}
                onChange={(event) => setInstructions(event.target.value)}
              />
            )}
          </Field>
        </div>
      )}
      <div aria-live="polite" className="w-full text-muted-foreground empty:hidden">
        {ai.isLoading ? (
          <p className="label-mono">{m.studio_ai_busy()}</p>
        ) : isDone && readable ? (
          <p>{m.studio_ai_review()}</p>
        ) : null}
      </div>
      {ai.error ? <InlineError>{ai.error}</InlineError> : null}
      {isDone && !readable && !ai.error ? (
        <InlineError>{m.studio_ai_unreadable()}</InlineError>
      ) : null}
      {blockedReason ? <p className="text-sm text-muted-foreground">{blockedReason}</p> : null}
      <div className="flex w-full flex-wrap gap-3">
        {/* Keys: a reused DOM button would turn Stop into "Replace" under the user's finger. */}
        {ai.isLoading ? (
          <Button
            key="stop"
            variant="outline"
            onClick={() => {
              focusStatic(box.current)
              ai.stop()
            }}
          >
            {m.studio_ai_stop()}
          </Button>
        ) : isDone ? (
          <>
            {readable ? (
              <Button
                key="use"
                className="h-auto min-h-11 w-full py-2 whitespace-normal"
                onClick={() => {
                  onUse()
                  close()
                }}
              >
                {useLabel}
              </Button>
            ) : null}
            <Button key="discard" variant="outline" className="w-full" onClick={close}>
              {m.studio_ai_discard()}
            </Button>
          </>
        ) : (
          <Button
            key="generate"
            variant="outline"
            className="h-auto min-h-11 w-full py-2 whitespace-normal"
            disabled={Boolean(blockedReason)}
            onClick={() => {
              focusStatic(box.current)
              onGenerate(instructions.trim())
            }}
          >
            {generateLabel}
          </Button>
        )}
      </div>
    </div>
  )
}
