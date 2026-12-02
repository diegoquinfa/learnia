import { m } from '@learnia/i18n/messages'
import { useState, type ReactNode } from 'react'
import { Button } from '#/shared/ui/button'
import { InlineError } from '#/shared/ui/feedback'
import { Field } from '#/shared/ui/field'
import { Textarea } from '#/shared/ui/input'
import type { useAiDraft } from './use-ai-draft'

/** Phase two: generates on demand, shows the draft, and copies it into the form only when asked. */
export function AiDraftBox({
  ai,
  generateLabel,
  blockedReason,
  preview,
  useLabel,
  onGenerate,
  onUse,
}: {
  ai: ReturnType<typeof useAiDraft>
  generateLabel: string
  /** Why generating is not possible yet. */
  blockedReason?: string
  /** The readable draft, or null when the finished answer could not be read. */
  preview: ReactNode
  useLabel: string
  onGenerate: (instructions: string) => void
  onUse: () => void
}) {
  const [instructions, setInstructions] = useState('')
  const isDone = !ai.isLoading && ai.text !== ''

  return (
    <div className="flex flex-col items-start gap-6 border border-line-strong p-5 md:p-6">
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
      <div aria-live="polite" aria-busy={ai.isLoading} className="w-full empty:hidden">
        {ai.isLoading || isDone ? (
          <p className="label-mono mb-4 text-muted-foreground">
            {ai.isLoading ? m.studio_ai_busy() : m.studio_ai_draft()}
          </p>
        ) : null}
        {preview}
      </div>
      {ai.error ? <InlineError>{ai.error}</InlineError> : null}
      {isDone && !preview && !ai.error ? (
        <InlineError>{m.studio_ai_unreadable()}</InlineError>
      ) : null}
      {blockedReason ? (
        <p className="text-sm text-muted-foreground">{blockedReason}</p>
      ) : null}
      <div className="flex flex-wrap gap-3">
        {ai.isLoading ? (
          <Button variant="outline" onClick={ai.stop}>
            {m.studio_ai_stop()}
          </Button>
        ) : isDone ? (
          <>
            {preview ? (
              <Button
                onClick={() => {
                  onUse()
                  ai.clear()
                }}
              >
                {useLabel}
              </Button>
            ) : null}
            <Button variant="outline" onClick={ai.clear}>
              {m.studio_ai_discard()}
            </Button>
          </>
        ) : (
          <Button
            variant="outline"
            disabled={Boolean(blockedReason)}
            onClick={() => onGenerate(instructions.trim())}
          >
            {generateLabel}
          </Button>
        )}
      </div>
    </div>
  )
}
