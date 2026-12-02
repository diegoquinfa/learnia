import { m } from '@learnia/i18n/messages'
import { useStore } from '@tanstack/react-form'
import { useNavigate } from '@tanstack/react-router'
import { PlusIcon, XIcon } from 'lucide-react'
import { useEffect, useRef, useState, type MouseEventHandler, type ReactNode } from 'react'
import { api } from '#/shared/api/client'
import { Button } from '#/shared/ui/button'
import { ConfirmDialog } from '#/shared/ui/confirm-dialog'
import { InlineError, Skeleton } from '#/shared/ui/feedback'
import { Field } from '#/shared/ui/field'
import { focusBefore, focusStatic } from '#/shared/ui/focus'
import { submitThenChange, useAppForm } from '#/shared/ui/form'
import { Textarea } from '#/shared/ui/input'
import { useRefresh } from '../api/courses.queries'
import { useAiDraft } from '../hooks/use-ai-draft'
import { outlinePrompt, parseOutlineDraft, type OutlineDraft } from '../lib/ai-draft'
import { outlineFormSchema } from '../lib/outline-schema'
import { saveOutline } from '../lib/save-outline'

/** Phase one: brief, editable outline, and only then the course is created. */
export function OutlineGenerator({
  onDirtyChange,
}: {
  onDirtyChange: (dirty: boolean) => void
}) {
  const [brief, setBrief] = useState('')
  const ai = useAiDraft()
  const isDone = !ai.isLoading && ai.text !== ''
  const draft = isDone ? parseOutlineDraft(ai.text) : null
  const dirty = brief.trim() !== '' || ai.text !== ''
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange])

  if (draft) return <OutlineForm draft={draft} onDiscard={ai.clear} />

  return (
    <form
      method="post"
      className="flex max-w-2xl flex-col items-start gap-6"
      onSubmit={(event) => {
        event.preventDefault()
        if (!brief.trim()) return
        focusStatic(event.currentTarget)
        ai.generate(outlinePrompt(brief.trim()))
      }}
    >
      <div className="w-full">
        <Field label={m.studio_ai_brief()} hint={m.studio_ai_brief_hint()}>
          {(control) => (
            <Textarea
              {...control}
              value={brief}
              maxLength={4000}
              disabled={ai.isLoading}
              onChange={(event) => setBrief(event.target.value)}
            />
          )}
        </Field>
      </div>
      {ai.error ? <InlineError>{ai.error}</InlineError> : null}
      {isDone && !ai.error ? <InlineError>{m.studio_ai_unreadable()}</InlineError> : null}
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
        <Button key="generate" type="submit" disabled={!brief.trim()}>
          {m.studio_ai_outline()}
        </Button>
      )}
      <div aria-live="polite" aria-busy={ai.isLoading} className="w-full">
        {ai.isLoading ? (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-muted-foreground">{m.studio_ai_outline_busy()}</p>
            <Skeleton className="h-12" />
            <Skeleton className="ml-6 h-10" />
            <Skeleton className="ml-6 h-10" />
          </div>
        ) : null}
      </div>
    </form>
  )
}

function OutlineForm({
  draft,
  onDiscard,
}: {
  draft: OutlineDraft
  onDiscard: () => void
}) {
  const navigate = useNavigate()
  const refresh = useRefresh()
  const [error, setError] = useState<unknown>()
  const form = useAppForm({
    defaultValues: draft,
    validationLogic: submitThenChange,
    validators: { onDynamic: outlineFormSchema },
    onSubmit: async ({ value }) => {
      setError(undefined)
      try {
        const courseId = await saveOutline(api, outlineFormSchema.parse(value))
        await refresh()
        await navigate({
          to: '/studio/courses/$courseId',
          params: { courseId },
          ignoreBlocker: true,
        })
      } catch (caught) {
        setError(caught)
      }
    },
  })
  const ready = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    // Replaces the brief form. Someone typing elsewhere on the page keeps their place.
    if (document.activeElement === document.body) focusStatic(ready.current)
  }, [])
  const modules = useStore(form.store, (state) => state.values.modules)

  return (
    <form
      method="post"
      noValidate
      className="flex max-w-2xl flex-col gap-8"
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <p ref={ready} role="status" className="max-w-prose text-base text-soft">
        {m.studio_ai_outline_ready()}
      </p>
      <form.AppField name="title">
        {(field) => <field.TextField label={m.studio_field_title()} />}
      </form.AppField>
      <form.AppField name="description">
        {(field) => <field.TextareaField label={m.studio_field_description()} />}
      </form.AppField>
      <form.AppField name="modules" mode="array">
        {(list) => (
          <div className="flex flex-col gap-8">
            {modules.map((mod, i) => (
              <fieldset
                // oxlint-disable-next-line react/no-array-index-key -- rows have no id until saved
                key={i}
                className="flex flex-col gap-4 border-t border-line pt-6"
              >
                <legend className="sr-only">{m.studio_module_number({ number: i + 1 })}</legend>
                <DraftRow
                  removeLabel={m.studio_remove_named({ name: mod.title })}
                  onRemove={(event) => {
                    focusBefore(event.currentTarget.closest('fieldset'))
                    void list.removeValue(i)
                  }}
                >
                  <form.AppField name={`modules[${i}].title`}>
                    {(field) => (
                      <field.TextField label={m.studio_module_number({ number: i + 1 })} />
                    )}
                  </form.AppField>
                </DraftRow>
                <form.AppField name={`modules[${i}].lessons`} mode="array">
                  {(lessons) => (
                    <div className="flex flex-col items-start gap-4 pl-4 sm:pl-8">
                      {mod.lessons.map((lesson, j) => (
                        <DraftRow
                          // oxlint-disable-next-line react/no-array-index-key -- rows have no id until saved
                          key={j}
                          removeLabel={m.studio_remove_named({ name: lesson.title })}
                          onRemove={(event) => {
                            focusBefore(event.currentTarget.parentElement)
                            void lessons.removeValue(j)
                          }}
                        >
                          <form.AppField name={`modules[${i}].lessons[${j}].title`}>
                            {(field) => (
                              <field.TextField
                                label={m.studio_lesson_number({
                                  number: `${i + 1}.${j + 1}`,
                                })}
                              />
                            )}
                          </form.AppField>
                        </DraftRow>
                      ))}
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => lessons.pushValue({ title: '' })}
                      >
                        <PlusIcon aria-hidden />
                        {m.studio_lesson_add()}
                      </Button>
                    </div>
                  )}
                </form.AppField>
              </fieldset>
            ))}
            {list.state.meta.errors[0] && modules.length === 0 ? (
              <InlineError>{m.studio_error_modules_required()}</InlineError>
            ) : null}
            <Button
              variant="outline"
              size="sm"
              className="self-start"
              onClick={() => list.pushValue({ title: '', lessons: [] })}
            >
              <PlusIcon aria-hidden />
              {m.studio_module_add()}
            </Button>
          </div>
        )}
      </form.AppField>
      {error ? <InlineError error={error} /> : null}
      <div className="flex flex-wrap gap-3">
        <form.AppForm>
          <form.SubmitButton>{m.studio_ai_outline_confirm()}</form.SubmitButton>
        </form.AppForm>
        <ConfirmDialog
          destructive
          trigger={<Button variant="outline">{m.studio_ai_discard()}</Button>}
          copy={{
            title: m.studio_ai_discard_title(),
            description: m.studio_ai_discard_body(),
            confirm: m.studio_ai_discard(),
          }}
          onConfirm={async () => onDiscard()}
        />
      </div>
    </form>
  )
}

function DraftRow({
  removeLabel,
  onRemove,
  children,
}: {
  removeLabel: string
  onRemove: MouseEventHandler<HTMLButtonElement>
  children: ReactNode
}) {
  return (
    <div className="flex w-full items-start gap-2">
      <div className="min-w-0 flex-1">{children}</div>
      {/* Lines up with the input under its label. */}
      <Button variant="ghost" size="icon" className="mt-6" onClick={onRemove}>
        <XIcon aria-hidden />
        <span className="sr-only">{removeLabel}</span>
      </Button>
    </div>
  )
}
