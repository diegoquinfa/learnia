import { m } from '@learnia/i18n/messages'
import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { useBlocker } from '@tanstack/react-router'
import { useState } from 'react'
import { api } from '#/shared/api/client'
import { Button } from '#/shared/ui/button'
import { InlineError } from '#/shared/ui/feedback'
import { Field } from '#/shared/ui/field'
import { Textarea } from '#/shared/ui/input'
import { lessonPath, noteQuery, overviewQuery } from '../queries'

export function LessonNote({ courseId, lessonId }: { courseId: string; lessonId: string }) {
  const queryClient = useQueryClient()
  const query = noteQuery(courseId, lessonId)
  const { data: note } = useSuspenseQuery(query)
  // Null while nothing is unsaved, so a note written by an AI assistant shows up.
  const [draft, setDraft] = useState<string | null>(null)
  const dirty = draft !== null && draft !== note.contentMarkdown

  const save = useMutation({
    mutationFn: (contentMarkdown: string) =>
      api.put<typeof note>(`${lessonPath(courseId, lessonId)}/note`, { contentMarkdown }),
    onSuccess: async (saved, sent) => {
      // A refetch started before the save would bring the old text back.
      await queryClient.cancelQueries(query)
      queryClient.setQueryData(query.queryKey, saved)
      setDraft((current) => (current === sent ? null : current))
      void queryClient.invalidateQueries(overviewQuery)
    },
  })

  useBlocker({
    enableBeforeUnload: dirty,
    shouldBlockFn: async () => {
      if (!dirty) return false
      try {
        await save.mutateAsync(draft)
        return false
      } catch {
        return !window.confirm(m.learning_notes_leave())
      }
    },
  })

  return (
    <section className="flex flex-col gap-6 pt-4">
      <h2 className="type-heading">{m.learning_notes()}</h2>
      <Field label={m.learning_notes_label()} hint={m.learning_notes_hint()}>
        {(control) => (
          <Textarea
            {...control}
            className="min-h-40"
            maxLength={50_000}
            value={draft ?? note.contentMarkdown}
            onChange={(event) => setDraft(event.target.value)}
          />
        )}
      </Field>
      {save.error ? <InlineError error={save.error} /> : null}
      <div className="flex items-center gap-4">
        <Button
          variant="outline"
          disabled={!dirty || save.isPending}
          aria-busy={save.isPending}
          onClick={() => save.mutate(draft ?? '')}
        >
          {m.learning_notes_save()}
        </Button>
        <span role="status" className="text-sm text-muted-foreground">
          {dirty
            ? m.learning_notes_unsaved()
            : save.isSuccess
              ? m.learning_notes_saved()
              : null}
        </span>
      </div>
    </section>
  )
}
