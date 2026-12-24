import { m } from '@learnia/i18n/messages'
import { SparklesIcon } from 'lucide-react'
import { useEffect, useEffectEvent, useState } from 'react'
import { Button } from '#/shared/ui/button'
import { InlineError } from '#/shared/ui/feedback'
import { Field } from '#/shared/ui/field'
import { focusStatic } from '#/shared/ui/focus'
import { Textarea } from '#/shared/ui/input'
import type { useAiDraft } from '../hooks/use-ai-draft'
import { outlinePrompt, parseOutlineDraft, type OutlineDraft } from '../lib/ai-draft'

/** Asks the AI for an outline and hands it over. It lands in the form, where nothing is saved yet. */
export function OutlineBrief({
  ai,
  brief,
  onBriefChange,
  onDraft,
}: {
  ai: ReturnType<typeof useAiDraft>
  brief: string
  onBriefChange: (brief: string) => void
  onDraft: (draft: OutlineDraft) => void
}) {
  const [unreadable, setUnreadable] = useState(false)
  const finish = useEffectEvent(() => {
    const draft = parseOutlineDraft(ai.text)
    if (draft) onDraft(draft)
    else setUnreadable(true)
    ai.clear()
  })
  const isDone = !ai.isLoading && ai.text !== '' && !ai.error
  useEffect(() => {
    if (isDone) finish()
  }, [isDone])

  return (
    <form
      method="post"
      className="flex flex-col items-start gap-5 border border-line bg-raised p-5 md:p-6"
      onSubmit={(event) => {
        event.preventDefault()
        if (!brief.trim()) return
        setUnreadable(false)
        focusStatic(event.currentTarget)
        ai.generate(outlinePrompt(brief.trim()))
      }}
    >
      <div className="w-full">
        <Field
          label={
            <span className="flex items-center gap-2">
              <SparklesIcon aria-hidden className="size-3.5 text-signal" />
              {m.studio_ai_brief()}
            </span>
          }
          hint={m.studio_ai_brief_hint()}
        >
          {(control) => (
            <Textarea
              {...control}
              value={brief}
              maxLength={4000}
              disabled={ai.isLoading}
              className="min-h-24"
              onChange={(event) => onBriefChange(event.target.value)}
            />
          )}
        </Field>
      </div>
      {ai.error ? <InlineError>{ai.error}</InlineError> : null}
      {unreadable ? <InlineError>{m.studio_ai_unreadable()}</InlineError> : null}
      <div className="flex flex-wrap items-center gap-4">
        {/* Keys: a reused DOM button turns into type=submit mid-click and sends again. */}
        {ai.isLoading ? (
          <Button
            key="stop"
            variant="outline"
            onClick={(event) => {
              focusStatic(event.currentTarget.form)
              ai.clear()
            }}
          >
            {m.studio_ai_stop()}
          </Button>
        ) : (
          <Button key="generate" type="submit" variant="outline" disabled={!brief.trim()}>
            {m.studio_ai_outline()}
          </Button>
        )}
        <p role="status" className="text-sm text-muted-foreground">
          {ai.isLoading ? m.studio_ai_outline_busy() : null}
        </p>
      </div>
    </form>
  )
}
