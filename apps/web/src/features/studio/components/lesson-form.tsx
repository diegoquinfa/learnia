import { lessonPrompt, MAX_OBJECTIVE, parseLessonDraft, type LessonContext } from '@learnia/domain'
import { m } from '@learnia/i18n/messages'
import { useStore } from '@tanstack/react-form'
import { useEffect, useEffectEvent, useId, useState, type ReactNode } from 'react'
import { z } from 'zod'
import { api } from '#/shared/api/client'
import { Button } from '#/shared/ui/button'
import { InlineError } from '#/shared/ui/feedback'
import { focusInvalid } from '#/shared/ui/focus'
import { submitThenChange, useAppForm } from '#/shared/ui/form'
import { Markdown } from '#/shared/ui/markdown'
import { cn } from '#/shared/lib/utils'
import { useRefresh } from '../api/courses.queries'
import type { Lesson } from '#/features/learning/api/lessons.queries'
import { useAiDraft } from '../hooks/use-ai-draft'
import { useLessonDraft } from '../hooks/use-lesson-draft'
import { titleSchema } from '../lib/schemas'
import { inPlaceClass, titleArea } from '../lib/title-area'
import { AiDraftBox } from './ai-draft-box'
import { DraftInPlace, EditorDesk, EditorPage } from './editor-desk'
import { MarkdownEditor } from './markdown-editor'
import { AiUnavailable } from './status'

export type LessonSectionProps = {
  courseId: string
  lessonId: string
  lesson: Lesson
  hasAi: boolean
  context: Omit<LessonContext, 'instructions'>
  onDirtyChange: (dirty: boolean) => void
  /** Above the title. */
  header: ReactNode
}

export function LessonForm({
  userId,
  courseId,
  lessonId,
  lesson,
  hasAi,
  context,
  onDirtyChange,
  header,
  children,
}: LessonSectionProps & {
  userId: string
  /** The rest of the desk. */
  children?: ReactNode
}) {
  const formId = useId()
  const refresh = useRefresh()
  const [error, setError] = useState<unknown>()
  const [saved, setSaved] = useState(false)
  const ai = useAiDraft({ courseId, lessonId })
  const form = useAppForm({
    defaultValues: {
      title: lesson.title,
      objective: lesson.objective ?? '',
      contentMarkdown: lesson.contentMarkdown,
    },
    validationLogic: submitThenChange,
    validators: {
      onDynamic: z.object({
        title: titleSchema,
        objective: z.string(),
        contentMarkdown: z.string(),
      }),
    },
    onSubmitInvalid: () => focusInvalid(document.getElementById(formId)),
    onSubmit: async ({ value }) => {
      setError(undefined)
      setSaved(false)
      try {
        const clean = {
          ...value,
          title: value.title.trim(),
          objective: value.objective.trim(),
        }
        await api.patch(`/courses/${courseId}/lessons/${lessonId}`, clean)
        await refresh()
        form.reset(clean)
        setSaved(true)
      } catch (caught) {
        setError(caught)
      }
    },
  })
  const formDirty = useStore(form.store, (state) => !state.isDefaultValue)
  const content = useStore(form.store, (state) => state.values.contentMarkdown)
  const dirty = formDirty || ai.isLoading || ai.text !== ''
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange])
  const title = useStore(form.store, (state) => state.values.title)
  const draft = useLessonDraft({
    userId,
    lessonId,
    value: { title, contentMarkdown: content },
    saved: { title: lesson.title, contentMarkdown: lesson.contentMarkdown },
  })

  const locked = Boolean(draft.offer)
  const save = useEffectEvent((event: KeyboardEvent) => {
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 's') return
    event.preventDefault()
    if (!locked && !form.state.isSubmitting) void form.handleSubmit()
  })
  // On the window: the author may be at the desk, or nowhere in particular.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => save(event)
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <EditorPage
      desk={
        <EditorDesk
          locked={locked}
          submit={
            <form.AppForm>
              <form.SubmitButton form={formId} aria-keyshortcuts="Control+S Meta+S">
                {m.common_save()}
              </form.SubmitButton>
            </form.AppForm>
          }
          dirty={formDirty}
          saved={saved}
          error={error ? <InlineError error={error} /> : null}
          ai={
            hasAi ? (
              <>
                <form.AppField name="objective">
                  {(field) => (
                    <field.TextareaField
                      label={m.writer_objective()}
                      hint={m.writer_objective_hint()}
                      maxLength={MAX_OBJECTIVE}
                      className="min-h-0"
                    />
                  )}
                </form.AppField>
                <AiDraftBox
                  ai={ai}
                  generateLabel={m.studio_ai_lesson()}
                  readable
                  useLabel={content.trim() ? m.studio_ai_replace_content() : m.studio_ai_use()}
                  onGenerate={(instructions) =>
                    ai.generate(
                      lessonPrompt({
                        ...context,
                        objective: form.getFieldValue('objective'),
                        instructions,
                      }),
                    )
                  }
                  onUse={() => form.setFieldValue('contentMarkdown', parseLessonDraft(ai.text))}
                />
              </>
            ) : (
              <AiUnavailable />
            )
          }
        >
          {children}
        </EditorDesk>
      }
    >
      <div className="flex min-w-0 flex-col gap-6 md:text-lg">
        {header}
        {draft.offer ? (
          <div role="status" className="flex flex-col gap-4 border border-line-strong p-5">
            <p className="text-base">
              {m.studio_draft_found()} {draft.offer.stale ? m.studio_draft_stale() : null}
            </p>
            <div className="flex flex-wrap gap-3">
              <Button
                onClick={() => {
                  const { value } = draft.offer!
                  form.setFieldValue('title', value.title)
                  form.setFieldValue('contentMarkdown', value.contentMarkdown)
                  draft.dismiss()
                }}
              >
                {m.studio_draft_restore()}
              </Button>
              <Button variant="outline" onClick={draft.dismiss}>
                {m.studio_draft_discard()}
              </Button>
            </div>
          </div>
        ) : null}
        {/* Locked while a draft is on offer: typing then would not be backed up. */}
        <form
          id={formId}
          method="post"
          noValidate
          inert={locked}
          className={cn('flex flex-col gap-6', locked && 'opacity-50')}
          onSubmit={(event) => {
            event.preventDefault()
            void form.handleSubmit()
          }}
        >
          <form.AppField name="title">
            {(field) => (
              <field.TextareaField
                {...titleArea}
                label={m.studio_field_title()}
                hideLabel
                className={cn('type-title!', inPlaceClass, 'border-line')}
              />
            )}
          </form.AppField>
          {ai.text ? (
            <DraftInPlace>
              <Markdown streaming={ai.isLoading}>{parseLessonDraft(ai.text)}</Markdown>
            </DraftInPlace>
          ) : null}
          {/* Mounted under the draft, so discarding it returns to the same text and undo history. */}
          <div hidden={ai.text !== ''}>
            <form.AppField name="contentMarkdown">
              {(field) => (
                <MarkdownEditor
                  label={m.studio_field_content()}
                  value={field.state.value}
                  onChange={field.handleChange}
                />
              )}
            </form.AppField>
          </div>
        </form>
      </div>
    </EditorPage>
  )
}
