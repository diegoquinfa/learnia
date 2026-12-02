import { m } from '@learnia/i18n/messages'
import { useStore } from '@tanstack/react-form'
import { Tabs } from 'radix-ui'
import { useEffect, useState } from 'react'
import { z } from 'zod'
import { api } from '#/shared/api/client'
import { InlineError } from '#/shared/ui/feedback'
import { submitThenChange, useAppForm } from '#/shared/ui/form'
import { Markdown } from '#/shared/ui/markdown'
import { useRefresh } from '../api/courses.queries'
import type { LessonDetail } from '../api/lessons.queries'
import { useAiDraft } from '../hooks/use-ai-draft'
import { lessonPrompt, parseLessonDraft, type LessonContext } from '../lib/ai-draft'
import { titleSchema } from '../lib/schemas'
import { AiDraftBox } from './ai-draft-box'
import { AiUnavailable, SaveStatus } from './status'

export type LessonSectionProps = {
  courseId: string
  lessonId: string
  lesson: LessonDetail
  hasAi: boolean
  context: Omit<LessonContext, 'instructions'>
  onDirtyChange: (dirty: boolean) => void
}

const tabClass =
  'label-mono min-h-11 border-b border-transparent px-1 text-muted-foreground transition-colors hover:text-ink data-[state=active]:border-signal data-[state=active]:text-ink'

export function LessonForm({
  courseId,
  lessonId,
  lesson,
  hasAi,
  context,
  onDirtyChange,
}: LessonSectionProps) {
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

  return (
    <div className="flex flex-col gap-10">
      <form
        method="post"
        noValidate
        className="flex flex-col gap-6"
        onSubmit={(event) => {
          event.preventDefault()
          void form.handleSubmit()
        }}
      >
        <form.AppField name="title">
          {(field) => (
            <field.TextField label={m.studio_field_title()} autoComplete="off" />
          )}
        </form.AppField>
        <Tabs.Root defaultValue="write" className="flex flex-col gap-4">
          <Tabs.List aria-label={m.studio_field_content()} className="flex gap-6">
            <Tabs.Trigger value="write" className={tabClass}>
              {m.studio_tab_write()}
            </Tabs.Trigger>
            <Tabs.Trigger value="preview" className={tabClass}>
              {m.studio_tab_preview()}
            </Tabs.Trigger>
          </Tabs.List>
          <Tabs.Content value="write">
            <form.AppField name="contentMarkdown">
              {(field) => (
                <field.TextareaField
                  label={m.studio_field_content()}
                  hint={m.studio_field_content_hint()}
                  className="min-h-96 font-mono text-sm"
                />
              )}
            </form.AppField>
          </Tabs.Content>
          <Tabs.Content value="preview">
            {content.trim() ? (
              <Markdown>{content}</Markdown>
            ) : (
              <p className="text-base text-muted-foreground">{m.studio_preview_empty()}</p>
            )}
          </Tabs.Content>
        </Tabs.Root>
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
          onGenerate={(instructions) =>
            ai.generate(lessonPrompt({ ...context, instructions }))
          }
          onUse={() => form.setFieldValue('contentMarkdown', parseLessonDraft(ai.text))}
        />
      ) : (
        <AiUnavailable />
      )}
    </div>
  )
}
