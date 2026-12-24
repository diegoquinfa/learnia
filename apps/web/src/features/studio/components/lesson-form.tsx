import { m } from '@learnia/i18n/messages'
import { useStore } from '@tanstack/react-form'
import { useEffect, useState } from 'react'
import { z } from 'zod'
import { api } from '#/shared/api/client'
import { Button } from '#/shared/ui/button'
import { InlineError } from '#/shared/ui/feedback'
import { submitThenChange, useAppForm } from '#/shared/ui/form'
import { Markdown } from '#/shared/ui/markdown'
import { cn } from '#/shared/lib/utils'
import { useRefresh } from '../api/courses.queries'
import type { LessonDetail } from '../api/lessons.queries'
import { useAiDraft } from '../hooks/use-ai-draft'
import { useLessonDraft } from '../hooks/use-lesson-draft'
import { lessonPrompt, parseLessonDraft, type LessonContext } from '../lib/ai-draft'
import { titleSchema } from '../lib/schemas'
import { AiDraftBox } from './ai-draft-box'
import { MarkdownEditor } from './markdown-editor'
import { AiUnavailable, SaveStatus } from './status'

export type LessonSectionProps = {
  courseId: string
  lessonId: string
  lesson: LessonDetail
  hasAi: boolean
  context: Omit<LessonContext, 'instructions'>
  onDirtyChange: (dirty: boolean) => void
}

export function LessonForm({
  userId,
  courseId,
  lessonId,
  lesson,
  hasAi,
  context,
  onDirtyChange,
}: LessonSectionProps & { userId: string }) {
  const refresh = useRefresh()
  const [error, setError] = useState<unknown>()
  const [saved, setSaved] = useState(false)
  const ai = useAiDraft({ courseId, lessonId })
  const form = useAppForm({
    defaultValues: { title: lesson.title, contentMarkdown: lesson.contentMarkdown },
    validationLogic: submitThenChange,
    validators: {
      onDynamic: z.object({ title: titleSchema, contentMarkdown: z.string() }),
    },
    onSubmit: async ({ value }) => {
      setError(undefined)
      setSaved(false)
      try {
        const clean = { ...value, title: value.title.trim() }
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

  return (
    <div className="flex flex-col gap-10">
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
      <div
        inert={Boolean(draft.offer)}
        className={cn('flex flex-col gap-10', draft.offer && 'opacity-50')}
      >
        <form
          method="post"
          noValidate
          className="flex flex-col gap-6"
          onSubmit={(event) => {
            event.preventDefault()
            void form.handleSubmit()
          }}
          onKeyDown={(event) => {
            if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
              event.preventDefault()
              if (!form.state.isSubmitting) void form.handleSubmit()
            }
          }}
        >
          <form.AppField name="title">
            {(field) => <field.TextField label={m.studio_field_title()} autoComplete="off" />}
          </form.AppField>
          <form.AppField name="contentMarkdown">
            {(field) => (
              <MarkdownEditor
                label={m.studio_field_content()}
                value={field.state.value}
                onChange={field.handleChange}
              />
            )}
          </form.AppField>
          {error ? <InlineError error={error} /> : null}
          <div className="flex items-center gap-4">
            <form.AppForm>
              <form.SubmitButton>{m.studio_lesson_save()}</form.SubmitButton>
            </form.AppForm>
            <SaveStatus dirty={formDirty} saved={saved} />
          </div>
        </form>
        {hasAi ? (
          <AiDraftBox
            ai={ai}
            generateLabel={m.studio_ai_lesson()}
            preview={
              ai.text ? (
                <Markdown streaming={ai.isLoading}>{parseLessonDraft(ai.text)}</Markdown>
              ) : null
            }
            useLabel={content.trim() ? m.studio_ai_replace_content() : m.studio_ai_use()}
            onGenerate={(instructions) => ai.generate(lessonPrompt({ ...context, instructions }))}
            onUse={() => form.setFieldValue('contentMarkdown', parseLessonDraft(ai.text))}
          />
        ) : (
          <AiUnavailable />
        )}
      </div>
    </div>
  )
}
