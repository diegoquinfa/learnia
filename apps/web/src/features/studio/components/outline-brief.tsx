import { m } from '@learnia/i18n/messages'
import { SparklesIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Button } from '#/shared/ui/button'
import { InlineError } from '#/shared/ui/feedback'
import { Field } from '#/shared/ui/field'
import { focusStatic } from '#/shared/ui/focus'
import { Input, Textarea } from '#/shared/ui/input'
import { Select } from '#/shared/ui/select'
import type { useAiDraft } from '../hooks/use-ai-draft'
import type { CourseSize } from '../lib/ai-draft'
import { LEVELS, type Brief, type Level } from '../lib/brief'

const SIZES: ReadonlyArray<{ value: CourseSize; label: () => string }> = [
  { value: 'short', label: () => m.writer_size_short() },
  { value: 'medium', label: () => m.writer_size_medium() },
  { value: 'long', label: () => m.writer_size_long() },
]

const aiLabel = (text: string) => (
  <span className="flex items-center gap-2">
    <SparklesIcon aria-hidden className="size-3.5 text-signal" />
    {text}
  </span>
)

/** Asks the AI for an outline. It lands in the form, where nothing is saved yet. */
export function OutlineBrief({
  ai,
  unreadable,
  brief,
  onBriefChange,
  onGenerate,
}: {
  ai: ReturnType<typeof useAiDraft>
  unreadable: boolean
  brief: Brief
  onBriefChange: (brief: Brief) => void
  onGenerate: () => void
}) {
  const ready = brief.topic.trim() !== ''
  const set = (patch: Partial<Brief>) => onBriefChange({ ...brief, ...patch })
  return (
    <AiForm
      ai={ai}
      unreadable={unreadable}
      submitLabel={m.studio_ai_outline()}
      busyLabel={m.studio_ai_outline_busy()}
      ready={ready}
      onGenerate={onGenerate}
    >
      <Field label={aiLabel(m.studio_ai_brief())} hint={m.studio_ai_brief_hint()}>
        {(control) => (
          <Textarea
            {...control}
            value={brief.topic}
            maxLength={4000}
            disabled={ai.isLoading}
            className="min-h-24"
            onChange={(event) => set({ topic: event.target.value })}
          />
        )}
      </Field>
      <Field label={`${m.writer_goal()} (${m.common_optional()})`}>
        {(control) => (
          <Input
            {...control}
            value={brief.goal}
            maxLength={500}
            autoComplete="off"
            disabled={ai.isLoading}
            onChange={(event) => set({ goal: event.target.value })}
          />
        )}
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={m.writer_level()}>
          {(control) => (
            <Select
              {...control}
              disabled={ai.isLoading}
              options={(Object.keys(LEVELS) as Level[]).map((value) => ({
                value,
                label: LEVELS[value](),
              }))}
              value={brief.level}
              onValueChange={(level) => set({ level })}
            />
          )}
        </Field>
        <Field label={m.writer_size()}>
          {(control) => (
            <Select
              {...control}
              disabled={ai.isLoading}
              options={SIZES.map(({ value, label }) => ({ value, label: label() }))}
              value={brief.size}
              onValueChange={(size) => set({ size })}
            />
          )}
        </Field>
      </div>
    </AiForm>
  )
}

/** Changes the outline on the page by instruction. The current one stays until the new one is ready. */
export function OutlineRefine({
  ai,
  unreadable,
  onGenerate,
}: {
  ai: ReturnType<typeof useAiDraft>
  unreadable: boolean
  onGenerate: (change: string) => void
}) {
  const [change, setChange] = useState('')
  return (
    <AiForm
      ai={ai}
      unreadable={unreadable}
      submitLabel={m.writer_refine_submit()}
      busyLabel={m.writer_refine_busy()}
      ready={change.trim() !== ''}
      onGenerate={() => onGenerate(change.trim())}
    >
      <Field label={aiLabel(m.writer_refine())} hint={m.writer_refine_hint()}>
        {(control) => (
          <Textarea
            {...control}
            value={change}
            maxLength={2000}
            disabled={ai.isLoading}
            className="min-h-20"
            onChange={(event) => setChange(event.target.value)}
          />
        )}
      </Field>
    </AiForm>
  )
}

function AiForm({
  ai,
  unreadable,
  submitLabel,
  busyLabel,
  ready,
  onGenerate,
  children,
}: {
  ai: ReturnType<typeof useAiDraft>
  unreadable: boolean
  submitLabel: string
  busyLabel: string
  ready: boolean
  onGenerate: () => void
  children: ReactNode
}) {
  return (
    <form
      method="post"
      className="flex flex-col gap-5 border border-line bg-raised p-5 md:p-6"
      onSubmit={(event) => {
        event.preventDefault()
        if (!ready || ai.isLoading) return
        focusStatic(event.currentTarget)
        onGenerate()
      }}
    >
      {children}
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
          <Button key="generate" type="submit" variant="outline" disabled={!ready}>
            {submitLabel}
          </Button>
        )}
        <p role="status" className="text-sm text-muted-foreground">
          {ai.isLoading ? busyLabel : null}
        </p>
      </div>
    </form>
  )
}
